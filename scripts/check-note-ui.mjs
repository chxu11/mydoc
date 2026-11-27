#!/usr/bin/env node
// @ts-check
/**
 * 用 CDP（Chrome DevTools Protocol）验证「写心得」写作台在真实浏览器里的行为：
 *   1. 页面加载后出现「✍️ 写心得」按钮（?compose=1 时才出现）
 *   2. 点击后展开面板：标题输入、正文输入、markdown 预览、下载/复制按钮
 *   3. 输入标题与正文，预览随之更新，且 frontmatter 正确
 *   4. 「今天读了」清单出现，并随当天读过的教程变化
 *   5. 不带 ?compose=1 时按钮不出现（普通访客看不到用不了的功能）
 *
 * 用法：node scripts/check-note-ui.mjs [baseUrl]
 * 需要一个已构建的 build/ 目录，以及本机 Edge/Chrome（--remote-debugging-port）。
 */
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const BASE = process.argv[2] || 'http://localhost:3113/mydoc';
const EDGE_CANDIDATES = [
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
];
const BROWSER = EDGE_CANDIDATES.find((p) => fs.existsSync(p));
if (!BROWSER) {
  console.error('找不到 Edge/Chrome，无法做 UI 自测');
  process.exit(2);
}

const PORT = 9333;
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'note-ui-'));
const proc = spawn(
  BROWSER,
  [
    `--remote-debugging-port=${PORT}`,
    `--user-data-dir=${profile}`,
    '--headless=new',
    '--disable-gpu',
    '--no-first-run',
    '--no-default-browser-check',
    'about:blank',
  ],
  {stdio: 'ignore'},
);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitForCdp() {
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${PORT}/json/version`);
      if (r.ok) return await r.json();
    } catch (err) {
      /* 还没起来 */
    }
    await sleep(250);
  }
  throw new Error('CDP 端点没起来');
}

/** 极简 CDP 客户端：一个 WebSocket，按 id 配对请求 */
class Cdp {
  constructor(ws) {
    this.ws = ws;
    this.id = 0;
    this.pending = new Map();
    this.events = [];
    ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && this.pending.has(msg.id)) {
        const {resolve, reject} = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        msg.error ? reject(new Error(JSON.stringify(msg.error))) : resolve(msg.result);
      } else if (msg.method) {
        this.events.push(msg);
      }
    });
  }
  send(method, params = {}) {
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      this.pending.set(id, {resolve, reject});
      this.ws.send(JSON.stringify({id, method, params}));
    });
  }
  /** 在页面里求值，返回 JSON 化的结果 */
  async eval(expression) {
    const r = await this.send('Runtime.evaluate', {
      expression: `(() => { ${expression} })()`,
      returnByValue: true,
      awaitPromise: true,
    });
    if (r.exceptionDetails) {
      throw new Error(r.exceptionDetails.exception?.description || '页面脚本异常');
    }
    return r.result.value;
  }
}

const checks = [];
function check(name, ok, detail) {
  checks.push({name, ok, detail});
  console.log(`  ${ok ? 'ok  ' : 'FAIL'}  ${name}${ok || !detail ? '' : `\n        ${detail}`}`);
}

let cdp;
try {
  await waitForCdp();

  // 新开一个标签页并连上
  const targets = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
  const page = targets.find((t) => t.type === 'page');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve);
    ws.addEventListener('error', reject);
  });
  cdp = new Cdp(ws);
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');

  async function goto(url) {
    await cdp.send('Page.navigate', {url});
    await sleep(2500);
  }

  /* 1. 带 ?compose=1 → 按钮出现 */
  await goto(`${BASE}/notes/?compose=1`);
  const hasButton = await cdp.eval(
    `return [...document.querySelectorAll('button')].some((b) => b.textContent.includes('写心得'));`,
  );
  check('带 ?compose=1 时出现「✍️ 写心得」按钮', hasButton === true);

  /* 2. 点击展开面板 */
  await cdp.eval(
    `const b = [...document.querySelectorAll('button')].find((x) => x.textContent.includes('写心得'));
     if (b) b.click();
     return true;`,
  );
  await sleep(600);
  const panel = await cdp.eval(
    `const p = document.querySelector('[role="dialog"]');
     return p ? {title: !!p.querySelector('input'), body: !!p.querySelector('textarea'), preview: !!p.querySelector('pre')} : null;`,
  );
  check(
    '点击后面板展开（标题输入 / 正文输入 / markdown 预览）',
    panel && panel.title && panel.body && panel.preview,
    JSON.stringify(panel),
  );

  /* 3. 输入标题与正文 → 预览更新 */
  await cdp.eval(
    `const p = document.querySelector('[role="dialog"]');
     const set = (el, v) => {
       const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
       Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, v);
       el.dispatchEvent(new Event('input', {bubbles: true}));
     };
     set(p.querySelector('input'), 'Bayes 的坑');
     set(p.querySelector('textarea'), '先验被忽略，和检测阳性不等于患病是同一件事。');
     return true;`,
  );
  await sleep(400);
  const preview = await cdp.eval(
    `const p = document.querySelector('[role="dialog"]');
     const t = p.querySelector('pre').textContent;
     return {hasTitle: t.includes('Bayes 的坑'), hasBody: t.includes('先验被忽略'), hasSlug: /slug: \\d{4}-\\d{2}-\\d{2}-/.test(t), hasDate: /date: \\d{4}-\\d{2}-\\d{2}/.test(t), hasRead: t.includes('## 今天读了')};`,
  );
  check(
    '输入标题/正文后预览实时更新，frontmatter 齐全',
    preview.hasTitle && preview.hasBody && preview.hasSlug && preview.hasDate && preview.hasRead,
    JSON.stringify(preview),
  );

  /* 4. 「今天读了」随当天读过的教程变化 */
  const before = await cdp.eval(
    `const p = document.querySelector('[role="dialog"]');
     return p.querySelector('pre').textContent.includes('今天没有记录到阅读痕迹');`,
  );
  check('未读过时「今天读了」给出明确占位', before === true);

  // 先访问一篇教程（进度模块会记时间戳），再回来打开面板
  await goto(`${BASE}/docs/poetry/9/`);
  await goto(`${BASE}/notes/?compose=1`);
  await cdp.eval(
    `const b = [...document.querySelectorAll('button')].find((x) => x.textContent.includes('写心得'));
     if (b) b.click();
     return true;`,
  );
  await sleep(600);
  const after = await cdp.eval(
    `const p = document.querySelector('[role="dialog"]');
     const t = p.querySelector('pre').textContent;
     return {listed: t.includes('/docs/poetry/9'), stillEmpty: t.includes('今天没有记录到阅读痕迹')};`,
  );
  check(
    '读过教程后，「今天读了」列出该篇站内链接',
    after.listed === true && after.stillEmpty === false,
    JSON.stringify(after),
  );

  /* 5. 不带参数 → 按钮不出现（普通访客看不到用不了的功能）
        注意：写作台首次用 ?compose=1 打开后会记住（mydoc:composer=on），
        所以这条检查必须用全新的浏览器配置，否则本地记住的开关会让按钮继续出现。*/
  await goto(`${BASE}/notes/`);
  const noButton = await cdp.eval(
    `return ![...document.querySelectorAll('button')].some((b) => b.textContent.includes('写心得'));`,
  );
  check('不带 ?compose=1 时普通访客看不到写作台（全新会话）', noButton === true);

  // 用一个干净的 storage 复测：清掉记住开关后，按钮应当消失
  await cdp.eval(`window.localStorage.removeItem('mydoc:composer'); return true;`);
  await goto(`${BASE}/notes/`);
  const afterClear = await cdp.eval(
    `return ![...document.querySelectorAll('button')].some((b) => b.textContent.includes('写心得'));`,
  );
  check('清掉记住开关后写作台不再出现', afterClear === true);
} catch (err) {
  check('UI 自测执行', false, err.message);
} finally {
  try {
    proc.kill();
  } catch (err) {
    /* ignore */
  }
}

const failed = checks.filter((c) => !c.ok);
console.log(`\n合计 ${checks.length} 项通过 ${checks.length - failed.length} 项失败 ${failed.length}`);
process.exit(failed.length ? 1 : 0);

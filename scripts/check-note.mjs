#!/usr/bin/env node
// @ts-check
/**
 * 心得写作台的逻辑自测（node scripts/check-note.mjs）：
 *   1. slug 生成：ASCII 化 + 中文回退
 *   2. markdown 骨架：frontmatter 字段齐全、slug 与文件名一致
 *   3. 「今天读了」清单：按 localStorage 时间戳筛出当天读过的站点
 *   4. 进度记录：重读刷新时间戳（于是今天碰过的都在列表里）
 *
 * 用假的 localStorage 驱动 src/utils/progress.js，验证真实行为而非复制逻辑。
 */
import assert from 'node:assert';
import path from 'node:path';
import {pathToFileURL, fileURLToPath} from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const importSrc = (rel) => import(pathToFileURL(path.join(ROOT, rel)).href);

/** 假 localStorage（progress.js 依赖 window.localStorage） */
const store = new Map();
globalThis.window = {
  localStorage: {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  },
  dispatchEvent: () => {},
};

/** src/utils/progress.js 是 ESM，直接 import 即可 */
const {markRead, readProgress, readProgressTimes, readOnDay, dateKey} = await importSrc(
  path.join('src', 'utils', 'progress.js'),
);
const {slugify, buildNoteMarkdown, formatReadList} = await importSrc(
  path.join('src', 'utils', 'note.js'),
);

const checks = [];
function check(name, fn) {
  try {
    fn();
    checks.push({name, ok: true});
  } catch (err) {
    checks.push({name, ok: false, message: err.message});
  }
}

const now = Date.now();
const yesterday = now - 24 * 3600 * 1000;

check('slug：标题转成 URL 友好形式并保留中文', () => {
  assert.equal(slugify('Fourier Analysis'), 'fourier-analysis');
  assert.equal(slugify('  Bayes  定理! '), 'bayes-定理');
});

check('slug：中文标题保留字母数字，空标题回退为 note', () => {
  assert.equal(slugify('今天想通了什么'), '今天想通了什么');
  assert.equal(slugify('Bayes 定理!'), 'bayes-定理');
  assert.equal(slugify(''), 'note');
});

check('markdown：frontmatter 字段齐全且 slug 与文件名一致', () => {
  const md = buildNoteMarkdown({
    title: '对仗是通用的记忆容器',
    body: '正文一段',
    slug: '2026-11-27-note',
    date: '2026-11-27',
    read: [],
  });
  assert.match(md, /^---\n/);
  assert.match(md, /slug: 2026-11-27-note\n/);
  assert.match(md, /title: 对仗是通用的记忆容器\n/);
  assert.match(md, /authors: \[scholar\]\n/);
  assert.match(md, /tags: \[心得\]\n/);
  assert.match(md, /date: 2026-11-27\n/);
  assert.match(md, /<!-- truncate -->/);
  assert.match(md, /## 今天读了/);
});

check('markdown：空正文有占位提示，不留空段', () => {
  const md = buildNoteMarkdown({title: 't', body: '', slug: 's', date: '2026-11-27', read: []});
  assert.match(md, /（在这里写今天想通了什么）/);
});

check('markdown：「今天读了」把读过的教程列成站内链接', () => {
  const md = buildNoteMarkdown({
    title: 't',
    body: 'b',
    slug: 's',
    date: '2026-11-27',
    read: [{title: '9. 格言集', to: '/docs/poetry/9', track: '诗歌文章'}],
  });
  assert.match(md, /- \[9\. 格言集\]\(\/docs\/poetry\/9\)　（诗歌文章）/);
});

check('清单：没有阅读痕迹时给出明确占位，不留空列表', () => {
  assert.match(formatReadList([]), /（今天没有记录到阅读痕迹）/);
});

check('进度：记录后进入已读集合', () => {
  markRead('poetry/9');
  assert.ok(readProgress().has('poetry/9'));
});

check('进度：记录时间戳写入独立存储位', () => {
  const times = readProgressTimes();
  assert.equal(typeof times['poetry/9'], 'number');
});

check('「今天读了」：只含今天读过的站点，不含昨天的', () => {
  // 昨天读的：手动塞进时间戳映射，模拟旧记录
  const times = readProgressTimes();
  times['math/7'] = yesterday;
  window.localStorage.setItem('mydoc:progress:at', JSON.stringify(times));
  window.localStorage.setItem('mydoc:progress', JSON.stringify(['poetry/9', 'math/7']));

  const today = readOnDay(new Date());
  assert.ok(today.includes('poetry/9'), '今天读的应在列表里');
  assert.ok(!today.includes('math/7'), '昨天读的不应在列表里');
});

check('「今天读了」：重读刷新时间戳，于是旧教程重新进入今天', () => {
  const times = readProgressTimes();
  times['math/7'] = yesterday;
  window.localStorage.setItem('mydoc:progress:at', JSON.stringify(times));
  assert.ok(!readOnDay(new Date()).includes('math/7'));

  markRead('math/7');
  assert.ok(readOnDay(new Date()).includes('math/7'), '重读后应回到今天');
});

check('日期键：本地时区 YYYY-MM-DD', () => {
  const d = new Date(2026, 10, 27, 8, 30);
  assert.equal(dateKey(d.getTime()), '2026-11-27');
});

check('损坏的 localStorage 不抛异常，按空处理', () => {
  window.localStorage.setItem('mydoc:progress', '{不是 JSON');
  window.localStorage.setItem('mydoc:progress:at', '[]');
  assert.equal(readProgress().size, 0);
  assert.deepEqual(readProgressTimes(), {});
});

const failed = checks.filter((c) => !c.ok);
for (const c of checks) {
  console.log(`  ${c.ok ? 'ok  ' : 'FAIL'}  ${c.name}${c.ok ? '' : `\n        ${c.message}`}`);
}
console.log(`\n合计 ${checks.length} 项通过 ${checks.length - failed.length} 项失败 ${failed.length}`);
if (failed.length) {
  process.exit(1);
}

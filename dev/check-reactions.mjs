#!/usr/bin/env node
// @ts-check
/**
 * 心得互动前端纯逻辑自测（node dev/check-reactions.mjs）：
 *   1. slug 规整：中文/字母/数字开头可接受，含空格、斜杠、空值回退空串
 *   2. 访客 id：首次生成并持久化，之后复用；storage 不可用时返回临时 id 不崩
 *   3. 本地点赞兜底：写入 / 读取 / 取消
 *   4. 留言前端校验：空、超长、昵称超长、正常
 *   5. apiRequest：成功解包、服务端错误透传、断网 / 非 JSON / 未配置都返回 ok:false 而不抛异常
 */
import assert from 'node:assert/strict';
import path from 'node:path';
import {pathToFileURL, fileURLToPath} from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const {
  VISITOR_KEY,
  MAX_COMMENT_LENGTH,
  normalizeSlug,
  isVisitorId,
  getOrCreateVisitorId,
  readLocalLiked,
  writeLocalLiked,
  commentError,
  apiRequest,
} = await import(pathToFileURL(path.join(ROOT, 'src/utils/reactions.js')).href);

let passed = 0;
const failures = [];
async function check(name, fn) {
  try {
    await fn();
    passed += 1;
  } catch (err) {
    failures.push({name, err});
  }
}

function fakeStorage() {
  const map = new Map();
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: (key) => map.delete(key),
    map,
  };
}

await check('normalizeSlug：合法 slug 保留，非法回退空串', () => {
  assert.equal(normalizeSlug('2026-12-24-rust-gui框架'), '2026-12-24-rust-gui框架');
  assert.equal(normalizeSlug('  note_1  '), 'note_1');
  assert.equal(normalizeSlug('a/b'), '');
  assert.equal(normalizeSlug('2026-12-24 心得'), '');
  assert.equal(normalizeSlug(''), '');
  assert.equal(normalizeSlug(undefined), '');
  assert.equal(normalizeSlug('-dash'), '');
});

await check('访客 id：首次生成并持久化，之后复用', () => {
  const storage = fakeStorage();
  const first = getOrCreateVisitorId(storage);
  assert.equal(isVisitorId(first), true);
  assert.equal(storage.getItem(VISITOR_KEY), first);
  assert.equal(getOrCreateVisitorId(storage), first, '同一浏览器再次访问复用同一个 id');

  const other = fakeStorage();
  assert.notEqual(getOrCreateVisitorId(other), first, '不同浏览器 id 不同');
});

await check('访客 id：已有损坏值会被替换；storage 抛错时返回临时 id', () => {
  const storage = fakeStorage();
  storage.setItem(VISITOR_KEY, 'bad!');
  const fixed = getOrCreateVisitorId(storage);
  assert.equal(isVisitorId(fixed), true);
  assert.equal(storage.getItem(VISITOR_KEY), fixed);

  const broken = {
    getItem() {
      throw new Error('blocked');
    },
    setItem() {
      throw new Error('blocked');
    },
  };
  assert.equal(isVisitorId(getOrCreateVisitorId(broken)), true);
  assert.equal(isVisitorId(getOrCreateVisitorId(undefined)), true);
});

await check('本地点赞兜底：写入 / 读取 / 取消', () => {
  const storage = fakeStorage();
  const slug = '2026-12-24-rust-gui框架';
  assert.equal(readLocalLiked(slug, storage), false);
  writeLocalLiked(slug, true, storage);
  assert.equal(readLocalLiked(slug, storage), true);
  assert.equal(readLocalLiked('another-post', storage), false, '不同心得互不影响');
  writeLocalLiked(slug, false, storage);
  assert.equal(readLocalLiked(slug, storage), false);
  assert.equal(readLocalLiked(slug, undefined), false, '没有 storage 时安静返回 false');
});

await check('留言前端校验', () => {
  assert.match(commentError({body: '   '}), /不能为空/);
  assert.match(commentError({body: '字'.repeat(MAX_COMMENT_LENGTH + 1)}), /最多 500 字/);
  assert.match(commentError({nickname: '名'.repeat(25), body: '正文'}), /昵称最多 24 字/);
  assert.equal(commentError({nickname: '小鱼', body: '正文'}), null);
  assert.equal(commentError({body: '字'.repeat(MAX_COMMENT_LENGTH)}), null);
  assert.equal(commentError(), '留言内容不能为空。');
});

await check('apiRequest：成功解包并正确拼 URL / 方法 / 请求体', async () => {
  let seen = null;
  const fakeFetch = async (url, options) => {
    seen = {url, options};
    return new Response(JSON.stringify({ok: true, data: {likes: 2, liked: true}}), {
      status: 200,
      headers: {'content-type': 'application/json'},
    });
  };
  const okRes = await apiRequest('https://api.example.com/', '/api/posts/a/likes', {
    method: 'POST',
    query: {visitorId: 'visitor-1234', empty: '', omit: null},
    body: {visitorId: 'visitor-1234'},
    fetchImpl: fakeFetch,
  });
  assert.deepEqual(okRes, {ok: true, data: {likes: 2, liked: true}});
  assert.equal(seen.url, 'https://api.example.com/api/posts/a/likes?visitorId=visitor-1234');
  assert.equal(seen.options.method, 'POST');
  assert.equal(seen.options.credentials, 'omit');
  assert.equal(seen.options.headers['content-type'], 'application/json');
  assert.equal(seen.options.body, JSON.stringify({visitorId: 'visitor-1234'}));

  await apiRequest('https://api.example.com', '/api/health', {fetchImpl: fakeFetch});
  assert.equal(seen.url, 'https://api.example.com/api/health');
  assert.equal(seen.options.method, 'GET');
  assert.equal(seen.options.body, undefined);
});

await check('apiRequest：服务端错误、非 JSON、断网、未配置都不抛异常', async () => {
  const serverError = await apiRequest('https://api.example.com', '/api/x', {
    fetchImpl: async () =>
      new Response(JSON.stringify({ok: false, error: {code: 'invalid_body', message: '留言内容不能为空。'}}), {
        status: 400,
      }),
  });
  assert.equal(serverError.ok, false);
  assert.equal(serverError.error.code, 'invalid_body');
  assert.equal(serverError.error.message, '留言内容不能为空。');

  const html = await apiRequest('https://api.example.com', '/api/x', {
    fetchImpl: async () => new Response('<html>bad gateway</html>', {status: 502}),
  });
  assert.equal(html.ok, false);
  assert.equal(html.error.code, 'http_error');

  const offline = await apiRequest('https://api.example.com', '/api/x', {
    fetchImpl: async () => {
      throw new TypeError('Failed to fetch');
    },
  });
  assert.equal(offline.ok, false);
  assert.equal(offline.error.code, 'offline');

  const noFetch = await apiRequest('https://api.example.com', '/api/x', {fetchImpl: null});
  assert.equal(noFetch.ok, false);
  assert.equal(noFetch.error.code, 'offline');

  const notConfigured = await apiRequest('', '/api/x', {fetchImpl: async () => new Response('{}')});
  assert.equal(notConfigured.ok, false);
  assert.equal(notConfigured.error.code, 'not_configured');
});

if (failures.length > 0) {
  for (const {name, err} of failures) {
    console.error(`✗ ${name}`);
    console.error(String(err?.stack || err).split('\n').slice(0, 6).join('\n'));
  }
  console.error(`\ncheck:reactions 失败 ${failures.length} 项，通过 ${passed} 项`);
  process.exit(1);
}
console.log(`check:reactions 全部通过（${passed} 项）`);
#!/usr/bin/env node
// @ts-check
/**
 * 心得互动接口的契约回归（node dev/check-api.mjs）：
 * 不监听端口，直接把 Request 交给 createApp，验证真实路由与存储行为。
 *
 *   1. 健康检查 / 404 / 405
 *   2. 点赞：幂等、取消、按访客区分、非法入参 400
 *   3. 阅读数：同一访客只记一次
 *   4. 留言：入库待审（公开看不到）→ 审核放行 → 隐藏 → 删除
 *   5. 管理接口：未配置口令 503、口令错误 401
 *   6. CORS：白名单来源带跨域头、其他来源不带；OPTIONS 预检 204
 *   7. 限流 429、请求体过大 413、非法 JSON 400
 *   8. 文件存储：写入落盘、重开仍在；文件损坏时留档并按空库启动
 */
import assert from 'node:assert/strict';
import {mkdtemp, readFile, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {pathToFileURL, fileURLToPath} from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const load = (rel) => import(pathToFileURL(path.join(ROOT, rel)).href);
const {createApp} = await load('miaoda-api/src/app.js');
const {createMemoryStore, createFileStore} = await load('miaoda-api/src/store.js');
const {parseSlug, cleanCommentBody, cleanNickname} = await load('miaoda-api/src/validate.js');

const ORIGIN = 'https://chxu11.github.io';
const TOKEN = 'test-admin-token';
const SLUG = '2026-12-24-rust-gui框架';
const VISITOR_A = '11111111-1111-4111-8111-111111111111';
const VISITOR_B = '22222222-2222-4222-8222-222222222222';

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

function makeApp(overrides = {}) {
  const store = overrides.store ?? createMemoryStore();
  const app = createApp({
    store,
    adminToken: TOKEN,
    allowedOrigins: [ORIGIN],
    rateLimit: {windowMs: 60_000, max: 1000},
    ...overrides,
  });
  return {store, app};
}

function call(app, method, urlPath, {body, headers = {}, origin} = {}) {
  const h = new Headers(headers);
  if (origin) {
    h.set('origin', origin);
  }
  let payload;
  if (body !== undefined) {
    payload = typeof body === 'string' ? body : JSON.stringify(body);
    if (!h.has('content-type')) {
      h.set('content-type', 'application/json');
    }
  }
  return app(new Request(`http://localhost${urlPath}`, {method, headers: h, body: payload}));
}

async function jsonOf(response) {
  return response.json();
}
const postPath = (slug = SLUG) => `/api/posts/${encodeURIComponent(slug)}`;

// ---------- 1. 基础路由 ----------
await check('健康检查返回存储类型', async () => {
  const {app} = makeApp();
  const res = await call(app, 'GET', '/api/health');
  assert.equal(res.status, 200);
  const json = await jsonOf(res);
  assert.equal(json.ok, true);
  assert.equal(json.data.service, 'mydoc-api');
  assert.equal(json.data.storage, 'memory');
});

await check('未知路径 404、方法不对 405 并带 allow', async () => {
  const {app} = makeApp();
  const missing = await call(app, 'GET', '/api/nope');
  assert.equal(missing.status, 404);
  assert.equal((await jsonOf(missing)).error.code, 'not_found');

  const wrong = await call(app, 'PUT', `${postPath()}/likes`);
  assert.equal(wrong.status, 405);
  assert.equal(wrong.headers.get('allow'), 'POST, DELETE');
  assert.equal((await jsonOf(wrong)).error.code, 'method_not_allowed');
});

// ---------- 2. 点赞 ----------
await check('点赞幂等、按访客区分、可取消', async () => {
  const {app} = makeApp();
  const before = await jsonOf(await call(app, 'GET', `${postPath()}/interactions`));
  assert.deepEqual([before.data.likes, before.data.liked, before.data.views], [0, false, 0]);

  const first = await jsonOf(await call(app, 'POST', `${postPath()}/likes`, {body: {visitorId: VISITOR_A}}));
  assert.deepEqual([first.data.likes, first.data.liked], [1, true]);

  const again = await jsonOf(await call(app, 'POST', `${postPath()}/likes`, {body: {visitorId: VISITOR_A}}));
  assert.deepEqual([again.data.likes, again.data.liked], [1, true], '同一访客重复点赞不累加');

  const other = await jsonOf(await call(app, 'POST', `${postPath()}/likes`, {body: {visitorId: VISITOR_B}}));
  assert.equal(other.data.likes, 2);

  const mine = await jsonOf(await call(app, 'GET', `${postPath()}/interactions?visitorId=${VISITOR_A}`));
  assert.equal(mine.data.liked, true);
  const anonymous = await jsonOf(await call(app, 'GET', `${postPath()}/interactions`));
  assert.equal(anonymous.data.liked, false, '不带访客标识时 liked 恒为 false');

  const removed = await jsonOf(
    await call(app, 'DELETE', `${postPath()}/likes?visitorId=${VISITOR_A}`),
  );
  assert.deepEqual([removed.data.likes, removed.data.liked], [1, false]);

  const twice = await jsonOf(
    await call(app, 'DELETE', `${postPath()}/likes?visitorId=${VISITOR_A}`),
  );
  assert.equal(twice.data.likes, 1, '重复取消不报错、不扣成负数');
});

await check('不同心得的点赞互不影响', async () => {
  const {app} = makeApp();
  await call(app, 'POST', `${postPath('post-a')}/likes`, {body: {visitorId: VISITOR_A}});
  const b = await jsonOf(await call(app, 'GET', `${postPath('post-b')}/interactions`));
  assert.equal(b.data.likes, 0);
});

await check('非法 slug / 访客标识返回 400', async () => {
  const {app} = makeApp();
  const badVisitor = await call(app, 'POST', `${postPath()}/likes`, {body: {visitorId: 'x'}});
  assert.equal(badVisitor.status, 400);
  assert.equal((await jsonOf(badVisitor)).error.code, 'invalid_visitor');

  const badSlug = await call(app, 'GET', `${postPath('bad slug!')}/interactions`);
  assert.equal(badSlug.status, 400);
  assert.equal((await jsonOf(badSlug)).error.code, 'invalid_slug');

  const badQuery = await call(app, 'GET', `${postPath()}/interactions?visitorId=no`);
  assert.equal(badQuery.status, 400);
  assert.equal((await jsonOf(badQuery)).error.code, 'invalid_visitor');
});

// ---------- 3. 阅读数 ----------
await check('阅读数同一访客只记一次', async () => {
  const {app} = makeApp();
  const first = await jsonOf(await call(app, 'POST', `${postPath()}/views`, {body: {visitorId: VISITOR_A}}));
  assert.equal(first.data.views, 1);
  const again = await jsonOf(await call(app, 'POST', `${postPath()}/views`, {body: {visitorId: VISITOR_A}}));
  assert.equal(again.data.views, 1, '刷新页面不重复计数');
  const other = await jsonOf(await call(app, 'POST', `${postPath()}/views`, {body: {visitorId: VISITOR_B}}));
  assert.equal(other.data.views, 2);
});

// ---------- 4. 留言与审核 ----------
await check('留言入库待审 → 放行可见 → 隐藏 → 删除', async () => {
  const {app} = makeApp();
  const created = await call(app, 'POST', `${postPath()}/comments`, {
    body: {visitorId: VISITOR_A, nickname: '  小鱼  ', body: '  第一条留言  '},
  });
  assert.equal(created.status, 201);
  const createdJson = await jsonOf(created);
  assert.equal(createdJson.data.pending, true);
  assert.equal(createdJson.data.comment.nickname, '小鱼');
  assert.equal(createdJson.data.comment.body, '第一条留言');
  const id = createdJson.data.comment.id;

  const pubBefore = await jsonOf(await call(app, 'GET', `${postPath()}/interactions`));
  assert.equal(pubBefore.data.comments.length, 0, '待审留言不出现在公开页');

  const denied = await call(app, 'GET', '/api/admin/comments');
  assert.equal(denied.status, 401);
  const wrong = await call(app, 'GET', '/api/admin/comments', {headers: {'x-mydoc-admin-token': 'nope'}});
  assert.equal(wrong.status, 401);

  const pending = await jsonOf(
    await call(app, 'GET', '/api/admin/comments', {headers: {'x-mydoc-admin-token': TOKEN}}),
  );
  assert.equal(pending.data.comments.length, 1);
  assert.equal(pending.data.comments[0].hidden, true);
  assert.equal(pending.data.comments[0].slug, SLUG);

  const approved = await jsonOf(
    await call(app, 'POST', `/api/admin/comments/${id}`, {
      headers: {'x-mydoc-admin-token': TOKEN},
      body: {action: 'approve'},
    }),
  );
  assert.equal(approved.data.comment.hidden, false);

  const pubAfter = await jsonOf(await call(app, 'GET', `${postPath()}/interactions`));
  assert.equal(pubAfter.data.comments.length, 1);
  assert.equal(pubAfter.data.comments[0].body, '第一条留言');
  assert.equal('hidden' in pubAfter.data.comments[0], false, '公开返回不暴露 hidden 字段');
  assert.equal('visitorId' in pubAfter.data.comments[0], false, '公开返回不暴露访客标识');

  await call(app, 'POST', `/api/admin/comments/${id}`, {
    headers: {'x-mydoc-admin-token': TOKEN},
    body: {action: 'hide'},
  });
  const pubHidden = await jsonOf(await call(app, 'GET', `${postPath()}/interactions`));
  assert.equal(pubHidden.data.comments.length, 0);

  const removed = await call(app, 'POST', `/api/admin/comments/${id}`, {
    headers: {'x-mydoc-admin-token': TOKEN},
    body: {action: 'delete'},
  });
  assert.equal(removed.status, 200);
  const all = await jsonOf(
    await call(app, 'GET', '/api/admin/comments?status=all', {headers: {'x-mydoc-admin-token': TOKEN}}),
  );
  assert.equal(all.data.comments.length, 0);

  const again = await call(app, 'POST', `/api/admin/comments/${id}`, {
    headers: {'x-mydoc-admin-token': TOKEN},
    body: {action: 'delete'},
  });
  assert.equal(again.status, 404);
});

await check('留言入参校验：空内容 / 超长 / 昵称截断 / 非法动作', async () => {
  const {app} = makeApp();
  const empty = await call(app, 'POST', `${postPath()}/comments`, {
    body: {visitorId: VISITOR_A, body: '   '},
  });
  assert.equal(empty.status, 400);
  assert.equal((await jsonOf(empty)).error.code, 'invalid_body');

  const long = await call(app, 'POST', `${postPath()}/comments`, {
    body: {visitorId: VISITOR_A, body: '字'.repeat(501)},
  });
  assert.equal(long.status, 400);
  assert.equal((await jsonOf(long)).error.code, 'body_too_long');

  const longNick = await jsonOf(
    await call(app, 'POST', `${postPath()}/comments`, {
      body: {visitorId: VISITOR_A, nickname: '名'.repeat(40), body: '正文'},
    }),
  );
  assert.equal([...longNick.data.comment.nickname].length, 24, '昵称截断到 24 字');

  const badAction = await call(app, 'POST', '/api/admin/comments/1', {
    headers: {'x-mydoc-admin-token': TOKEN},
    body: {action: 'publish'},
  });
  assert.equal(badAction.status, 400);

  const badStatus = await call(app, 'GET', '/api/admin/comments?status=x', {
    headers: {'x-mydoc-admin-token': TOKEN},
  });
  assert.equal(badStatus.status, 400);
});

await check('未配置管理口令时管理接口 503', async () => {
  const {app} = makeApp({adminToken: ''});
  const res = await call(app, 'GET', '/api/admin/comments');
  assert.equal(res.status, 503);
  assert.equal((await jsonOf(res)).error.code, 'admin_disabled');
});

// ---------- 6. CORS ----------
await check('CORS：白名单来源带跨域头，其他来源不带', async () => {
  const {app} = makeApp();
  const allowed = await call(app, 'GET', '/api/health', {origin: ORIGIN});
  assert.equal(allowed.headers.get('access-control-allow-origin'), ORIGIN);
  assert.match(allowed.headers.get('access-control-allow-methods') || '', /POST/);

  const evil = await call(app, 'GET', '/api/health', {origin: 'https://evil.example'});
  assert.equal(evil.headers.get('access-control-allow-origin'), null);

  const preflight = await call(app, 'OPTIONS', `${postPath()}/likes`, {origin: ORIGIN});
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get('access-control-allow-origin'), ORIGIN);
  assert.match(preflight.headers.get('access-control-allow-headers') || '', /x-mydoc-admin-token/);

  const evilPreflight = await call(app, 'OPTIONS', `${postPath()}/likes`, {origin: 'https://evil.example'});
  assert.equal(evilPreflight.headers.get('access-control-allow-origin'), null);
});

await check('CORS 头在错误响应上同样生效（浏览器能读到错误信息）', async () => {
  const {app} = makeApp();
  const res = await call(app, 'GET', '/api/nope', {origin: ORIGIN});
  assert.equal(res.status, 404);
  assert.equal(res.headers.get('access-control-allow-origin'), ORIGIN);
});

// ---------- 7. 限流与请求体 ----------
await check('写接口超过阈值返回 429，GET 不计数', async () => {
  let clock = 1_000_000;
  const {app} = makeApp({rateLimit: {windowMs: 60_000, max: 2}, now: () => clock});
  for (let i = 0; i < 2; i += 1) {
    const res = await call(app, 'POST', `${postPath()}/likes`, {body: {visitorId: VISITOR_A}});
    assert.equal(res.status, 200);
  }
  const third = await call(app, 'POST', `${postPath()}/likes`, {body: {visitorId: VISITOR_B}});
  assert.equal(third.status, 429);
  assert.equal((await jsonOf(third)).error.code, 'rate_limited');
  assert.equal(third.headers.get('retry-after'), '60');

  clock += 61_000;
  const afterWindow = await call(app, 'POST', `${postPath()}/likes`, {body: {visitorId: VISITOR_B}});
  assert.equal(afterWindow.status, 200, '窗口过后恢复');
});

await check('请求体过大 413、非法 JSON 400', async () => {
  const {app} = makeApp();
  const huge = await call(app, 'POST', `${postPath()}/comments`, {
    body: {visitorId: VISITOR_A, body: 'a'.repeat(20_000)},
  });
  assert.equal(huge.status, 413);
  assert.equal((await jsonOf(huge)).error.code, 'payload_too_large');

  const bad = await call(app, 'POST', `${postPath()}/likes`, {body: '{oops'});
  assert.equal(bad.status, 400);
  assert.equal((await jsonOf(bad)).error.code, 'invalid_json');

  const array = await call(app, 'POST', `${postPath()}/likes`, {body: '[]'});
  assert.equal(array.status, 400);
});

// ---------- 8. 文件存储 ----------
await check('文件存储：写入落盘，重新打开仍在；损坏文件留档后按空库启动', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'mydoc-api-'));
  const file = path.join(dir, 'db.json');
  try {
    const storeA = await createFileStore(file);
    const appA = makeApp({store: storeA}).app;
    await call(appA, 'POST', `${postPath()}/likes`, {body: {visitorId: VISITOR_A}});
    await call(appA, 'POST', `${postPath()}/views`, {body: {visitorId: VISITOR_A}});
    await call(appA, 'POST', `${postPath()}/comments`, {
      body: {visitorId: VISITOR_A, nickname: '阿潜', body: '落盘了吗'},
    });
    // 等待串行写队列把快照写到磁盘
    let saved = null;
    for (let i = 0; i < 40; i += 1) {
      try {
        saved = JSON.parse(await readFile(file, 'utf8'));
        if (saved.comments?.length === 1) {
          break;
        }
      } catch (err) {
        // 第一次写队列还没落盘，文件尚未出现
      }
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
    assert.equal(saved.reactions.length, 1);
    assert.equal(saved.comments.length, 1);
    await storeA.close();

    const storeB = await createFileStore(file);
    const appB = makeApp({store: storeB}).app;
    const summary = await jsonOf(await call(appB, 'GET', `${postPath()}/interactions?visitorId=${VISITOR_A}`));
    assert.deepEqual([summary.data.likes, summary.data.liked, summary.data.views], [1, true, 1]);
    const pending = await jsonOf(
      await call(appB, 'GET', '/api/admin/comments', {headers: {'x-mydoc-admin-token': TOKEN}}),
    );
    assert.equal(pending.data.comments[0].body, '落盘了吗');
    await storeB.close();

    await writeFile(file, '{broken', 'utf8');
    const storeC = await createFileStore(file);
    const appC = makeApp({store: storeC}).app;
    const fresh = await jsonOf(await call(appC, 'GET', `${postPath()}/interactions`));
    assert.equal(fresh.data.likes, 0, '损坏文件不影响启动');
    await storeC.close();
  } finally {
    await rm(dir, {recursive: true, force: true, maxRetries: 10, retryDelay: 50});
  }
});

// ---------- 9. 纯函数 ----------
await check('校验函数：slug / 正文 / 昵称', async () => {
  assert.equal(parseSlug(encodeURIComponent(SLUG)), SLUG);
  assert.equal(parseSlug('a/b'), null);
  assert.equal(parseSlug(''), null);
  assert.equal(parseSlug('-bad'), null);
  assert.equal(cleanCommentBody('a\r\n\r\n\r\n\r\nb').body, 'a\n\nb');
  assert.equal(cleanCommentBody(123).ok, false);
  assert.equal(cleanNickname('   '), null);
  assert.equal(cleanNickname(undefined), null);
  assert.equal(cleanNickname('a\u0000b'), 'ab');
});

// ---------- 汇总 ----------
if (failures.length > 0) {
  for (const {name, err} of failures) {
    console.error(`✗ ${name}`);
    console.error(String(err?.stack || err).split('\n').slice(0, 6).join('\n'));
  }
  console.error(`\ncheck:api 失败 ${failures.length} 项，通过 ${passed} 项`);
  process.exit(1);
}
console.log(`check:api 全部通过（${passed} 项）`);
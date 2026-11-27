import assert from 'node:assert/strict';
import {
  handleNoteStatus,
  handlePublishNote,
  normalizeFunctionPath,
} from '../functions/handler.ts';

const author = {id: 'user-1', name: 'Author'};
const env = {
  get(name) {
    return {
      MYDOC_GITHUB_TOKEN: 'test-token',
      MYDOC_NOTE_AUTHOR_IDS: 'user-1,user-2',
    }[name];
  },
};
const date = '2026-11-28';
const slug = `${date}-今天想通了什么`;
const title = '今天想通了什么';
const body = '正文内容';
const markdown = `---
slug: ${slug}
title: ${title}
authors: [scholar]
tags: [心得]
date: ${date}
---

<!-- truncate -->

${body}

## 今天读了

- （今天没有记录到阅读痕迹）
`;

function request(payload = {title, body, slug, date, markdown}, options = {}) {
  return new Request('https://example.test/functions/v1/app/api/notes/publish', {
    method: 'POST',
    headers: {'content-type': 'application/json'},
    body: JSON.stringify(payload),
    ...options,
  });
}

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {'content-type': 'application/json'},
  });
}

const checks = [];
async function check(name, fn) {
  try {
    await fn();
    checks.push({name, ok: true});
    console.log(`  ok   ${name}`);
  } catch (error) {
    checks.push({name, ok: false, message: error.message});
    console.log(`  FAIL ${name}\n       ${error.message}`);
  }
}

await check('路由前缀规范化覆盖本地与线上路径', () => {
  assert.equal(normalizeFunctionPath('/functions/v1/app/api/notes/status'), '/api/notes/status');
  assert.equal(normalizeFunctionPath('/app-d0123456789abcdef0123456789abcdef/api/notes/publish'), '/api/notes/publish');
  assert.equal(normalizeFunctionPath('/functions/v1/app-d0123456789abcdef0123456789abcdef/api/notes/publish'), '/api/notes/publish');
  assert.equal(normalizeFunctionPath('/app'), '/');
  assert.equal(normalizeFunctionPath('/other/app/api/notes'), '/other/app/api/notes');
});

await check('状态接口只返回配置与授权结果', async () => {
  const response = await handleNoteStatus(new Request('https://example.test'), author, env);
  assert.deepEqual(await response.json(), {
    ok: true,
    configured: true,
    authorized: true,
    repository: 'chxu11/mydoc',
    branch: 'main',
  });
});

await check('非作者账号不能发布', async () => {
  const response = await handlePublishNote(request(), {id: 'visitor'}, env);
  assert.equal(response.status, 403);
  assert.equal((await response.json()).error.code, 'forbidden');
});

await check('缺少发布权限配置时返回 503', async () => {
  const response = await handlePublishNote(request(), author, {get: () => undefined});
  assert.equal(response.status, 503);
  assert.equal((await response.json()).error.code, 'service_not_configured');
});

await check('拒绝非 JSON 请求', async () => {
  const response = await handlePublishNote(request({}, {headers: {'content-type': 'text/plain'}}), author, env);
  assert.equal(response.status, 415);
});

await check('新心得通过 GitHub Contents API 创建', async () => {
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({url, init});
    if (init.method === 'GET') {
      return jsonResponse({message: 'Not Found'}, 404);
    }
    return jsonResponse({
      content: {html_url: 'https://github.com/chxu11/mydoc/blob/main/blog/posts/note.md'},
      commit: {html_url: 'https://github.com/chxu11/mydoc/commit/abc'},
    }, 201);
  };

  const response = await handlePublishNote(request(), author, env, fetchImpl);
  const result = await response.json();
  assert.equal(response.status, 200);
  assert.equal(result.ok, true);
  assert.equal(result.created, true);
  assert.equal(calls.length, 2);
  assert.match(calls[0].url, /ref=main$/);
  assert.equal(calls[1].init.method, 'PUT');
  const payload = JSON.parse(calls[1].init.body);
  assert.equal(payload.branch, 'main');
  assert.equal(payload.sha, undefined);
  assert.equal(Buffer.from(payload.content, 'base64').toString('utf8'), markdown);
});

await check('已存在心得会带 SHA 更新', async () => {
  const old = markdown.replace(body, '旧正文');
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({url, init});
    if (init.method === 'GET') {
      return jsonResponse({
        sha: 'existing-sha',
        encoding: 'base64',
        content: Buffer.from(old).toString('base64'),
        html_url: 'https://github.com/chxu11/mydoc/blob/main/blog/posts/note.md',
      });
    }
    return jsonResponse({
      content: {html_url: 'https://github.com/chxu11/mydoc/blob/main/blog/posts/note.md'},
      commit: {html_url: 'https://github.com/chxu11/mydoc/commit/def'},
    }, 200);
  };

  const response = await handlePublishNote(request(), author, env, fetchImpl);
  const result = await response.json();
  assert.equal(result.created, false);
  assert.equal(calls.length, 2);
  assert.equal(JSON.parse(calls[1].init.body).sha, 'existing-sha');
});

await check('内容未变化时不产生空提交', async () => {
  let putCount = 0;
  const fetchImpl = async (_url, init) => {
    if (init.method === 'PUT') putCount += 1;
    return jsonResponse({
      sha: 'existing-sha',
      encoding: 'base64',
      content: Buffer.from(markdown).toString('base64'),
      html_url: 'https://github.com/chxu11/mydoc/blob/main/blog/posts/note.md',
    });
  };

  const response = await handlePublishNote(request(), author, env, fetchImpl);
  const result = await response.json();
  assert.equal(result.unchanged, true);
  assert.equal(putCount, 0);
});

await check('GitHub 授权失败不会泄露上游响应', async () => {
  const fetchImpl = async () => jsonResponse({message: 'Bad credentials', token: 'secret'}, 401);
  const response = await handlePublishNote(request(), author, env, fetchImpl);
  const result = await response.json();
  assert.equal(response.status, 502);
  assert.equal(result.error.code, 'github_auth_failed');
  assert.equal(JSON.stringify(result).includes('Bad credentials'), false);
  assert.equal(JSON.stringify(result).includes('secret'), false);
});

await check('GitHub 网络异常返回稳定错误', async () => {
  const fetchImpl = async () => {
    throw new Error('socket closed');
  };
  const response = await handlePublishNote(request(), author, env, fetchImpl);
  const result = await response.json();
  assert.equal(response.status, 502);
  assert.equal(result.error.code, 'github_request_failed');
  assert.equal(JSON.stringify(result).includes('socket closed'), false);
});

const failed = checks.filter((item) => !item.ok);
console.log(`\n合计 ${checks.length} 项通过 ${checks.length - failed.length} 项失败 ${failed.length}`);
process.exit(failed.length ? 1 : 0);

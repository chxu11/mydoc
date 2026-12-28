/**
 * 接口层：createApp({store, ...}) 返回一个 Fetch 风格的 handler（Request -> Response）。
 * 不监听端口、不读环境变量，方便 dev/check-api.mjs 直接调用；server.mjs 只负责把它挂到 Node HTTP 上。
 *
 * 路由（前缀 /api）：
 *   GET    /api/health
 *   GET    /api/posts/:slug/interactions?visitorId=   汇总：likes / liked / views / 已放行留言
 *   POST   /api/posts/:slug/likes                     {visitorId}
 *   DELETE /api/posts/:slug/likes?visitorId=
 *   POST   /api/posts/:slug/views                     {visitorId}
 *   POST   /api/posts/:slug/comments                  {visitorId, nickname?, body}（入库即待审）
 *   GET    /api/admin/comments?status=pending|visible|all&slug=     需请求头 x-mydoc-admin-token
 *   POST   /api/admin/comments/:id                    {action: approve|hide|delete}
 */
import {createHash, timingSafeEqual} from 'node:crypto';
import {
  MAX_REQUEST_BYTES,
  cleanCommentBody,
  cleanNickname,
  isVisitorId,
  parseCommentId,
  parseSlug,
} from './validate.js';

const DEFAULT_RATE_LIMIT = {windowMs: 60_000, max: 30};
const BASE_HEADERS = {
  'content-type': 'application/json; charset=utf-8',
  'cache-control': 'no-store',
  'x-content-type-options': 'nosniff',
};

function json(status, payload, headers = {}) {
  return new Response(JSON.stringify(payload), {status, headers: {...BASE_HEADERS, ...headers}});
}
function ok(data, status = 200, headers) {
  return json(status, {ok: true, data}, headers);
}
function fail(status, code, message, headers) {
  return json(status, {ok: false, error: {code, message}}, headers);
}

function digest(value) {
  return createHash('sha256').update(String(value)).digest();
}
/** 定长比较，避免按字符逐位比较泄露口令长度/前缀。 */
function sameToken(given, expected) {
  return timingSafeEqual(digest(given), digest(expected));
}

function ipOf(request) {
  const forwarded = request.headers.get('x-forwarded-for') || '';
  return forwarded.split(',')[0].trim() || request.headers.get('x-real-ip') || 'local';
}

async function readJsonBody(request) {
  let text;
  try {
    text = await request.text();
  } catch (err) {
    return {error: fail(400, 'invalid_body', '请求体读取失败。')};
  }
  if (Buffer.byteLength(text, 'utf8') > MAX_REQUEST_BYTES) {
    return {error: fail(413, 'payload_too_large', '请求体过大。')};
  }
  if (!text.trim()) {
    return {value: {}};
  }
  let value;
  try {
    value = JSON.parse(text);
  } catch (err) {
    return {error: fail(400, 'invalid_json', '请求体不是合法的 JSON。')};
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return {error: fail(400, 'invalid_json', '请求体必须是 JSON 对象。')};
  }
  return {value};
}

function toPublicComment(row) {
  return {id: row.id, nickname: row.nickname, body: row.body, createdAt: row.createdAt};
}

export function createApp({
  store,
  adminToken = '',
  allowedOrigins = [],
  rateLimit = DEFAULT_RATE_LIMIT,
  now = () => Date.now(),
} = {}) {
  if (!store) {
    throw new Error('createApp 需要 store');
  }
  const origins = new Set(allowedOrigins);
  const allowAnyOrigin = origins.has('*');
  const hits = new Map();

  function corsHeaders(origin) {
    if (!origin || (!allowAnyOrigin && !origins.has(origin))) {
      return null;
    }
    return {
      'access-control-allow-origin': origin,
      'access-control-allow-methods': 'GET,POST,DELETE,OPTIONS',
      'access-control-allow-headers': 'content-type,x-mydoc-admin-token',
      'access-control-max-age': '600',
      vary: 'Origin',
    };
  }

  function rateLimited(request) {
    const ip = ipOf(request);
    const t = now();
    const entry = hits.get(ip);
    if (!entry || entry.resetAt <= t) {
      hits.set(ip, {count: 1, resetAt: t + rateLimit.windowMs});
      return false;
    }
    entry.count += 1;
    if (hits.size > 5000) {
      for (const [key, value] of hits) {
        if (value.resetAt <= t) {
          hits.delete(key);
        }
      }
    }
    return entry.count > rateLimit.max;
  }

  function adminError(request) {
    if (!adminToken) {
      return fail(503, 'admin_disabled', '未配置管理口令，管理接口未启用。');
    }
    const given = request.headers.get('x-mydoc-admin-token') || '';
    if (!given || !sameToken(given, adminToken)) {
      return fail(401, 'unauthorized', '管理口令不正确。');
    }
    return null;
  }

  const routes = [
    {
      method: 'GET',
      pattern: /^\/api\/health$/,
      handle: () => ok({service: 'mydoc-api', storage: store.kind, time: new Date(now()).toISOString()}),
    },
    {
      method: 'GET',
      pattern: /^\/api\/posts\/([^/]+)\/interactions$/,
      handle: async ({match, url}) => {
        const slug = parseSlug(match[1]);
        if (!slug) {
          return fail(400, 'invalid_slug', '心得标识不合法。');
        }
        const raw = url.searchParams.get('visitorId') || '';
        if (raw && !isVisitorId(raw)) {
          return fail(400, 'invalid_visitor', '访客标识不合法。');
        }
        const summary = await store.summary(slug, raw);
        return ok({slug, ...summary});
      },
    },
    {
      method: 'POST',
      pattern: /^\/api\/posts\/([^/]+)\/likes$/,
      handle: async ({match, body}) => {
        const slug = parseSlug(match[1]);
        if (!slug) {
          return fail(400, 'invalid_slug', '心得标识不合法。');
        }
        if (!isVisitorId(body.visitorId)) {
          return fail(400, 'invalid_visitor', '访客标识不合法。');
        }
        return ok({slug, ...(await store.like(slug, body.visitorId))});
      },
    },
    {
      method: 'DELETE',
      pattern: /^\/api\/posts\/([^/]+)\/likes$/,
      handle: async ({match, url}) => {
        const slug = parseSlug(match[1]);
        if (!slug) {
          return fail(400, 'invalid_slug', '心得标识不合法。');
        }
        const visitorId = url.searchParams.get('visitorId') || '';
        if (!isVisitorId(visitorId)) {
          return fail(400, 'invalid_visitor', '访客标识不合法。');
        }
        return ok({slug, ...(await store.unlike(slug, visitorId))});
      },
    },
    {
      method: 'POST',
      pattern: /^\/api\/posts\/([^/]+)\/views$/,
      handle: async ({match, body}) => {
        const slug = parseSlug(match[1]);
        if (!slug) {
          return fail(400, 'invalid_slug', '心得标识不合法。');
        }
        if (!isVisitorId(body.visitorId)) {
          return fail(400, 'invalid_visitor', '访客标识不合法。');
        }
        return ok({slug, ...(await store.addView(slug, body.visitorId))});
      },
    },
    {
      method: 'POST',
      pattern: /^\/api\/posts\/([^/]+)\/comments$/,
      handle: async ({match, body}) => {
        const slug = parseSlug(match[1]);
        if (!slug) {
          return fail(400, 'invalid_slug', '心得标识不合法。');
        }
        if (!isVisitorId(body.visitorId)) {
          return fail(400, 'invalid_visitor', '访客标识不合法。');
        }
        const checked = cleanCommentBody(body.body);
        if (!checked.ok) {
          return fail(400, checked.code, checked.message);
        }
        const nickname = cleanNickname(body.nickname);
        const comment = await store.addComment(slug, body.visitorId, nickname, checked.body);
        return ok({comment, pending: true}, 201);
      },
    },
    {
      method: 'GET',
      pattern: /^\/api\/admin\/comments$/,
      handle: async ({request, url}) => {
        const denied = adminError(request);
        if (denied) {
          return denied;
        }
        const status = url.searchParams.get('status') || 'pending';
        if (!['pending', 'visible', 'all'].includes(status)) {
          return fail(400, 'invalid_status', 'status 只能是 pending / visible / all。');
        }
        const rawSlug = url.searchParams.get('slug') || '';
        const slug = rawSlug ? parseSlug(rawSlug) : '';
        if (slug === null) {
          return fail(400, 'invalid_slug', '心得标识不合法。');
        }
        const rows = await store.listComments({slug: slug || '', includeHidden: status !== 'visible'});
        const comments = rows.filter((row) =>
          status === 'all' ? true : status === 'pending' ? row.hidden : !row.hidden,
        );
        return ok({comments});
      },
    },
    {
      method: 'POST',
      pattern: /^\/api\/admin\/comments\/([^/]+)$/,
      handle: async ({request, match, body}) => {
        const denied = adminError(request);
        if (denied) {
          return denied;
        }
        const id = parseCommentId(match[1]);
        if (!id) {
          return fail(400, 'invalid_comment_id', '留言编号不合法。');
        }
        const action = body.action;
        if (action === 'approve' || action === 'hide') {
          const comment = await store.setCommentHidden(id, action === 'hide');
          if (!comment) {
            return fail(404, 'not_found', '留言不存在。');
          }
          return ok({comment});
        }
        if (action === 'delete') {
          const removed = await store.deleteComment(id);
          if (!removed) {
            return fail(404, 'not_found', '留言不存在。');
          }
          return ok({deleted: true, id});
        }
        return fail(400, 'invalid_action', 'action 只能是 approve / hide / delete。');
      },
    },
  ];

  return async function handle(request) {
    const url = new URL(request.url);
    const origin = request.headers.get('origin') || '';
    const cors = corsHeaders(origin);
    const withCors = (response) => {
      if (cors) {
        for (const [key, value] of Object.entries(cors)) {
          response.headers.set(key, value);
        }
      }
      return response;
    };

    if (request.method === 'OPTIONS') {
      return new Response(null, {status: 204, headers: cors ? {...cors} : {}});
    }

    const pathMatches = routes.filter((route) => route.pattern.test(url.pathname));
    const route = pathMatches.find((item) => item.method === request.method);
    if (!route) {
      if (pathMatches.length > 0) {
        const allow = [...new Set(pathMatches.map((item) => item.method))].join(', ');
        return withCors(fail(405, 'method_not_allowed', '请求方法不支持。', {allow}));
      }
      return withCors(fail(404, 'not_found', '接口不存在。'));
    }

    if (route.method !== 'GET' && rateLimited(request)) {
      const retryAfter = String(Math.ceil(rateLimit.windowMs / 1000));
      return withCors(fail(429, 'rate_limited', '操作太频繁，请稍后再试。', {'retry-after': retryAfter}));
    }

    let body = {};
    if (route.method === 'POST') {
      const parsed = await readJsonBody(request);
      if (parsed.error) {
        return withCors(parsed.error);
      }
      body = parsed.value;
    }

    try {
      const match = url.pathname.match(route.pattern);
      return withCors(await route.handle({match, url, request, body}));
    } catch (err) {
      return withCors(fail(500, 'internal_error', '服务暂时不可用，请稍后再试。'));
    }
  };
}
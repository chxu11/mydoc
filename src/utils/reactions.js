/**
 * 心得互动的纯逻辑（无 React）：访客标识、本地点赞兜底、留言前端校验、接口请求封装。
 *
 * 独立成模块便于 scripts 里直接 import 测试；不直接依赖 window，
 * storage / fetch 都由调用方传入（默认取 globalThis 上的实现）。
 */

export const VISITOR_KEY = 'mydoc:visitor';
export const API_TIMEOUT_MS = 8000;
export const MAX_COMMENT_LENGTH = 500;
export const MAX_NICKNAME_LENGTH = 24;

// 与 miaoda-api/src/validate.js 保持同一口径：中文/字母/数字开头，后续可含 _ -
const SLUG_RE = /^[\p{L}\p{N}][\p{L}\p{N}_-]{0,119}$/u;
const VISITOR_RE = /^[A-Za-z0-9_-]{8,64}$/;

/** 把博客路由里的 slug 规整成接口用的 slug；不合法返回空串（组件据此不渲染）。 */
export function normalizeSlug(raw) {
  if (typeof raw !== 'string') {
    return '';
  }
  const slug = raw.trim();
  return SLUG_RE.test(slug) ? slug : '';
}

export function isVisitorId(value) {
  return typeof value === 'string' && VISITOR_RE.test(value);
}

export function newVisitorId() {
  const c = globalThis.crypto;
  if (c && typeof c.randomUUID === 'function') {
    return c.randomUUID();
  }
  return `v${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;
}

/** 取本机访客 id；第一次访问时生成并写入 storage。storage 不可用时退回临时 id（不持久化）。 */
export function getOrCreateVisitorId(storage = globalThis.localStorage) {
  try {
    const saved = storage?.getItem(VISITOR_KEY);
    if (isVisitorId(saved)) {
      return saved;
    }
    const id = newVisitorId();
    storage?.setItem(VISITOR_KEY, id);
    return id;
  } catch (err) {
    return newVisitorId();
  }
}

function likeKey(slug) {
  return `mydoc:like:${slug}`;
}

/** 本地点赞兜底：接口连不上时，按钮仍能记住「我赞过」。 */
export function readLocalLiked(slug, storage = globalThis.localStorage) {
  try {
    return storage?.getItem(likeKey(slug)) === '1';
  } catch (err) {
    return false;
  }
}

export function writeLocalLiked(slug, liked, storage = globalThis.localStorage) {
  try {
    if (liked) {
      storage?.setItem(likeKey(slug), '1');
    } else {
      storage?.removeItem(likeKey(slug));
    }
  } catch (err) {
    // 隐私模式等场景忽略
  }
}

/** 提交前的前端校验；通过返回 null，否则返回给用户看的一句话。服务端仍会再校验一次。 */
export function commentError({nickname = '', body = ''} = {}) {
  const text = String(body).trim();
  if (!text) {
    return '留言内容不能为空。';
  }
  if ([...text].length > MAX_COMMENT_LENGTH) {
    return `留言最多 ${MAX_COMMENT_LENGTH} 字。`;
  }
  if ([...String(nickname).trim()].length > MAX_NICKNAME_LENGTH) {
    return `昵称最多 ${MAX_NICKNAME_LENGTH} 字。`;
  }
  return null;
}

/**
 * 调接口：永不抛异常，统一返回 {ok: true, data} 或 {ok: false, error: {code, message}}。
 * base 为空、断网、超时、非 JSON 响应都走 ok:false，由组件决定静默降级。
 */
export async function apiRequest(base, path, options = {}) {
  const {
    method = 'GET',
    query,
    body,
    fetchImpl = globalThis.fetch,
    timeoutMs = API_TIMEOUT_MS,
  } = options;
  const root = String(base || '').replace(/\/+$/, '');
  if (!root) {
    return {ok: false, error: {code: 'not_configured', message: '互动服务未配置。'}};
  }
  if (typeof fetchImpl !== 'function') {
    return {ok: false, error: {code: 'offline', message: '当前环境不支持联网。'}};
  }
  let url = `${root}${path}`;
  if (query) {
    const qs = new URLSearchParams();
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== null && value !== '') {
        qs.set(key, String(value));
      }
    }
    const queryString = qs.toString();
    if (queryString) {
      url += `?${queryString}`;
    }
  }
  const controller = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    const response = await fetchImpl(url, {
      method,
      mode: 'cors',
      credentials: 'omit',
      headers: body !== undefined ? {'content-type': 'application/json'} : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: controller?.signal,
    });
    let payload = null;
    try {
      payload = await response.json();
    } catch (err) {
      payload = null;
    }
    if (payload && payload.ok === true) {
      return {ok: true, data: payload.data};
    }
    const error = payload && payload.error
      ? payload.error
      : {code: 'http_error', message: `互动服务返回 ${response.status}`};
    return {ok: false, error};
  } catch (err) {
    return {ok: false, error: {code: 'offline', message: '互动服务暂时连不上。'}};
  } finally {
    if (timer) {
      clearTimeout(timer);
    }
  }
}
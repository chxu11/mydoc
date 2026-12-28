/**
 * 输入校验：slug / visitorId / 昵称 / 留言正文。
 * 纯函数，无 IO，接口层与测试共用。
 */

export const MAX_REQUEST_BYTES = 16 * 1024;
export const MAX_COMMENT_LENGTH = 500;
export const MAX_NICKNAME_LENGTH = 24;

/** 心得 slug：中文/字母/数字开头，后续可含 `_` `-`，最长 120 字符（与仓库里的中文 slug 兼容）。 */
const SLUG_RE = /^[\p{L}\p{N}][\p{L}\p{N}_-]{0,119}$/u;

/** 匿名访客 id：浏览器 randomUUID 生成（36 位含连字符），留出手写测试用的余量。 */
const VISITOR_RE = /^[A-Za-z0-9_-]{8,64}$/;

/** 路径里的 slug 先解码再校验；解码失败按非法处理。 */
export function parseSlug(raw) {
  if (typeof raw !== 'string' || !raw) {
    return null;
  }
  let slug = raw;
  try {
    slug = decodeURIComponent(raw);
  } catch (err) {
    return null;
  }
  return SLUG_RE.test(slug) ? slug : null;
}

export function isVisitorId(value) {
  return typeof value === 'string' && VISITOR_RE.test(value);
}

/** 去掉控制字符（保留换行与制表符），折叠首尾空白。 */
function stripControl(text, keepNewlines) {
  const re = keepNewlines
    ? /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g
    : /[\u0000-\u001F\u007F]/g;
  return text.replace(re, '');
}

/** 昵称可空；空串按未填处理。 */
export function cleanNickname(raw) {
  if (typeof raw !== 'string') {
    return null;
  }
  const text = stripControl(raw, false).trim();
  if (!text) {
    return null;
  }
  return [...text].slice(0, MAX_NICKNAME_LENGTH).join('');
}

/** 留言正文必填。长度按字符数（码点）算，不按字节。 */
export function cleanCommentBody(raw) {
  if (typeof raw !== 'string') {
    return {ok: false, code: 'invalid_body', message: '留言内容不能为空。'};
  }
  const text = stripControl(raw, true)
    .replace(/\r\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  if (!text) {
    return {ok: false, code: 'invalid_body', message: '留言内容不能为空。'};
  }
  if ([...text].length > MAX_COMMENT_LENGTH) {
    return {ok: false, code: 'body_too_long', message: `留言最多 ${MAX_COMMENT_LENGTH} 字。`};
  }
  return {ok: true, body: text};
}

/** 评论 id：只接受正整数（bigserial 经 JSON 传回时可能是字符串）。 */
export function parseCommentId(raw) {
  const text = String(raw ?? '');
  return /^[1-9][0-9]{0,17}$/.test(text) ? text : null;
}
/**
 * 学习进度工具：读写 localStorage，跨组件以事件广播。
 *
 * 两个存储位：
 *   mydoc:progress      —— 已读站点 id 集合（原有格式，保持不变）
 *   mydoc:progress:at   —— id → 最近一次读到的时间戳（新增，用于「今天读过」）
 * 时间戳记的是最近一次访问：重读会刷新它，于是「今天读了」＝今天碰过的教程。
 */

export const STORAGE_KEY = 'mydoc:progress';
export const STORAGE_KEY_AT = 'mydoc:progress:at';
export const PROGRESS_EVENT = 'mydoc:progress';

/**
 * 合法的进度 id 形如 `poetry/9`（线路/序号）。
 * 历史上 trackProgress 的正则写错了捕获组，存进 localStorage 的是 `9/undefined`，
 * 这类脏键永远点不亮任何站点，故读取时过滤掉。
 */
const ID_RE = /^[a-z0-9_-]+\/\d+$/;

function cleanIds(ids) {
  return [...ids].filter((id) => ID_RE.test(id));
}

export function readProgress() {
  if (typeof window === 'undefined') {
    return new Set();
  }
  try {
    return new Set(cleanIds(JSON.parse(window.localStorage.getItem(STORAGE_KEY) || '[]')));
  } catch (err) {
    return new Set();
  }
}

/** 读取「id → 最近一次读到时间戳」映射；损坏数据按空处理。 */
export function readProgressTimes() {
  if (typeof window === 'undefined') {
    return {};
  }
  try {
    const raw = JSON.parse(window.localStorage.getItem(STORAGE_KEY_AT) || '{}');
    return raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  } catch (err) {
    return {};
  }
}

/** 本地时区的 YYYY-MM-DD（时间戳 → 日期键） */
export function dateKey(ts) {
  const d = new Date(ts);
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

/** 取某个自然日（本地时区）读过的站点 id。 */
export function readOnDay(day, times = readProgressTimes()) {
  const key = dateKey(day instanceof Date ? day.getTime() : day);
  return Object.keys(times).filter((id) => dateKey(times[id]) === key);
}
export function markRead(id) {
  if (typeof window === 'undefined') {
    return;
  }
  const done = readProgress();
  done.add(id);
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify([...done]));
    const times = readProgressTimes();
    // 记最近一次访问时间：重读会刷新，于是「今天读了」＝今天碰过的教程
    times[id] = Date.now();
    // 顺手清掉历史脏键（老版本写坏的 `9/undefined` 之类），别让存储位无限膨胀
    for (const key of Object.keys(times)) {
      if (!ID_RE.test(key)) {
        delete times[key];
      }
    }
    window.localStorage.setItem(STORAGE_KEY_AT, JSON.stringify(times));
    window.dispatchEvent(new Event(PROGRESS_EVENT));
  } catch (err) {
    // 忽略隐私模式等 localStorage 不可用的情况
  }
}

/**
 * 本地草稿箱：心得草稿只存在当前设备浏览器里（IndexedDB），不上传、不需要后端。
 * 换设备或清缓存前请导出 JSON 备份。
 *
 * 只在浏览器端调用：所有函数都守卫了 indexedDB 是否存在，SSR 时不会被触发。
 */

const DB_NAME = 'mydoc-notes';
const STORE = 'drafts';
const DB_VERSION = 1;

function requestToPromise(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function openDb() {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !window.indexedDB) {
      reject(new Error('当前浏览器不支持本地草稿'));
      return;
    }
    const request = window.indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE, {keyPath: 'id'});
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

/** 生成一个本地草稿 id（无需全局唯一，只要本设备不撞） */
export function newDraftId() {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${Date.now().toString(36)}-${rand}`;
}

/** 按更新时间倒序列出全部草稿 */
export async function listDrafts() {
  const db = await openDb();
  try {
    const items = await requestToPromise(
      db.transaction(STORE, 'readonly').objectStore(STORE).getAll(),
    );
    return items.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  } finally {
    db.close();
  }
}

/** 新增或覆盖一条草稿 */
export async function saveDraft(draft) {
  const db = await openDb();
  try {
    await requestToPromise(db.transaction(STORE, 'readwrite').objectStore(STORE).put(draft));
    return draft;
  } finally {
    db.close();
  }
}

/** 删除一条草稿 */
export async function deleteDraft(id) {
  const db = await openDb();
  try {
    await requestToPromise(db.transaction(STORE, 'readwrite').objectStore(STORE).delete(id));
  } finally {
    db.close();
  }
}

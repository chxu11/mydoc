import React from 'react';
import useBaseUrl from '@docusaurus/useBaseUrl';
import {tracks} from '@site/src/data/tracks';
import {readProgress, readProgressTimes, readOnDay, dateKey} from '@site/src/utils/progress';
import {slugify, buildNoteMarkdown} from '@site/src/utils/note';
import {listDrafts, saveDraft, deleteDraft, newDraftId} from '@site/src/utils/drafts';

import styles from './styles.module.css';

/** 今天读过的站点：id → 标题/链接 */
function todayStations() {
  const times = readProgressTimes();
  const done = readProgress();
  const todayIds = new Set(readOnDay(new Date(), times));
  const out = [];
  for (const track of tracks) {
    for (const s of track.stations) {
      const id = `${track.id}/${s.pos}`;
      if (!done.has(id) || !todayIds.has(id)) {
        continue;
      }
      out.push({id, title: s.title, short: s.short, track: track.name, to: s.to});
    }
  }
  return out;
}

function buildMarkdown({title, body, slug, date}) {
  return buildNoteMarkdown({title, body, slug, date, read: todayStations()});
}

export default function NoteComposer() {
  const [open, setOpen] = React.useState(false);
  const [title, setTitle] = React.useState('');
  const [body, setBody] = React.useState('');
  const [copied, setCopied] = React.useState('');
  const [publishing, setPublishing] = React.useState(false);
  const [publishState, setPublishState] = React.useState('idle');
  const [publishMessage, setPublishMessage] = React.useState('');
  const [publishUrl, setPublishUrl] = React.useState('');
  const apiBase = useBaseUrl('/functions/v1/app');

  // 本地草稿箱：不上传服务器，只写当前设备的 IndexedDB
  const [drafts, setDrafts] = React.useState([]);
  const [draftDate, setDraftDate] = React.useState(() => dateKey(Date.now()));
  const [draftStatus, setDraftStatus] = React.useState('');
  const [backupWarn, setBackupWarn] = React.useState('');
  const draftIdRef = React.useRef('');
  const createdAtRef = React.useRef(0);

  // 面板内容依赖浏览器存储，只在客户端挂载后渲染（SSR 阶段没有这些数据）。
  // 入口全站常驻，随时都能记一笔。
  const [mounted, setMounted] = React.useState(false);
  React.useEffect(() => {
    setMounted(true);
    if (new URLSearchParams(window.location.search).has('compose')) {
      setOpen(true);
    }
  }, []);

  // 打开面板时读取草稿列表，并按最近一次备份时间给出提醒
  React.useEffect(() => {
    if (!open) {
      return undefined;
    }
    let cancelled = false;
    listDrafts()
      .then((items) => {
        if (!cancelled) {
          setDrafts(items);
        }
      })
      .catch(() => {});
    const last = window.localStorage.getItem('mydoc:drafts:lastExport');
    if (!last) {
      setBackupWarn('草稿只存在这台设备，建议偶尔导出一份 JSON 备份。');
    } else {
      const days = Math.floor((Date.now() - new Date(last).getTime()) / 86400000);
      setBackupWarn(days >= 7 ? `上次备份是 ${days} 天前，建议再导出一份。` : '');
    }
    return () => {
      cancelled = true;
    };
  }, [open]);

  // 停手 800ms 自动存草稿；空内容不产生草稿
  React.useEffect(() => {
    if (!mounted || (!title.trim() && !body.trim())) {
      return undefined;
    }
    const timer = setTimeout(async () => {
      const now = Date.now();
      if (!draftIdRef.current) {
        draftIdRef.current = newDraftId();
      }
      if (!createdAtRef.current) {
        createdAtRef.current = now;
      }
      try {
        await saveDraft({
          id: draftIdRef.current,
          title,
          body,
          date: draftDate,
          createdAt: createdAtRef.current,
          updatedAt: now,
        });
        setDraftStatus(`已自动保存 ${new Date(now).toTimeString().slice(0, 5)}`);
        setDrafts(await listDrafts());
      } catch {
        setDraftStatus('本地保存失败：浏览器可能禁用了站点存储');
      }
    }, 800);
    return () => clearTimeout(timer);
  }, [title, body, draftDate, mounted]);

  React.useEffect(() => {
    if (!open) {
      return undefined;
    }

    let cancelled = false;
    setPublishState('loading');
    setPublishMessage('正在检查发布权限…');
    setPublishUrl('');

    fetch(`${apiBase}/api/notes/status`, {
      credentials: 'same-origin',
      headers: {accept: 'application/json'},
    })
      .then(async (response) => {
        if (cancelled) return;
        if (response.status === 401) {
          setPublishState('login');
          setPublishMessage('登录 Qoder 后即可发布心得。');
          return;
        }
        if (response.status === 403) {
          setPublishState('forbidden');
          setPublishMessage('当前账号没有发布心得的权限。');
          return;
        }
        if (!response.ok) {
          setPublishState('unavailable');
          setPublishMessage('当前部署未启用在线发布，可下载或复制 Markdown。');
          return;
        }
        const data = await response.json();
        if (!data?.ok) {
          setPublishState('unavailable');
          setPublishMessage('发布服务返回异常，可下载或复制 Markdown。');
          return;
        }
        if (!data.configured) {
          setPublishState('unavailable');
          setPublishMessage('在线发布尚未配置，可下载或复制 Markdown。');
          return;
        }
        if (!data.authorized) {
          setPublishState('forbidden');
          setPublishMessage('当前 Qoder 账号不是心得作者。');
          return;
        }
        setPublishState('ready');
        setPublishMessage('发布后会提交到 GitHub，并由 CI 自动更新网站。');
      })
      .catch(() => {
        if (cancelled) return;
        setPublishState('unavailable');
        setPublishMessage('无法连接发布服务，可下载或复制 Markdown。');
      });

    return () => {
      cancelled = true;
    };
  }, [open, apiBase]);

  if (!mounted) {
    return null;
  }

  const date = draftDate;
  const slug = `${date}-${slugify(title)}`;
  const markdown = buildMarkdown({title, body, slug, date});
  const read = todayStations();

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(markdown);
      setCopied('已复制到剪贴板');
    } catch (err) {
      setCopied('复制失败，请手动选中文本框内容');
    }
    setTimeout(() => setCopied(''), 2500);
  };

  const download = () => {
    const blob = new Blob([markdown], {type: 'text/markdown;charset=utf-8'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${slug}.md`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const startNew = () => {
    draftIdRef.current = '';
    createdAtRef.current = 0;
    setTitle('');
    setBody('');
    setDraftDate(dateKey(Date.now()));
    setDraftStatus('');
  };

  const loadDraft = (draft) => {
    draftIdRef.current = draft.id;
    createdAtRef.current = draft.createdAt || draft.updatedAt || Date.now();
    setTitle(draft.title || '');
    setBody(draft.body || '');
    setDraftDate(draft.date || dateKey(Date.now()));
    setDraftStatus(`已打开 ${draft.date || ''} 的草稿`);
  };

  const removeDraft = async (draft) => {
    if (!window.confirm('删除这条本地草稿？此操作无法撤销。')) {
      return;
    }
    try {
      await deleteDraft(draft.id);
      if (draftIdRef.current === draft.id) {
        startNew();
      }
      setDrafts(await listDrafts());
      setDraftStatus('已删除一条草稿');
    } catch {
      setDraftStatus('删除失败，请稍后重试');
    }
  };

  const exportDrafts = async () => {
    try {
      const items = await listDrafts();
      const payload = {version: 1, exportedAt: new Date().toISOString(), drafts: items};
      const blob = new Blob([JSON.stringify(payload, null, 2)], {type: 'application/json'});
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `mydoc-草稿备份-${dateKey(Date.now())}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      window.localStorage.setItem('mydoc:drafts:lastExport', new Date().toISOString());
      setBackupWarn('');
      setDraftStatus(`已导出 ${items.length} 条草稿`);
    } catch {
      setDraftStatus('导出失败，请稍后重试');
    }
  };

  const importDrafts = async (event) => {
    const file = event.target.files && event.target.files[0];
    event.target.value = '';
    if (!file) {
      return;
    }
    try {
      const parsed = JSON.parse(await file.text());
      const items = Array.isArray(parsed) ? parsed : parsed && parsed.drafts;
      if (!Array.isArray(items)) {
        setDraftStatus('备份文件格式不正确');
        return;
      }
      let added = 0;
      for (const item of items) {
        const nextTitle = item && typeof item.title === 'string' ? item.title : '';
        const nextBody = item && typeof item.body === 'string' ? item.body : '';
        if (!nextTitle.trim() && !nextBody.trim()) {
          continue;
        }
        const now = Date.now();
        // 导入一律生成新 id，避免覆盖本机更新的同一篇草稿
        await saveDraft({
          id: newDraftId(),
          title: nextTitle,
          body: nextBody,
          date: item && typeof item.date === 'string' ? item.date : dateKey(now),
          createdAt: now,
          updatedAt: now,
        });
        added += 1;
      }
      setDrafts(await listDrafts());
      setDraftStatus(added > 0 ? `已导入 ${added} 条草稿` : '备份里没有可导入的草稿');
    } catch {
      setDraftStatus('导入失败：文件不是有效的 JSON 备份');
    }
  };

  const publish = async () => {
    const publishTitle = title.trim();
    const publishBody = body.trim();
    if (!publishTitle || !publishBody) {
      setPublishMessage('请先填写标题和正文。');
      return;
    }

    setPublishing(true);
    setPublishMessage('正在提交到 GitHub…');
    setPublishUrl('');
    try {
      const response = await fetch(`${apiBase}/api/notes/publish`, {
        method: 'POST',
        credentials: 'same-origin',
        headers: {'content-type': 'application/json'},
        body: JSON.stringify({
          title: publishTitle,
          body: publishBody,
          slug,
          date,
          markdown: buildMarkdown({title: publishTitle, body: publishBody, slug, date}),
        }),
      });
      const data = await response.json().catch(() => null);
      if (response.status === 401) {
        setPublishState('login');
        setPublishMessage('请先登录 Qoder 后再发布。');
        return;
      }
      if (response.status === 403) {
        setPublishState('forbidden');
        setPublishMessage('当前账号没有发布心得的权限。');
        return;
      }
      if (!response.ok || !data?.ok) {
        setPublishMessage(data?.error?.message || '发布失败，请稍后重试。');
        return;
      }
      setPublishMessage(
        data.unchanged
          ? '内容没有变化，已经是最新。'
          : '已提交到 GitHub，CI 发布后网站会自动更新。',
      );
      setPublishUrl(data.commit_url || data.html_url || '');
    } catch (err) {
      setPublishMessage('网络请求失败，请稍后重试；也可以先下载 Markdown。');
    } finally {
      setPublishing(false);
    }
  };

  return (
    <>
      <button
        type="button"
        className={styles.fab}
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        title="写一篇今日心得">
        {open ? '收起' : '✍️ 写心得'}
      </button>

      {open && (
        <div className={styles.panel} role="dialog" aria-label="写今日心得">
          <div className={styles.head}>
            <strong>今日心得</strong>
            <span className={styles.date}>{date}</span>
          </div>

          <div className={styles.drafts}>
            <div className={styles.draftsHead}>
              <span>本地草稿{drafts.length > 0 ? ` · ${drafts.length} 条` : ''}</span>
              <span className={styles.draftBtns}>
                <button type="button" onClick={startNew}>
                  新的一条
                </button>
                <button type="button" onClick={exportDrafts} disabled={drafts.length === 0}>
                  导出备份
                </button>
                <label className={styles.importLabel}>
                  导入备份
                  <input type="file" accept="application/json,.json" onChange={importDrafts} />
                </label>
              </span>
            </div>

            {drafts.length > 0 && (
              <ul className={styles.draftList}>
                {drafts.slice(0, 8).map((draft) => (
                  <li key={draft.id}>
                    <button
                      type="button"
                      className={styles.draftItem}
                      onClick={() => loadDraft(draft)}
                      title="打开这条草稿">
                      <span className={styles.draftTitle}>
                        {draft.title && draft.title.trim() ? draft.title : '未命名草稿'}
                      </span>
                      <span className={styles.draftMeta}>{draft.date}</span>
                    </button>
                    <button
                      type="button"
                      className={styles.draftDelete}
                      onClick={() => removeDraft(draft)}
                      aria-label="删除这条草稿"
                      title="删除这条草稿">
                      ×
                    </button>
                  </li>
                ))}
              </ul>
            )}

            <p className={styles.draftStatus} role="status" aria-live="polite">
              {draftStatus || '输入内容会自动存成本地草稿，清缓存或换设备前请导出备份。'}
            </p>
            {backupWarn && <p className={styles.backupWarn}>{backupWarn}</p>}
          </div>

          <label className={styles.field}>
            标题
            <input
              type="text"
              value={title}
              placeholder="今天想通了什么？"
              onChange={(e) => setTitle(e.target.value)}
            />
          </label>

          <label className={styles.field}>
            正文
            <textarea
              value={body}
              rows={8}
              placeholder="读了点什么？想通了什么？还想追什么？"
              onChange={(e) => setBody(e.target.value)}
            />
          </label>

          <div className={styles.readHint}>
            今天读了 <strong>{read.length}</strong> 篇
            {read.length > 0 && (
              <span className={styles.readList}>
                （{read.map((r) => r.short).join('、')}）会自动附在文末
              </span>
            )}
          </div>

          <pre className={styles.preview}>{markdown}</pre>

          <div className={styles.actions}>
            <button
              type="button"
              className={styles.primary}
              onClick={publish}
              disabled={publishing || publishState !== 'ready' || !title.trim() || !body.trim()}>
              {publishing ? '发布中…' : '发布到 GitHub'}
            </button>
            <button type="button" className={styles.secondary} onClick={download}>
              下载 .md
            </button>
            <button type="button" onClick={copy}>
              复制全文
            </button>
            {copied && <span className={styles.copied}>{copied}</span>}
          </div>

          <p className={`${styles.publishStatus} ${styles[publishState]}`} role="status" aria-live="polite">
            {publishMessage}
            {publishUrl && (
              <>
                {' '}
                <a href={publishUrl} target="_blank" rel="noreferrer">
                  查看提交
                </a>
              </>
            )}
          </p>

          <p className={styles.tip}>
            草稿只存在这台设备的浏览器里，随时记、自动保存；导出 JSON 可备份或换设备继续写。
            发布成功后，文件会提交到 <code>blog/posts/</code>，CI 自动构建并更新
            <code>/notes</code>。相同日期和标题会更新同一篇心得。
          </p>
        </div>
      )}
    </>
  );
}

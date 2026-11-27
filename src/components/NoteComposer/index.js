import React from 'react';
import useBaseUrl from '@docusaurus/useBaseUrl';
import {tracks} from '@site/src/data/tracks';
import {readProgress, readProgressTimes, readOnDay, dateKey} from '@site/src/utils/progress';
import {slugify, buildNoteMarkdown} from '@site/src/utils/note';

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

  // 面板内容依赖 localStorage，只在客户端挂载后渲染（SSR 阶段没有这些数据）。
  const [mounted, setMounted] = React.useState(false);
  React.useEffect(() => {
    const isDev = process.env.NODE_ENV === 'development';
    const hasParam = new URLSearchParams(window.location.search).has('compose');
    const remembered = window.localStorage.getItem('mydoc:composer') === 'on';
    const pathname = window.location.pathname.replace(/\/+$/, '');
    const isNotesPage = /\/notes$/.test(pathname);
    if (isDev || hasParam || remembered || isNotesPage) {
      if (hasParam && !isDev) {
        window.localStorage.setItem('mydoc:composer', 'on');
      }
      setMounted(true);
    }
  }, []);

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

  const date = dateKey(Date.now());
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
            发布成功后，文件会提交到 <code>blog/posts/</code>，CI 自动构建并更新
            <code>/notes</code>。相同日期和标题会更新同一篇心得。
          </p>
        </div>
      )}
    </>
  );
}

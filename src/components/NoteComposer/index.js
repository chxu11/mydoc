import React from 'react';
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

  // 面板内容依赖 localStorage，只在客户端挂载后渲染（SSR 阶段没有这些数据）。
  // 这是作者自己的写作台，不给普通访客看：开发环境直接可用，
  // 线上需带 ?compose=1 参数才出现（书签这个链接即可）。
  const [mounted, setMounted] = React.useState(false);
  React.useEffect(() => {
    const isDev = process.env.NODE_ENV === 'development';
    const hasParam = new URLSearchParams(window.location.search).has('compose');
    // 首次用 ?compose=1 打开后记住，之后不必再带参数
    const remembered = window.localStorage.getItem('mydoc:composer') === 'on';
    if (isDev || hasParam || remembered) {
      if (hasParam && !isDev) {
        window.localStorage.setItem('mydoc:composer', 'on');
      }
      setMounted(true);
    }
  }, []);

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
            <button type="button" className={styles.primary} onClick={download}>
              下载 .md
            </button>
            <button type="button" onClick={copy}>
              复制全文
            </button>
            {copied && <span className={styles.copied}>{copied}</span>}
          </div>

          <p className={styles.tip}>
            把下载的文件放进 <code>blog/posts/</code>，提交推送后 CI 自动发布到
            <code>/notes</code>。文件名已含日期，日期倒序自动生效。
          </p>
        </div>
      )}
    </>
  );
}

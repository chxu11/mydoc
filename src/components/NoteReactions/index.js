import React, {useCallback, useEffect, useRef, useState} from 'react';
import useDocusaurusContext from '@docusaurus/useDocusaurusContext';
import {
  MAX_COMMENT_LENGTH,
  MAX_NICKNAME_LENGTH,
  apiRequest,
  commentError,
  getOrCreateVisitorId,
  normalizeSlug,
  readLocalLiked,
  writeLocalLiked,
} from '@site/src/utils/reactions';

import styles from './styles.module.css';

const INITIAL = {status: 'idle', likes: 0, liked: false, views: null, comments: [], offline: false};

function formatDate(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) {
    return '';
  }
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${month}-${day}`;
}

/**
 * 心得详情页底部的互动条：点赞 / 留言 / 阅读数。
 * - 站点配置 customFields.myDocApiBase 为空时不渲染（功能开关）；
 * - 接口连不上时静默降级：按钮仍可按本机记录切换，页面其余部分不受影响。
 */
export default function NoteReactions({slug: rawSlug}) {
  const slug = normalizeSlug(rawSlug);
  const {siteConfig} = useDocusaurusContext();
  const base = String(siteConfig.customFields?.myDocApiBase || '').trim();

  const [state, setState] = useState(INITIAL);
  const [nickname, setNickname] = useState('');
  const [body, setBody] = useState('');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [liking, setLiking] = useState(false);
  const aliveRef = useRef(true);

  useEffect(() => {
    aliveRef.current = true;
    if (!slug || !base) {
      return () => {
        aliveRef.current = false;
      };
    }
    const visitorId = getOrCreateVisitorId();
    const postPath = `/api/posts/${encodeURIComponent(slug)}`;
    setState({...INITIAL, status: 'loading', liked: readLocalLiked(slug)});
    (async () => {
      const res = await apiRequest(base, `${postPath}/interactions`, {query: {visitorId}});
      if (!aliveRef.current) {
        return;
      }
      if (res.ok) {
        const data = res.data;
        setState({
          status: 'ready',
          likes: data.likes,
          liked: Boolean(data.liked),
          views: data.views,
          comments: Array.isArray(data.comments) ? data.comments : [],
          offline: false,
        });
        writeLocalLiked(slug, Boolean(data.liked));
        const viewed = await apiRequest(base, `${postPath}/views`, {method: 'POST', body: {visitorId}});
        if (viewed.ok && aliveRef.current) {
          setState((prev) => ({...prev, views: viewed.data.views}));
        }
      } else {
        setState({
          status: 'ready',
          likes: 0,
          liked: readLocalLiked(slug),
          views: null,
          comments: [],
          offline: true,
        });
      }
    })();
    return () => {
      aliveRef.current = false;
    };
  }, [slug, base]);

  const toggleLike = useCallback(async () => {
    if (!slug || !base || liking || state.status !== 'ready') {
      return;
    }
    const next = !state.liked;
    const visitorId = getOrCreateVisitorId();
    const path = `/api/posts/${encodeURIComponent(slug)}/likes`;
    setLiking(true);
    setError('');
    // 乐观更新：先动按钮，再按接口结果修正；离线时保留本机记录
    setState((prev) => ({
      ...prev,
      liked: next,
      likes: prev.offline ? prev.likes : Math.max(0, prev.likes + (next ? 1 : -1)),
    }));
    const res = next
      ? await apiRequest(base, path, {method: 'POST', body: {visitorId}})
      : await apiRequest(base, path, {method: 'DELETE', query: {visitorId}});
    if (!aliveRef.current) {
      return;
    }
    setLiking(false);
    writeLocalLiked(slug, next);
    if (res.ok) {
      setState((prev) => ({...prev, likes: res.data.likes, liked: Boolean(res.data.liked), offline: false}));
    } else {
      setState((prev) => ({...prev, offline: true}));
    }
  }, [slug, base, liking, state.status, state.liked]);

  const submitComment = useCallback(
    async (event) => {
      event.preventDefault();
      const problem = commentError({nickname, body});
      if (problem) {
        setError(problem);
        return;
      }
      setSubmitting(true);
      setError('');
      setNotice('');
      const res = await apiRequest(base, `/api/posts/${encodeURIComponent(slug)}/comments`, {
        method: 'POST',
        body: {visitorId: getOrCreateVisitorId(), nickname: nickname.trim(), body: body.trim()},
      });
      if (!aliveRef.current) {
        return;
      }
      setSubmitting(false);
      if (res.ok) {
        setBody('');
        setNotice('留言已提交，整理后展示。');
      } else if (res.error.code === 'offline' || res.error.code === 'not_configured') {
        setState((prev) => ({...prev, offline: true}));
        setError('互动服务暂时连不上，留言没有发出去，请稍后再试。');
      } else {
        setError(res.error.message || '提交失败，请稍后再试。');
      }
    },
    [slug, base, nickname, body],
  );

  if (!slug || !base) {
    return null;
  }

  const loading = state.status !== 'ready';
  return (
    <section className={styles.wrap} aria-label="心得互动">
      <div className={styles.bar}>
        <button
          type="button"
          className={`${styles.likeBtn} ${state.liked ? styles.liked : ''}`}
          aria-pressed={state.liked}
          onClick={toggleLike}
          disabled={loading || liking}>
          <span aria-hidden="true">👍</span>
          <span>{state.liked ? '已赞' : '赞'}</span>
          {!loading && state.likes > 0 ? <span className={styles.count}>{state.likes}</span> : null}
        </button>
        <span className={styles.meta}>
          {loading
            ? '互动加载中…'
            : state.offline
              ? '互动服务未连接，已按本机记录'
              : state.views !== null
                ? `读过 ${state.views} 次`
                : ''}
        </span>
      </div>

      <div className={styles.comments}>
        <h3 className={styles.title}>
          读者留言
          {state.comments.length > 0 ? <span className={styles.count}> · {state.comments.length}</span> : null}
        </h3>
        {state.comments.length === 0 ? (
          <p className={styles.empty}>{loading ? '加载中…' : '还没有留言，来写第一条。'}</p>
        ) : (
          <ul className={styles.list}>
            {state.comments.map((comment) => (
              <li key={comment.id} className={styles.item}>
                <div className={styles.itemHead}>
                  <strong>{comment.nickname || '匿名读者'}</strong>
                  <time dateTime={comment.createdAt}>{formatDate(comment.createdAt)}</time>
                </div>
                <p className={styles.itemBody}>{comment.body}</p>
              </li>
            ))}
          </ul>
        )}

        <form className={styles.form} onSubmit={submitComment}>
          <input
            className={styles.nickname}
            type="text"
            value={nickname}
            maxLength={MAX_NICKNAME_LENGTH}
            placeholder="昵称（可不填）"
            aria-label="昵称"
            onChange={(event) => setNickname(event.target.value)}
          />
          <textarea
            className={styles.textarea}
            value={body}
            maxLength={MAX_COMMENT_LENGTH}
            rows={3}
            placeholder="说点什么…"
            aria-label="留言内容"
            onChange={(event) => setBody(event.target.value)}
          />
          <div className={styles.formFoot}>
            <span className={styles.hint}>留言经整理后公开展示</span>
            <button className={styles.submit} type="submit" disabled={submitting || loading || state.offline}>
              {submitting ? '提交中…' : '发表留言'}
            </button>
          </div>
          {error ? <p className={styles.error} role="alert">{error}</p> : null}
          {notice ? <p className={styles.notice} role="status">{notice}</p> : null}
        </form>
      </div>
    </section>
  );
}
/**
 * 心得写作台的纯逻辑（无 React、无 DOM）：把「标题/正文/当天读过的教程」
 * 拼成一份可直接提交到 blog/posts/ 的 markdown。
 *
 * 独立成模块，便于单独验证：这里不碰 window/localStorage，
 * 读取进度由调用方（NoteComposer）传入。
 */

/** 从标题生成 URL 友好的 slug：保留 Unicode 字母数字，其余折叠为短横线。 */
export function slugify(title) {
  const slug = title
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '');
  return slug || 'note';
}

/**
 * 把当天读过的站点整理成 markdown 列表行。
 * @param {Array<{title: string, to: string, track: string}>} read
 */
export function formatReadList(read) {
  if (!read.length) {
    return '- （今天没有记录到阅读痕迹）';
  }
  return read.map((r) => `- [${r.title}](${r.to})　（${r.track}）`).join('\n');
}

/**
 * 生成一篇心得的完整 markdown。
 * @param {object} opts
 * @param {string} opts.title 标题
 * @param {string} opts.body 正文
 * @param {string} opts.slug 与文件名一致的 slug
 * @param {string} opts.date YYYY-MM-DD
 * @param {Array<{title: string, to: string, track: string}>} opts.read 当天读过的站点
 */
export function buildNoteMarkdown({title, body, slug, date, read = []}) {
  return `---
slug: ${slug}
title: ${title || '未命名心得'}
authors: [scholar]
tags: [心得]
date: ${date}
---

<!-- truncate -->

${body || '（在这里写今天想通了什么）'}

## 今天读了

${formatReadList(read)}
`;
}

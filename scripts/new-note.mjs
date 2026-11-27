#!/usr/bin/env node
// @ts-check
/**
 * 每日心得脚手架：在 blog/posts/ 下新建/追加当天的文章。
 *
 * 用法：
 *   npm run note:new                          # 新建今天的文章（若已存在则追加一节）
 *   npm run note:new -- --title "标题"
 *   npm run note:new -- --title "标题" --tags 心得,数学 --append
 *   npm run note:new -- --slug my-slug --date 2026-11-27
 *
 * 文件名含日期 → Docusaurus 按日期倒序展示，天然是「每日记录」的时间线。
 * frontmatter 的 slug 与文件名保持一致，避免重复路由。
 */
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const POSTS = path.join(ROOT, 'blog', 'posts');

/** 本地时区的 YYYY-MM-DD */
function today() {
  const d = new Date();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

/** 解析 --key value / --flag 形式的参数 */
function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) continue;
    const key = a.slice(2);
    const next = argv[i + 1];
    if (next === undefined || next.startsWith('--')) {
      out[key] = true;
    } else {
      out[key] = next;
      i++;
    }
  }
  if (typeof out.tags === 'string') {
    out.tags = out.tags.split(',').map((t) => t.trim()).filter(Boolean);
  }
  return out;
}

const args = parseArgs(process.argv.slice(2));
const date = typeof args.date === 'string' ? args.date : today();
const tags = Array.isArray(args.tags) && args.tags.length ? args.tags : ['心得'];
const title = typeof args.title === 'string' ? args.title : '';

/** slug：日期 + 标题的 ASCII 化结果；中文标题退化为 note，靠标题区分 */
function slugify(text) {
  const ascii = text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return ascii || 'note';
}

const slug = typeof args.slug === 'string' ? args.slug : `${date}-${slugify(title)}`;
const file = path.join(POSTS, `${slug}.md`);

if (!fs.existsSync(POSTS)) {
  fs.mkdirSync(POSTS, {recursive: true});
}

if (fs.existsSync(file) && !args.append) {
  console.error(`已存在 ${path.relative(ROOT, file)}，加 --append 可在其中追加一节。`);
  process.exit(1);
}

if (fs.existsSync(file)) {
  const prev = fs.readFileSync(file, 'utf8');
  const stamp = new Date().toTimeString().slice(0, 5);
  const section = `\n## ${stamp}\n\n（在这里写这一段想通了什么）\n`;
  fs.writeFileSync(file, prev.replace(/\s*$/, '\n') + section, 'utf8');
  console.log(`已追加到 ${path.relative(ROOT, file)}`);
} else {
  const frontmatter = `---
slug: ${slug}
title: ${title || '未命名心得'}
authors: [scholar]
tags: [${tags.join(', ')}]
date: ${date}
---

<!-- truncate -->
`;
  const body = `${frontmatter}\n## 开头\n\n（今天读了点什么？想通了什么？还想追什么？）\n\n## 今天读了\n\n- （在浏览器里打开带 ?compose=1 的站点，点「写心得」可自动补上今天读过的教程）\n`;
  fs.writeFileSync(file, body, 'utf8');
  console.log(`已新建 ${path.relative(ROOT, file)}`);
}

console.log('下一步：编辑内容 → git add -A && git commit -m "note: ..." && git push → CI 自动发布到 /notes');

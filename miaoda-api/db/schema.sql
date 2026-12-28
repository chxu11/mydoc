-- 胖头鱼学习网站 · 心得互动（P0：点赞 / 评论 / 阅读数）
-- 目标库：PostgreSQL（妙搭自带数据库即 Serverless PostgreSQL）。
-- 幂等：全部使用 create ... if not exists，可重复执行。

-- 点赞：同一访客对同一篇心得只算一次（主键去重）
create table if not exists note_reactions (
  post_slug  text not null,                       -- 心得 slug，如 2026-12-24-rust-gui框架
  visitor_id text not null,                       -- 浏览器生成的匿名访客 id
  kind       text not null default 'like',
  created_at timestamptz not null default now(),
  primary key (post_slug, visitor_id, kind)
);

create index if not exists note_reactions_slug_idx
  on note_reactions (post_slug, kind);

-- 评论：默认先隐藏（hidden = true），管理员口令放行后才对外展示
create table if not exists note_comments (
  id         bigserial primary key,
  post_slug  text not null,
  visitor_id text not null,
  nickname   text,
  body       text not null check (char_length(body) between 1 and 500),
  hidden     boolean not null default true,
  created_at timestamptz not null default now()
);

create index if not exists note_comments_slug_idx
  on note_comments (post_slug, hidden, created_at);

-- 阅读数：同一访客对同一篇只记一次
create table if not exists note_views (
  post_slug text not null,
  visitor_id text not null,
  viewed_at timestamptz not null default now(),
  primary key (post_slug, visitor_id)
);
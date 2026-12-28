/**
 * 存储层：三套实现共用同一组异步方法，接口层不关心数据放哪。
 *   - memory：测试用
 *   - file  ：本地开发用（JSON 文件，写入串行化 + 原子替换）
 *   - pg    ：PostgreSQL（表结构见 db/schema.sql；DATABASE_URL 存在时启用）
 *
 * 方法：summary / like / unlike / addView / addComment / listComments / setCommentHidden / deleteComment / close
 */
import {mkdir, readFile, rename, writeFile} from 'node:fs/promises';
import path from 'node:path';

function emptyState() {
  return {nextCommentId: 1, reactions: [], comments: [], views: []};
}

function normalizeState(parsed) {
  const base = emptyState();
  if (!parsed || typeof parsed !== 'object') {
    return base;
  }
  const reactions = Array.isArray(parsed.reactions) ? parsed.reactions : [];
  const comments = Array.isArray(parsed.comments) ? parsed.comments : [];
  const views = Array.isArray(parsed.views) ? parsed.views : [];
  const maxId = comments.reduce((max, c) => Math.max(max, Number(c.id) || 0), 0);
  const next = Number.isInteger(parsed.nextCommentId) ? parsed.nextCommentId : 1;
  return {nextCommentId: Math.max(next, maxId + 1), reactions, comments, views};
}

function publicComment(row) {
  return {id: String(row.id), nickname: row.nickname ?? null, body: row.body, createdAt: row.createdAt};
}

function adminComment(row) {
  return {
    ...publicComment(row),
    slug: row.slug,
    hidden: Boolean(row.hidden),
  };
}

function byTime(a, b) {
  return String(a.createdAt).localeCompare(String(b.createdAt)) || Number(a.id) - Number(b.id);
}

/**
 * 内存存储。onChange 在每次写入后同步调用（文件存储用它落盘，测试用不上）。
 */
export function createMemoryStore(initial = emptyState(), onChange = () => {}) {
  const data = normalizeState(initial);
  const countLikes = (slug) =>
    data.reactions.filter((r) => r.slug === slug && r.kind === 'like').length;
  const countViews = (slug) => data.views.filter((v) => v.slug === slug).length;

  return {
    kind: 'memory',

    async summary(slug, visitorId) {
      return {
        likes: countLikes(slug),
        liked: Boolean(visitorId) &&
          data.reactions.some((r) => r.slug === slug && r.visitorId === visitorId && r.kind === 'like'),
        views: countViews(slug),
        comments: data.comments
          .filter((c) => c.slug === slug && !c.hidden)
          .sort(byTime)
          .map(publicComment),
      };
    },

    async like(slug, visitorId) {
      const exists = data.reactions.some(
        (r) => r.slug === slug && r.visitorId === visitorId && r.kind === 'like',
      );
      if (!exists) {
        data.reactions.push({slug, visitorId, kind: 'like', createdAt: new Date().toISOString()});
        onChange();
      }
      return {likes: countLikes(slug), liked: true};
    },

    async unlike(slug, visitorId) {
      const before = data.reactions.length;
      data.reactions = data.reactions.filter(
        (r) => !(r.slug === slug && r.visitorId === visitorId && r.kind === 'like'),
      );
      if (data.reactions.length !== before) {
        onChange();
      }
      return {likes: countLikes(slug), liked: false};
    },

    async addView(slug, visitorId) {
      const exists = data.views.some((v) => v.slug === slug && v.visitorId === visitorId);
      if (!exists) {
        data.views.push({slug, visitorId, viewedAt: new Date().toISOString()});
        onChange();
      }
      return {views: countViews(slug)};
    },

    async addComment(slug, visitorId, nickname, body) {
      const row = {
        id: String(data.nextCommentId++),
        slug,
        visitorId,
        nickname: nickname || null,
        body,
        hidden: true,
        createdAt: new Date().toISOString(),
      };
      data.comments.push(row);
      onChange();
      return publicComment(row);
    },

    async listComments({slug = '', includeHidden = false} = {}) {
      return data.comments
        .filter((c) => (!slug || c.slug === slug) && (includeHidden || !c.hidden))
        .sort(byTime)
        .map(adminComment);
    },

    async setCommentHidden(id, hidden) {
      const row = data.comments.find((c) => String(c.id) === String(id));
      if (!row) {
        return null;
      }
      row.hidden = Boolean(hidden);
      onChange();
      return adminComment(row);
    },

    async deleteComment(id) {
      const before = data.comments.length;
      data.comments = data.comments.filter((c) => String(c.id) !== String(id));
      const removed = data.comments.length !== before;
      if (removed) {
        onChange();
      }
      return removed;
    },

    async close() {},

    /** 测试/文件存储用：导出当前状态快照 */
    dump() {
      return JSON.stringify(data);
    },
  };
}

/** 文件存储：JSON 文件落盘，写入排队串行，避免并发写坏文件。 */
export async function createFileStore(file) {
  await mkdir(path.dirname(file), {recursive: true});
  let initial = emptyState();
  try {
    initial = normalizeState(JSON.parse(await readFile(file, 'utf8')));
  } catch (err) {
    if (err?.code !== 'ENOENT') {
      // 文件损坏：挪到旁边留作排查，按空库继续，不让整个接口起不来
      await rename(file, `${file}.broken-${Date.now()}`).catch(() => {});
    }
  }
  let chain = Promise.resolve();
  let mem;
  const flush = () => {
    const snapshot = mem.dump();
    chain = chain
      .then(async () => {
        const tmp = `${file}.${process.pid}.tmp`;
        await writeFile(tmp, snapshot, 'utf8');
        await rename(tmp, file);
      })
      .catch(() => {});
    return chain;
  };
  mem = createMemoryStore(initial, flush);
  const {dump, ...rest} = mem;
  return {...rest, kind: 'file', file};
}

/** PostgreSQL 存储（pg 为可选依赖，只有在配置了 DATABASE_URL 时才会加载）。 */
export async function createPgStore(connectionString) {
  let pg;
  try {
    pg = await import('pg');
  } catch (err) {
    throw new Error('未安装 pg 依赖：请在 miaoda-api 目录执行 npm install（会装 optionalDependencies 里的 pg）');
  }
  const Pool = pg.Pool ?? pg.default?.Pool;
  const pool = new Pool({connectionString, max: 5});
  const iso = (value) => (value instanceof Date ? value.toISOString() : String(value));

  async function countLikes(slug) {
    const r = await pool.query(
      "select count(*)::int as n from note_reactions where post_slug = $1 and kind = 'like'",
      [slug],
    );
    return Number(r.rows[0]?.n ?? 0);
  }
  async function countViews(slug) {
    const r = await pool.query('select count(*)::int as n from note_views where post_slug = $1', [slug]);
    return Number(r.rows[0]?.n ?? 0);
  }
  function toAdmin(row) {
    return {
      id: String(row.id),
      slug: row.post_slug,
      nickname: row.nickname ?? null,
      body: row.body,
      hidden: Boolean(row.hidden),
      createdAt: iso(row.created_at),
    };
  }

  return {
    kind: 'pg',

    async summary(slug, visitorId) {
      const [likes, liked, views, comments] = await Promise.all([
        countLikes(slug),
        visitorId
          ? pool.query(
              "select 1 from note_reactions where post_slug = $1 and visitor_id = $2 and kind = 'like' limit 1",
              [slug, visitorId],
            )
          : Promise.resolve({rows: []}),
        countViews(slug),
        pool.query(
          'select id, nickname, body, created_at from note_comments where post_slug = $1 and hidden = false order by created_at asc, id asc limit 200',
          [slug],
        ),
      ]);
      return {
        likes,
        liked: liked.rows.length > 0,
        views,
        comments: comments.rows.map((row) => ({
          id: String(row.id),
          nickname: row.nickname ?? null,
          body: row.body,
          createdAt: iso(row.created_at),
        })),
      };
    },

    async like(slug, visitorId) {
      await pool.query(
        "insert into note_reactions (post_slug, visitor_id, kind) values ($1, $2, 'like') on conflict do nothing",
        [slug, visitorId],
      );
      return {likes: await countLikes(slug), liked: true};
    },

    async unlike(slug, visitorId) {
      await pool.query(
        "delete from note_reactions where post_slug = $1 and visitor_id = $2 and kind = 'like'",
        [slug, visitorId],
      );
      return {likes: await countLikes(slug), liked: false};
    },

    async addView(slug, visitorId) {
      await pool.query(
        'insert into note_views (post_slug, visitor_id) values ($1, $2) on conflict do nothing',
        [slug, visitorId],
      );
      return {views: await countViews(slug)};
    },

    async addComment(slug, visitorId, nickname, body) {
      const r = await pool.query(
        'insert into note_comments (post_slug, visitor_id, nickname, body) values ($1, $2, $3, $4) returning id, nickname, body, created_at',
        [slug, visitorId, nickname, body],
      );
      const row = r.rows[0];
      return {id: String(row.id), nickname: row.nickname ?? null, body: row.body, createdAt: iso(row.created_at)};
    },

    async listComments({slug = '', includeHidden = false} = {}) {
      const params = [];
      const where = [];
      if (slug) {
        params.push(slug);
        where.push(`post_slug = $${params.length}`);
      }
      if (!includeHidden) {
        where.push('hidden = false');
      }
      const sql =
        'select id, post_slug, nickname, body, hidden, created_at from note_comments' +
        (where.length ? ` where ${where.join(' and ')}` : '') +
        ' order by created_at asc, id asc limit 500';
      const r = await pool.query(sql, params);
      return r.rows.map(toAdmin);
    },

    async setCommentHidden(id, hidden) {
      const r = await pool.query(
        'update note_comments set hidden = $2 where id = $1 returning id, post_slug, nickname, body, hidden, created_at',
        [id, Boolean(hidden)],
      );
      return r.rows[0] ? toAdmin(r.rows[0]) : null;
    },

    async deleteComment(id) {
      const r = await pool.query('delete from note_comments where id = $1 returning id', [id]);
      return r.rows.length > 0;
    },

    async close() {
      await pool.end();
    },
  };
}

/** 按环境选择存储：有 DATABASE_URL 走 PostgreSQL，否则写本地 JSON 文件。 */
export async function createStore(env = process.env) {
  const databaseUrl = (env.DATABASE_URL || '').trim();
  if (databaseUrl) {
    return createPgStore(databaseUrl);
  }
  const file = env.MYDOC_API_DATA_FILE || path.join(process.cwd(), 'data', 'dev-db.json');
  return createFileStore(file);
}
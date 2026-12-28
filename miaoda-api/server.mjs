#!/usr/bin/env node
/**
 * 胖头鱼学习网站 · 心得互动接口（P0）的独立进程入口。
 *
 * 环境变量：
 *   PORT                        监听端口（默认 8080；平台若注入 PORT 则优先用它）
 *   HOST                        监听地址（默认 0.0.0.0）
 *   DATABASE_URL                PostgreSQL 连接串；给了就走 pg，否则写本地 JSON 文件
 *   MYDOC_API_DATA_FILE         无数据库时的 JSON 文件路径（默认 ./data/dev-db.json）
 *   MYDOC_API_ALLOWED_ORIGINS   允许跨域的前端来源，逗号分隔（默认 GitHub Pages + 本地 Docusaurus）
 *   MYDOC_API_ADMIN_TOKEN       留言审核口令；不配则管理接口返回 503
 */
import http from 'node:http';
import {createApp} from './src/app.js';
import {createStore} from './src/store.js';

const MAX_BODY_BYTES = 64 * 1024;
const PORT = Number(process.env.PORT || process.env.MYDOC_API_PORT || 8080);
const HOST = process.env.HOST || '0.0.0.0';
const DEFAULT_ORIGINS = 'https://chxu11.github.io,http://localhost:3000,http://127.0.0.1:3000';

const store = await createStore(process.env);
const app = createApp({
  store,
  adminToken: (process.env.MYDOC_API_ADMIN_TOKEN || '').trim(),
  allowedOrigins: (process.env.MYDOC_API_ALLOWED_ORIGINS || DEFAULT_ORIGINS)
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean),
});

function sendJson(res, status, payload, extraHeaders = {}) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'content-length': Buffer.byteLength(body),
    ...extraHeaders,
  });
  res.end(body);
}

const server = http.createServer(async (req, res) => {
  try {
    const chunks = [];
    let size = 0;
    for await (const chunk of req) {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        sendJson(res, 413, {ok: false, error: {code: 'payload_too_large', message: '请求体过大。'}});
        req.resume();
        return;
      }
      chunks.push(chunk);
    }
    const method = req.method || 'GET';
    const headers = new Headers();
    for (const [key, value] of Object.entries(req.headers)) {
      if (Array.isArray(value)) {
        for (const item of value) {
          headers.append(key, item);
        }
      } else if (typeof value === 'string') {
        headers.set(key, value);
      }
    }
    const url = `http://${req.headers.host || 'localhost'}${req.url || '/'}`;
    const request = new Request(url, {
      method,
      headers,
      body: method === 'GET' || method === 'HEAD' || size === 0 ? undefined : Buffer.concat(chunks),
    });
    const response = await app(request);
    const outHeaders = {};
    response.headers.forEach((value, key) => {
      outHeaders[key] = value;
    });
    const buffer = Buffer.from(await response.arrayBuffer());
    res.writeHead(response.status, {...outHeaders, 'content-length': buffer.length});
    res.end(buffer);
  } catch (err) {
    if (!res.headersSent) {
      sendJson(res, 500, {ok: false, error: {code: 'internal_error', message: '服务暂时不可用，请稍后再试。'}});
    } else {
      res.end();
    }
  }
});

server.listen(PORT, HOST, () => {
  const shown = HOST === '0.0.0.0' ? 'localhost' : HOST;
  console.log(`[mydoc-api] ${store.kind} 存储，监听 http://${shown}:${PORT}`);
});

async function shutdown() {
  server.close();
  try {
    await store.close?.();
  } catch (err) {
    // 关闭失败不影响退出
  }
  process.exit(0);
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
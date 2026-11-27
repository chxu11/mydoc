const GITHUB_REPOSITORY = 'chxu11/mydoc';
const GITHUB_BRANCH = 'main';
const POSTS_DIRECTORY = 'blog/posts';
const MAX_REQUEST_BYTES = 64 * 1024;

export type NoteUser = {id: string; name?: string};
export type NoteEnv = {get(name: string): string | undefined};

type GithubFile = {
  sha?: string;
  content?: string;
  encoding?: string;
  html_url?: string;
};

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
    },
  });
}

function error(code: string, message: string, status: number) {
  return json({ok: false, error: {code, message}}, status);
}

export function normalizeFunctionPath(pathname: string) {
  return pathname.replace(
    /^\/(?:functions\/v1\/)?app(?:-d[0-9a-f]{32})?(?=\/|$)/,
    '',
  ) || '/';
}

function authorIds(env: NoteEnv) {
  return (env.get('MYDOC_NOTE_AUTHOR_IDS') || '')
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean);
}

function isAuthor(user: NoteUser, env: NoteEnv) {
  return authorIds(env).includes(user.id);
}

function githubToken(env: NoteEnv) {
  return env.get('MYDOC_GITHUB_TOKEN')?.trim() || '';
}

function githubHeaders(token: string, contentType = false) {
  return {
    accept: 'application/vnd.github+json',
    authorization: `Bearer ${token}`,
    'x-github-api-version': '2022-11-28',
    ...(contentType ? {'content-type': 'application/json; charset=utf-8'} : {}),
  };
}

function githubFailure(response: Response) {
  if (response.status === 401 || response.status === 403) {
    return error('github_auth_failed', 'GitHub 授权失败，请检查站点发布配置。', 502);
  }
  if (response.status === 404) {
    return error('github_not_found', '找不到 GitHub 仓库或文件，请检查站点发布配置。', 502);
  }
  if (response.status === 409) {
    return error('github_conflict', '文件已在其他地方更新，请刷新后重试。', 409);
  }
  if (response.status === 422) {
    return error('github_rejected', 'GitHub 拒绝了本次提交，请检查内容后重试。', 422);
  }
  return error('github_request_failed', 'GitHub 暂时无法处理请求，请稍后重试。', 502);
}

function encodePath(path: string) {
  return path.split('/').map(encodeURIComponent).join('/');
}

function toBase64(text: string) {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary);
}

function fromBase64(value: string) {
  const binary = atob(value.replace(/\s/g, ''));
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

async function readPayload(request: Request) {
  const contentType = request.headers.get('content-type') || '';
  if (!contentType.toLowerCase().includes('application/json')) {
    return {response: error('unsupported_media_type', '请使用 JSON 提交心得。', 415)};
  }

  const declaredLength = Number(request.headers.get('content-length') || '0');
  if (declaredLength > MAX_REQUEST_BYTES) {
    return {response: error('payload_too_large', '心得内容过长，请精简后重试。', 413)};
  }

  const text = await request.text();
  if (new TextEncoder().encode(text).length > MAX_REQUEST_BYTES) {
    return {response: error('payload_too_large', '心得内容过长，请精简后重试。', 413)};
  }

  try {
    return {data: JSON.parse(text) as Record<string, unknown>};
  } catch {
    return {response: error('invalid_json', '提交内容不是有效的 JSON。', 400)};
  }
}

export async function handleNoteStatus(_request: Request, user: NoteUser, env: NoteEnv) {
  const configured = Boolean(githubToken(env)) && authorIds(env).length > 0;
  return json({
    ok: true,
    configured,
    authorized: isAuthor(user, env),
    repository: GITHUB_REPOSITORY,
    branch: GITHUB_BRANCH,
  });
}

export async function handlePublishNote(
  request: Request,
  user: NoteUser,
  env: NoteEnv,
  fetchImpl: typeof fetch = fetch,
) {
  const ids = authorIds(env);
  if (ids.length === 0) {
    return error('service_not_configured', '站点尚未配置心得发布权限。', 503);
  }
  if (!ids.includes(user.id)) {
    return error('forbidden', '当前账号没有发布心得的权限。', 403);
  }

  const token = githubToken(env);
  if (!token) {
    return error('service_not_configured', '站点尚未配置 GitHub 发布令牌。', 503);
  }

  const payloadResult = await readPayload(request);
  if (payloadResult.response) {
    return payloadResult.response;
  }
  const payload = payloadResult.data;
  if (!payload) {
    return error('invalid_payload', '提交内容无效。', 400);
  }

  const title = typeof payload.title === 'string' ? payload.title.trim() : '';
  const body = typeof payload.body === 'string' ? payload.body.trim() : '';
  const slug = typeof payload.slug === 'string' ? payload.slug.trim() : '';
  const date = typeof payload.date === 'string' ? payload.date.trim() : '';
  const markdown = typeof payload.markdown === 'string' ? payload.markdown : '';

  if (!title || title.length > 120 || /[\r\n]/.test(title)) {
    return error('invalid_title', '标题不能为空、不能换行，且不能超过 120 个字符。', 400);
  }
  if (!body || body.length > 20_000) {
    return error('invalid_body', '正文不能为空，且不能超过 20000 个字符。', 400);
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return error('invalid_date', '日期格式无效。', 400);
  }
  if (!/^\d{4}-\d{2}-\d{2}-[\p{L}\p{N}]+(?:-[\p{L}\p{N}]+)*$/u.test(slug)) {
    return error('invalid_slug', '文件标识格式无效。', 400);
  }
  if (!slug.startsWith(`${date}-`)) {
    return error('invalid_slug', '文件标识必须与日期一致。', 400);
  }
  if (
    !markdown ||
    markdown.length > MAX_REQUEST_BYTES ||
    !markdown.startsWith('---\n') ||
    !markdown.includes(`slug: ${slug}\n`) ||
    !markdown.includes(`title: ${title}\n`) ||
    !markdown.includes(`date: ${date}\n`) ||
    !markdown.includes('<!-- truncate -->')
  ) {
    return error('invalid_markdown', 'Markdown 内容与标题、日期或文件标识不一致。', 400);
  }

  const path = `${POSTS_DIRECTORY}/${slug}.md`;
  const contentsPath = `/repos/${GITHUB_REPOSITORY}/contents/${encodePath(path)}`;
  const requestGitHub = async (input: RequestInfo | URL, init?: RequestInit) => {
    try {
      return await fetchImpl(input, init);
    } catch {
      return null;
    }
  };

  let existing: GithubFile | null = null;
  const existingResponse = await requestGitHub(
    `https://api.github.com${contentsPath}?ref=${encodeURIComponent(GITHUB_BRANCH)}`,
    {
      method: 'GET',
      headers: githubHeaders(token),
      signal: AbortSignal.timeout(10_000),
    },
  );

  if (!existingResponse) {
    return error('github_request_failed', 'GitHub 暂时无法处理请求，请稍后重试。', 502);
  }
  if (existingResponse.status !== 404) {
    if (!existingResponse.ok) {
      return githubFailure(existingResponse);
    }
    existing = await existingResponse.json() as GithubFile;
    if (existing.encoding === 'base64' && existing.content) {
      const current = fromBase64(existing.content);
      if (current === markdown) {
        return json({
          ok: true,
          unchanged: true,
          created: false,
          path,
          html_url: existing.html_url,
        });
      }
    }
  }

  const updateResponse = await requestGitHub(`https://api.github.com${contentsPath}`, {
    method: 'PUT',
    headers: githubHeaders(token, true),
    body: JSON.stringify({
      message: `note: ${title}`,
      content: toBase64(markdown),
      branch: GITHUB_BRANCH,
      ...(existing?.sha ? {sha: existing.sha} : {}),
    }),
    signal: AbortSignal.timeout(10_000),
  });

  if (!updateResponse) {
    return error('github_request_failed', 'GitHub 暂时无法处理请求，请稍后重试。', 502);
  }
  if (!updateResponse.ok) {
    return githubFailure(updateResponse);
  }

  const updated = await updateResponse.json() as {
    content?: {html_url?: string};
    commit?: {html_url?: string};
  };
  return json({
    ok: true,
    unchanged: false,
    created: !existing,
    path,
    html_url: updated.content?.html_url,
    commit_url: updated.commit?.html_url,
  });
}

import {createSiteContext, requireUser, errorResponse} from './_qoder/backend.mjs';
import {
  handleNoteStatus,
  handlePublishNote,
  normalizeFunctionPath,
} from './handler.ts';

function methodNotAllowed(allow: string) {
  return Response.json(
    {
      ok: false,
      error: {code: 'method_not_allowed', message: '请求方法不支持。'},
    },
    {status: 405, headers: {allow}},
  );
}

Deno.serve(async (request) => {
  let context;
  try {
    context = createSiteContext(request);
    const pathname = normalizeFunctionPath(new URL(context.request.url).pathname);

    if (pathname === '/api/notes/status') {
      if (context.request.method !== 'GET') {
        return methodNotAllowed('GET');
      }
      return await handleNoteStatus(context.request, requireUser(context), Deno.env);
    }

    if (pathname === '/api/notes/publish') {
      if (context.request.method !== 'POST') {
        return methodNotAllowed('POST');
      }
      return await handlePublishNote(context.request, requireUser(context), Deno.env);
    }

    return Response.json(
      {
        ok: false,
        error: {code: 'not_found', message: '接口不存在。'},
      },
      {status: 404, headers: {'cache-control': 'no-store'}},
    );
  } catch (error) {
    return errorResponse(error, context?.requestId);
  }
});

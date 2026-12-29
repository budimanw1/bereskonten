export const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8' } });
export const fail = (status, code, message) => json({ error: { code, message } }, status);

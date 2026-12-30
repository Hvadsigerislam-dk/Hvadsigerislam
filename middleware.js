// Adgangskode på hele siden, mens den er under ombygning.
// - ADMIN_PASSWORD (Vercel-miljøvariabel): adgangskoden. Mangler den, er siden låst for alle.
// - SITE_OPEN=1: siden er lanceret. Ingen kode, og ingen redigering.
export const config = { matcher: '/:path*' };

const COOKIE = 'hsi_auth';

async function token(pw) {
  const data = new TextEncoder().encode('hsi-admin:' + pw);
  const hash = await crypto.subtle.digest('SHA-256', data);
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function getCookie(request, name) {
  const raw = request.headers.get('cookie') || '';
  for (const part of raw.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return v.join('=');
  }
  return '';
}

function loginPage(message, status) {
  const html = `<!doctype html>
<html lang="da"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Under ombygning · Hvad siger Islam?</title>
<style>
:root{--bg:#f3f6f5;--surface:#fff;--ink:#14231f;--muted:#536660;--line:#d5dfdb;--accent:#0d6a5a}
@media (prefers-color-scheme:dark){:root{--bg:#0f1715;--surface:#16211e;--ink:#e6eeeb;--muted:#9bb0a9;--line:#2a3a36;--accent:#5fc2ac}}
*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;background:var(--bg);color:var(--ink);font:16px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif;padding:24px}
.box{background:var(--surface);border:1px solid var(--line);border-radius:14px;padding:32px;width:100%;max-width:380px}
h1{font:650 1.5rem/1.2 "Source Serif 4",Georgia,serif;margin:0 0 6px}p{color:var(--muted);margin:0 0 20px}
label{display:block;font-weight:600;margin-bottom:6px}input{width:100%;padding:11px 12px;border:1px solid var(--line);border-radius:8px;font:inherit;background:var(--bg);color:var(--ink)}
button{margin-top:14px;width:100%;padding:11px;border:0;border-radius:8px;background:var(--accent);color:#fff;font:600 1rem system-ui,sans-serif;cursor:pointer}
.err{color:#b3261e;margin:12px 0 0;font-size:.95rem}
</style></head><body>
<form class="box" method="post" action="/admin-login">
<h1>Hvad siger Islam?</h1>
<p>Siden er under ombygning og er kun åben for administratorer.</p>
<label for="pw">Adgangskode</label>
<input id="pw" name="password" type="password" autocomplete="current-password" autofocus required>
<button type="submit">Log ind</button>
${message ? `<p class="err">${message}</p>` : ''}
</form></body></html>`;
  return new Response(html, {
    status,
    headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' },
  });
}

export default async function middleware(request) {
  if (process.env.SITE_OPEN === '1') return; // lanceret: ingen kode

  const url = new URL(request.url);
  const pw = process.env.ADMIN_PASSWORD || '';

  if (url.pathname === '/logout') {
    const headers = new Headers({ location: '/' });
    headers.append('set-cookie', `${COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`);
    headers.append('set-cookie', 'hsi_admin=; Path=/; Max-Age=0; Secure; SameSite=Lax');
    return new Response(null, { status: 303, headers });
  }

  if (url.pathname === '/admin-login' && request.method === 'POST') {
    const form = await request.formData().catch(() => null);
    const given = form ? String(form.get('password') || '') : '';
    if (!pw || given !== pw) return loginPage('Forkert adgangskode.', 401);
    const t = await token(pw);
    const headers = new Headers({ location: '/' });
    const age = 60 * 60 * 24 * 30;
    headers.append('set-cookie', `${COOKIE}=${t}; Path=/; Max-Age=${age}; HttpOnly; Secure; SameSite=Lax`);
    headers.append('set-cookie', `hsi_admin=1; Path=/; Max-Age=${age}; Secure; SameSite=Lax`);
    return new Response(null, { status: 303, headers });
  }

  if (pw && getCookie(request, COOKIE) === (await token(pw))) return; // logget ind

  if (url.pathname.startsWith('/api/')) {
    return new Response(JSON.stringify({ error: 'Ikke logget ind' }), {
      status: 401,
      headers: { 'content-type': 'application/json' },
    });
  }
  return loginPage('', 401);
}

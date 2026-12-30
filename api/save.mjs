// Gemmer en rettet tekst direkte i GitHub-repoet (main). Vercel udgiver så siden igen.
// Kræver miljøvariablerne ADMIN_PASSWORD og GITHUB_TOKEN (fine-grained token med Contents: read/write).
import { createHash } from 'node:crypto';

const REPO = process.env.GITHUB_REPO || 'Hvadsigerislam-dk/Hvadsigerislam';
const BRANCH = process.env.GITHUB_BRANCH || 'main';
const FILES = new Set(['index.html', 'om.html', 'kontakt.html']);

function json(body, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
}

function cookie(request, name) {
  const raw = request.headers.get('cookie') || '';
  for (const part of raw.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return v.join('=');
  }
  return '';
}

const escAttr = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function setAttr(tag, name, value) {
  const re = new RegExp(`\\s${name}="[^"]*"`);
  const attr = ` ${name}="${escAttr(value)}"`;
  return re.test(tag) ? tag.replace(re, attr) : tag.replace(/>$/, attr + '>');
}

function apply(source, edit) {
  if (edit.kind === 'template') {
    const re = new RegExp(`(<template\\s[^>]*\\bid="${escRe(edit.id)}"[^>]*>)([\\s\\S]*?)(</template>)`);
    const m = source.match(re);
    if (!m) throw new Error('Fandt ikke emnet ' + edit.id);
    let open = m[1];
    if (edit.title) open = setAttr(open, 'data-title', edit.title);
    if (edit.q) open = setAttr(open, 'data-q', edit.q);
    return source.replace(re, () => open + '\n  ' + edit.html.trim() + '\n' + m[3]);
  }
  const re = new RegExp(`(<(\\w+)\\b[^>]*\\bdata-edit="${escRe(edit.id)}"[^>]*>)([\\s\\S]*?)(</\\2>)`);
  if (!re.test(source)) throw new Error('Fandt ikke feltet ' + edit.id);
  return source.replace(re, (all, open, tag, inner, close) => open + edit.html.trim() + close);
}

async function gh(path, init = {}) {
  const res = await fetch(`https://api.github.com/repos/${REPO}/${path}`, {
    ...init,
    headers: {
      authorization: `Bearer ${process.env.GITHUB_TOKEN}`,
      accept: 'application/vnd.github+json',
      'user-agent': 'hvadsigerislam-admin',
      ...(init.headers || {}),
    },
  });
  return res;
}

export async function POST(request) {
  if (process.env.SITE_OPEN === '1') return json({ error: 'Redigering er slået fra, siden er lanceret.' }, 403);
  const pw = process.env.ADMIN_PASSWORD;
  if (!pw) return json({ error: 'ADMIN_PASSWORD mangler.' }, 500);
  const expected = createHash('sha256').update('hsi-admin:' + pw).digest('hex');
  if (cookie(request, 'hsi_auth') !== expected) return json({ error: 'Ikke logget ind.' }, 401);
  if (!process.env.GITHUB_TOKEN) return json({ error: 'GITHUB_TOKEN mangler i Vercel, så teksten kan ikke gemmes endnu.' }, 500);

  let edit;
  try { edit = await request.json(); } catch { return json({ error: 'Ugyldig forespørgsel.' }, 400); }
  const file = String(edit.file || 'index.html').replace(/^\//, '') || 'index.html';
  if (!FILES.has(file)) return json({ error: 'Ukendt fil.' }, 400);
  if (!/^[\w-]+$/.test(String(edit.id || ''))) return json({ error: 'Ukendt felt.' }, 400);
  if (typeof edit.html !== 'string' || /<\/?(script|template|iframe|style)\b|\son\w+=/i.test(edit.html)) {
    return json({ error: 'Teksten indeholder noget, der ikke er tilladt.' }, 400);
  }
  if (/[<>]/.test((edit.title || '') + (edit.q || ''))) return json({ error: 'Titel må ikke indeholde < eller >.' }, 400);

  for (let attempt = 0; attempt < 2; attempt++) {
    const get = await gh(`contents/${file}?ref=${BRANCH}`);
    if (!get.ok) return json({ error: `GitHub svarede ${get.status} ved læsning.` }, 502);
    const cur = await get.json();
    const source = Buffer.from(cur.content, 'base64').toString('utf8');
    let updated;
    try { updated = apply(source, edit); } catch (e) { return json({ error: e.message }, 400); }
    if (updated === source) return json({ ok: true, unchanged: true });
    const put = await gh(`contents/${file}`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        message: `Rettelse via admin: ${edit.id}`,
        content: Buffer.from(updated, 'utf8').toString('base64'),
        sha: cur.sha,
        branch: BRANCH,
      }),
    });
    if (put.ok) return json({ ok: true });
    if (put.status !== 409) return json({ error: `GitHub svarede ${put.status} ved gem.` }, 502);
  }
  return json({ error: 'Filen blev ændret samtidig. Prøv igen.' }, 409);
}

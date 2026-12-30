// Redigering for administratorer. Vises kun, når man er logget ind (cookie hsi_admin=1),
// og serveren afviser alle gem, når siden er lanceret (SITE_OPEN=1).
(function () {
  if (!/(?:^|;\s*)hsi_admin=1/.test(document.cookie)) return;

  var file = (location.pathname.replace(/^\//, '').replace(/\.html$/, '') || 'index') + '.html';

  var css = document.createElement('style');
  css.textContent = [
    '.adm-bar{position:fixed;left:12px;bottom:12px;z-index:50;display:flex;gap:10px;align-items:center;background:#14231f;color:#fff;font:600 13px/1 system-ui,sans-serif;padding:9px 12px;border-radius:999px;box-shadow:0 4px 16px rgba(0,0,0,.25)}',
    '.adm-bar a{color:#9fe0cf}',
    '.adm-bar .adm-status{color:#cfe9e1;margin:0}',
    '.adm-bar .adm-status.err{color:#ffb4ab}',
    '.adm-status:empty{display:none}',
    '.adm-btn{font:600 12px/1 system-ui,sans-serif;padding:6px 10px;border-radius:999px;border:1px solid var(--accent,#0d6a5a);background:var(--surface,#fff);color:var(--accent,#0d6a5a);cursor:pointer;white-space:nowrap}',
    '.adm-btn.primary{background:var(--accent,#0d6a5a);color:#fff}',
    '.adm-tools{display:flex;gap:6px;justify-content:flex-end;margin:6px 0}',
    '.adm-anchor{position:relative;height:0;width:100%;align-self:stretch;margin:0!important;padding:0!important;text-align:left}',
    '.adm-anchor .adm-tools{position:absolute;right:0;top:4px;margin:0;z-index:5;transform:translateX(calc(100% + 10px))}',
    '@media (max-width:1000px){.adm-anchor .adm-tools{transform:none;top:-26px}}',
    '.dlg-head .adm-tools{margin:0 10px 0 auto}',
    '#dlg > .adm-status{padding:6px 20px 0;margin:0}',
    '[contenteditable=true]{outline:2px dashed var(--accent,#0d6a5a);outline-offset:4px;border-radius:4px}',
    '.adm-status{font:500 13px/1.4 system-ui,sans-serif;color:var(--muted,#536660);margin:4px 0}',
    '.adm-status.err{color:#b3261e}'
  ].join('\n');
  document.head.appendChild(css);

  var bar = document.createElement('div');
  bar.className = 'adm-bar';
  bar.innerHTML = 'Admin · redigering slået til <a href="/logout">Log ud</a>';
  document.body.appendChild(bar);
  // Statusbeskeder for de faste tekster vises i admin-bjælken nederst
  function barStatus(st) { bar.appendChild(st); }

  // Fjerner alt, der ikke er almindelig tekstformatering, fx stilarter fra indsat tekst.
  var ALLOWED = { DIV:1, P:1, DETAILS:1, SUMMARY:1, STRONG:1, EM:1, B:1, I:1, U:1, OL:1, UL:1, LI:1, A:1, BR:1, SECTION:1, CITE:1, H2:1, H3:1, H4:1, BLOCKQUOTE:1, SPAN:1, SUP:1, SUB:1 };
  function clean(root) {
    Array.prototype.slice.call(root.childNodes).forEach(function (n) {
      if (n.nodeType === 8) return; // kommentarer bevares
      if (n.nodeType !== 1) return;
      clean(n);
      if (n.tagName === 'DIV' && !n.className) { // Enter i contenteditable laver <div>; gør dem til afsnit
        var p = document.createElement('p');
        while (n.firstChild) p.appendChild(n.firstChild);
        n.replaceWith(p);
        return;
      }
      if (!ALLOWED[n.tagName]) { n.replaceWith.apply(n, Array.prototype.slice.call(n.childNodes)); return; }
      Array.prototype.slice.call(n.attributes).forEach(function (a) {
        var keep = (n.tagName === 'A' && (a.name === 'href' || a.name === 'target' || a.name === 'rel')) || a.name === 'class';
        if (!keep || /^\s*javascript:/i.test(a.value)) n.removeAttribute(a.name);
      });
    });
    return root;
  }

  function save(payload, status) {
    status.className = 'adm-status';
    status.textContent = 'Gemmer…';
    payload.file = file;
    return fetch('/api/save', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify(payload)
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (d) {
        if (!r.ok || !d.ok) throw new Error(d.error || ('Fejl ' + r.status));
        status.textContent = d.unchanged ? 'Ingen ændringer.' : 'Gemt. Siden opdateres for alle om cirka et minut.';
        return true;
      });
    }).catch(function (e) {
      status.className = 'adm-status err';
      status.textContent = 'Ikke gemt: ' + e.message;
      return false;
    });
  }

  function tools(onEdit) {
    var box = document.createElement('div');
    box.className = 'adm-tools';
    var edit = document.createElement('button');
    edit.type = 'button'; edit.className = 'adm-btn'; edit.textContent = '✎ Rediger';
    var ok = document.createElement('button');
    ok.type = 'button'; ok.className = 'adm-btn primary'; ok.textContent = 'Gem'; ok.hidden = true;
    var cancel = document.createElement('button');
    cancel.type = 'button'; cancel.className = 'adm-btn'; cancel.textContent = 'Annuller'; cancel.hidden = true;
    var status = document.createElement('p');
    status.className = 'adm-status';
    box.append(edit, ok, cancel);
    function mode(on) { edit.hidden = on; ok.hidden = !on; cancel.hidden = !on; }
    onEdit({ box: box, edit: edit, ok: ok, cancel: cancel, status: status, mode: mode });
    return box;
  }

  // 1) Faste tekster på siderne: elementer med data-edit="nøgle"
  document.querySelectorAll('[data-edit]').forEach(function (el) {
    var before, c;
    var box = tools(function (x) { c = x; });
    c.edit.onclick = function () {
      before = el.innerHTML; el.contentEditable = 'true'; el.focus(); c.mode(true); c.status.textContent = '';
    };
    c.cancel.onclick = function () { el.innerHTML = before; el.removeAttribute('contenteditable'); c.mode(false); };
    c.ok.onclick = function () {
      el.removeAttribute('contenteditable');
      clean(el);
      c.mode(false);
      save({ kind: 'field', id: el.dataset.edit, html: el.innerHTML }, c.status);
    };
    var anchor = document.createElement('div');
    anchor.className = 'adm-anchor';
    el.parentNode.insertBefore(anchor, el);
    anchor.append(box);
    barStatus(c.status);
  });

  // 2) Svarene i dialogen på forsiden (hvert emne er en <template>)
  var dlg = document.getElementById('dlg');
  if (!dlg) return;
  var head = dlg.querySelector('.dlg-head');
  var title = document.getElementById('dlg-title');
  var body = document.getElementById('dlg-body');
  var current = null, snapshot = null;
  var ctl;
  var box = tools(function (c) { ctl = c; });
  box.style.margin = '0';
  head.insertBefore(box, document.getElementById('close'));
  head.parentNode.insertBefore(ctl.status, body);

  function template() {
    var id = location.hash.slice(1);
    var t = id && document.getElementById(id);
    return t && t.tagName === 'TEMPLATE' ? t : null;
  }
  function stopToggle(e) { if (body.isContentEditable && e.target.closest('summary')) e.preventDefault(); }
  body.addEventListener('click', stopToggle);

  function end() {
    title.removeAttribute('contenteditable');
    body.removeAttribute('contenteditable');
    body.querySelectorAll('details[data-adm-open]').forEach(function (d) { d.open = false; d.removeAttribute('data-adm-open'); });
    ctl.mode(false);
  }

  function refresh() {
    if (body.isContentEditable) end();
    current = template();
    box.hidden = !current || current.hasAttribute('data-soon');
    ctl.status.textContent = '';
  }
  new MutationObserver(function () { if (!body.isContentEditable) refresh(); }).observe(body, { childList: true });
  dlg.addEventListener('close', refresh);

  ctl.edit.onclick = function () {
    if (!current) return;
    snapshot = { title: title.textContent, body: body.innerHTML };
    body.querySelectorAll('details:not([open])').forEach(function (d) { d.open = true; d.setAttribute('data-adm-open', ''); });
    title.contentEditable = 'true';
    body.contentEditable = 'true';
    var hook = body.querySelector(':scope > .hook');
    if (hook) hook.title = 'Spørgsmålet under titlen';
    var note = body.querySelector(':scope > .draft-note');
    if (note) note.contentEditable = 'false';
    ctl.mode(true);
    ctl.status.textContent = 'Redigerer. Titel, spørgsmål og alle afsnit kan rettes direkte. Tryk Gem, når du er færdig.';
    title.focus();
  };
  ctl.cancel.onclick = function () {
    title.textContent = snapshot.title;
    end();
    body.innerHTML = snapshot.body;
    ctl.status.textContent = '';
  };
  ctl.ok.onclick = function () {
    var t = current;
    var newTitle = title.textContent.trim();
    var hook = body.querySelector(':scope > .hook');
    var newQ = hook ? hook.textContent.trim() : t.dataset.q;
    end();
    var copy = body.cloneNode(true);
    copy.querySelectorAll(':scope > .hook, :scope > .draft-note').forEach(function (n) { n.remove(); });
    copy.querySelectorAll('[contenteditable],[title]').forEach(function (n) { n.removeAttribute('contenteditable'); n.removeAttribute('title'); });
    copy.querySelectorAll('details').forEach(function (d) { d.removeAttribute('open'); });
    clean(copy);
    var html = copy.innerHTML.trim();
    save({ kind: 'template', id: t.id, title: newTitle, q: newQ, html: html }, ctl.status).then(function (ok) {
      if (!ok) return;
      t.innerHTML = html; // så teksten også er ny, hvis emnet åbnes igen
      t.dataset.title = newTitle;
      t.dataset.q = newQ;
      document.querySelectorAll('.card').forEach(function (c) {
        if (c.dataset.id === t.id) { c.querySelector('.q').textContent = newTitle; c.querySelector('.hook').textContent = newQ; }
      });
    });
  };
  refresh();
})();

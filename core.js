/* Saarthi front end: core (helpers, server calls, lock screen, shell). No secrets live in this file or anywhere in this folder. */
'use strict';
const CFG = window.SAARTHI_CONFIG || {};
const store = (area) => ({
  get(k, d) { try { const v = area.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { area.setItem(k, JSON.stringify(v)); } catch (e) {} },
  del(k) { try { area.removeItem(k); } catch (e) {} }
});
function apiOk() { return /^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(CFG.api || '') || (/^http:\/\/(localhost|127\.0\.0\.1):\d+\/exec$/.test(CFG.api || '') && /^(localhost|127\.0\.0\.1)$/.test(location.hostname)); }
const LS = store(window.localStorage), SS = store(window.sessionStorage);
const S = {
  data: null, route: 'today', device: LS.get('sa_device', ''), session: SS.get('sa_session', ''), privacy: LS.get('sa_privacy', false),
  busy: 0, online: navigator.onLine, lastError: '', drafts: LS.get('sa_drafts', []), stale: false,
  dash: { range: 'week', data: null, loading: false }, filter: { status: 'open', category: '', priority: '', owner: '', deadline: '' }, tick: null, hiddenAt: 0
};
const AREA_CLASS = { Business: 'biz', Personal: 'per' };
const CHIP_LABEL = { no_time: 'No time', low_energy: 'Low energy', blocked: 'Blocked by someone', unclear: 'Unclear', dont_feel_like: "Don't feel like it", not_important: 'Not important any more', not_reported: 'Not reported', overloaded: 'Overloaded', typed_reason: 'Typed reason' };

/* ---------- DOM helpers: text is always set as text, never as HTML ---------- */
function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  if (attrs) for (const k in attrs) {
    const v = attrs[k]; if (v == null || v === false) continue;
    if (k === 'class') el.className = v; else if (k === 'text') el.textContent = v; else if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), v);
    else if (k === 'value') el.value = v; else if (k === 'checked' || k === 'disabled' || k === 'selected' || k === 'open') el[k] = !!v; else if (k === 'css') Object.assign(el.style, v); else el.setAttribute(k, v === true ? '' : v);
  }
  add(el, kids); return el;
}
function add(el, kids) { for (const c of kids.flat(Infinity)) { if (c == null || c === false || c === '') continue; el.appendChild(typeof c === 'object' ? c : document.createTextNode(String(c))); } return el; }
const SVGNS = 'http://www.w3.org/2000/svg';
function svg(tag, attrs, ...kids) { const el = document.createElementNS(SVGNS, tag); if (attrs) for (const k in attrs) { if (attrs[k] == null) continue; if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), attrs[k]); else if (k === 'text') el.textContent = attrs[k]; else el.setAttribute(k, attrs[k]); } for (const c of kids.flat()) if (c) el.appendChild(c); return el; }
const ICONS = {
  today: 'M4 6h16M4 12h10M4 18h7M17 15l2 2 4-4', biz: 'M3 8h18v12H3zM8 8V5h8v3M3 13h18', per: 'M12 21s-7-4.5-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 11c0 5.5-7 10-7 10z', dash: 'M4 20V10M10 20V4M16 20v-7M22 20H2', more: 'M5 12h.01M12 12h.01M19 12h.01',
  lock: 'M6 11h12v9H6zM9 11V8a3 3 0 0 1 6 0v3', eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z', eyeoff: 'M3 3l18 18M10.6 6.2A9.7 9.7 0 0 1 12 6c6 0 10 6 10 6a17 17 0 0 1-3.2 3.8M6.5 7.6A17 17 0 0 0 2 12s4 6 10 6c1.3 0 2.5-.3 3.6-.7',
  send: 'M4 12l16-8-6 16-3-7z', check: 'M5 12l5 5 9-10', x: 'M6 6l12 12M18 6L6 18', play: 'M7 5v14l12-7z', dots: 'M12 6h.01M12 12h.01M12 18h.01', idea: 'M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.7.7 1 1.5 1 2.5h6c0-1 .3-1.8 1-2.5A6 6 0 0 0 12 3z',
  goal: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8z', wait: 'M12 7v5l3 2M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z', log: 'M6 4h12v16H6zM9 9h6M9 13h6', review: 'M5 4h14v16H5zM9 8h6M9 12h6M9 16h3', notice: 'M12 3l9 16H3zM12 10v4M12 17h.01',
  chat: 'M4 5h16v11H9l-5 4z', search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM21 21l-4.5-4.5', bin: 'M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13', gear: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19 12l2-1-2-4-2 1-2-1-.5-2h-5L9 7 7 8 5 7 3 11l2 1v2l-2 1 2 4 2-1 2 1 .5 2h5l.5-2 2-1 2 1 2-4-2-1z',
  plus: 'M12 5v14M5 12h14', back: 'M15 5l-7 7 7 7', note: 'M5 4h10l4 4v12H5zM14 4v5h5', time: 'M4 12h4l3-7 4 14 3-7h2', sun: 'M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10zM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M5 19l1.5-1.5M17.5 6.5L19 5'
};
function icon(name) { return h('span', { class: 'ico', 'aria-hidden': 'true' }, svg('svg', { viewBox: '0 0 24 24' }, svg('path', { d: ICONS[name] || ICONS.more }))); }
function rid() { const a = new Uint8Array(12); crypto.getRandomValues(a); return Array.from(a, b => b.toString(36).padStart(2, '0')).join('').slice(0, 20); }
function fmtMin(m) { m = Math.round(m || 0); const hh = Math.floor(m / 60), mm = m % 60; return hh ? hh + 'h ' + (mm ? mm + 'm' : '') : mm + 'm'; }
function fmtDay(d, long) { if (!d) return ''; const dt = new Date(d + 'T00:00:00Z'); return dt.toLocaleDateString('en-IN', long ? { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' } : { day: 'numeric', month: 'short', timeZone: 'UTC' }); }
function fmtTime(iso) { return iso ? new Date(iso).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' }) : ''; }
function addDays(day, n) { return new Date(Date.parse(day + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10); }
function relDay(d) { const t = S.data && S.data.today; if (!d || !t) return fmtDay(d); const n = Math.round((Date.parse(d) - Date.parse(t)) / 864e5); return n === 0 ? 'today' : n === 1 ? 'tomorrow' : n === -1 ? 'yesterday' : n < 0 ? Math.abs(n) + ' days ago' : fmtDay(d); }
const byId = (list, id) => (list || []).find(x => x.id === id);
const task = id => byId(S.data.tasks, id);
const catName = id => (byId(S.data.categories, id) || {}).name || '';
const personName = id => (!id || id === 'me') ? 'Me' : ((byId(S.data.people, id) || {}).name || 'Someone');

/* ---------- server calls ---------- */
function setBusy(n) { S.busy = Math.max(0, S.busy + n); paintSync(); }
function paintSync() {
  const el = document.getElementById('sync'); if (!el) return;
  el.replaceChildren();
  if (!S.online) add(el, [h('span', { class: 'dot bad' }), 'No internet']);
  else if (S.busy) add(el, [h('span', { class: 'spin' }), 'Syncing']);
  else if (S.lastError) add(el, [h('span', { class: 'dot warn' }), 'Not saved']);
  else if (S.stale) add(el, [h('span', { class: 'dot warn' }), 'Showing saved copy']);
  else add(el, [h('span', { class: 'dot ok' }), 'Saved']);
}
async function post(body, timeout) {
  if (!apiOk()) throw { code: 'NO_CONFIG', message: 'The server address is not set yet (config.js).' };
  const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), timeout || 75000);
  let res;
  try { res = await fetch(CFG.api, { method: 'POST', body: JSON.stringify(body), headers: { 'Content-Type': 'text/plain;charset=utf-8' }, redirect: 'follow', signal: ctl.signal, cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer' }); }
  catch (e) { throw (e.name === 'AbortError') ? { code: 'TIMEOUT', message: 'The server took too long. Your input is kept.' } : { code: 'OFFLINE', message: 'No internet. Your input is kept on this device.' }; }
  finally { clearTimeout(to); }
  let j; try { j = await res.json(); } catch (e) { throw { code: 'BAD_RESPONSE', message: 'The server sent an answer the app could not read.' }; }
  if (!j || typeof j !== 'object') throw { code: 'BAD_RESPONSE', message: 'The server sent an answer the app could not read.' };
  if (!j.ok) throw (j.error || { code: 'SERVER_ERROR', message: 'Server error.' });
  return j.data;
}
/* opt.write: the call changes data. It gets a request id, so a retry can never apply twice. */
async function api(action, args, opt) {
  opt = opt || {};
  const body = { action, args: args || {}, device: S.device, session: S.session, privacy: S.privacy };
  if (opt.write) body.rid = opt.rid || rid();
  setBusy(1);
  try {
    let lastErr;
    for (let attempt = 0; attempt < (opt.noRetry ? 1 : 3); attempt++) {
      try { const d = await post(body, opt.timeout); S.lastError = ''; S.online = true; return d; }
      catch (e) {
        lastErr = e;
        if (e.code === 'NO_SESSION') { lockNow('Locked. Enter your PIN.'); throw e; }
        if (e.code === 'NO_DEVICE') { S.device = ''; LS.del('sa_device'); lockNow(); throw e; }
        if (e.code !== 'OFFLINE' && e.code !== 'TIMEOUT' && e.code !== 'BUSY' && e.code !== 'BAD_RESPONSE') throw e;
        if (e.code === 'OFFLINE' && !navigator.onLine) { S.online = false; break; }
        await new Promise(r => setTimeout(r, 900 * (attempt + 1) * (attempt + 1)));
      }
    }
    if (opt.write) S.lastError = lastErr.code;
    throw lastErr;
  } finally { setBusy(-1); }
}
/* Runs a change, shows the result, refreshes data. Returns the data or null on failure (and tells the user). */
async function act(action, args, opt) {
  opt = opt || {};
  try { const d = await api(action, args, { write: true, timeout: opt.timeout }); if (opt.ok) toast(opt.ok, opt.undo); if (!opt.quiet) refresh(); return d; }
  catch (e) { if (opt.onError && opt.onError(e)) return null; if (e.code !== 'NO_SESSION') toast(e.message || 'That did not work.', null, true); return null; }
}
async function refresh(silent) {
  try {
    const d = await api('sync.bootstrap', {});
    S.data = d; S.stale = false;
    if (!d.private_open) LS.set('sa_cache', { at: Date.now(), privacy: S.privacy, data: Object.assign({}, d, { messages: [] }) }); // private items are never in this copy
    if (!silent) render(); else paint();
    flushDrafts();
  } catch (e) { if (e.code === 'OFFLINE' || e.code === 'TIMEOUT') { S.stale = !!S.data; paintSync(); if (!S.data) render(); } else if (e.code !== 'NO_SESSION' && e.code !== 'NO_DEVICE') toast(e.message, null, true); }
}

/* ---------- toasts and sheets ---------- */
function toast(msg, undo, bad) {
  let box = document.getElementById('toasts'); if (!box) { box = h('div', { id: 'toasts', class: 'toasts', role: 'status', 'aria-live': 'polite' }); document.body.appendChild(box); }
  const t = h('div', { class: 'toast' + (bad ? ' bad' : '') }, h('span', { class: 'grow', text: msg }), undo ? h('button', { text: undo.label || 'Undo', onclick: () => { t.remove(); undo.run(); } }) : null);
  box.appendChild(t); setTimeout(() => t.remove(), undo ? 7000 : (bad ? 6000 : 3200));
}
let sheetStack = [];
function sheet(title, build, opt) {
  opt = opt || {};
  const prev = document.activeElement;
  const body = h('div', { class: 'sheet-body' }), foot = h('div', { class: 'sheet-foot' });
  const close = (v) => { ov.remove(); sheetStack = sheetStack.filter(x => x !== api_); document.removeEventListener('keydown', onKey); if (prev && prev.focus) try { prev.focus(); } catch (e) {} if (opt.onClose) opt.onClose(v); };
  const onKey = (e) => { if (e.key === 'Escape' && sheetStack[sheetStack.length - 1] === api_ && !opt.sticky) close(); };
  const box = h('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': title }, h('div', { class: 'sheet-head' }, h('h2', { text: title }), opt.sticky ? null : h('button', { class: 'btn ghost icon', 'aria-label': 'Close', onclick: () => close() }, icon('x'))), body, foot);
  const ov = h('div', { class: 'overlay', onclick: (e) => { if (e.target === ov && !opt.sticky) close(); } }, box);
  const api_ = { body, foot, close, setFoot(...btns) { foot.replaceChildren(); add(foot, btns); foot.classList.toggle('hide', !btns.filter(Boolean).length); }, loading(text) { body.replaceChildren(h('div', { class: 'row' }, h('span', { class: 'spin' }), h('span', { class: 'muted', text: text || 'Working' }))); this.setFoot(); }, fill(...kids) { body.replaceChildren(); add(body, kids); } };
  api_.setFoot(); document.body.appendChild(ov); sheetStack.push(api_); document.addEventListener('keydown', onKey);
  build(api_); const f = box.querySelector('input,textarea,select,button.primary'); if (f && !opt.noFocus) setTimeout(() => f.focus(), 60);
  return api_;
}
function confirmSheet(title, text, yesLabel, danger) { return new Promise(res => { let done = false; sheet(title, s => { s.fill(h('p', { text })); s.setFoot(h('button', { class: 'btn', text: 'Cancel', onclick: () => s.close() }), h('button', { class: 'btn ' + (danger ? 'danger' : 'primary'), text: yesLabel || 'Yes', onclick: () => { done = true; s.close(); res(true); } })); }, { onClose: () => { if (!done) res(false); } }); }); }
function askPin(title, why) { return new Promise(res => { let done = false; sheet(title || 'Enter your PIN', s => { const inp = h('input', { class: 'input pin', type: 'password', inputmode: 'numeric', autocomplete: 'off', maxlength: 12, 'aria-label': 'PIN' }); const go = () => { if (inp.value.length < 6) return; done = true; s.close(); res(inp.value); }; inp.addEventListener('keydown', e => { if (e.key === 'Enter') go(); }); s.fill(why ? h('p', { class: 'muted small', text: why }) : null, inp); s.setFoot(h('button', { class: 'btn', text: 'Cancel', onclick: () => s.close() }), h('button', { class: 'btn primary', text: 'Continue', onclick: go })); }, { onClose: () => { if (!done) res(null); } }); }); }
function field(label, input, help) { const id = 'f' + Math.random().toString(36).slice(2, 8); input.id = input.id || id; return h('div', { class: 'field' }, h('label', { for: input.id, text: label }), input, help ? h('span', { class: 'help', text: help }) : null); }
function select(options, value, attrs) { const s = h('select', Object.assign({ class: 'input' }, attrs || {})); options.forEach(o => { const v = Array.isArray(o) ? o[0] : o, l = Array.isArray(o) ? o[1] : o; s.appendChild(h('option', { value: v, text: l, selected: String(v) === String(value == null ? '' : value) })); }); return s; }
function chips(options, value, onPick, multi) { const box = h('div', { class: 'chips', role: 'group' }); options.forEach(o => { const v = Array.isArray(o) ? o[0] : o, l = Array.isArray(o) ? o[1] : o; const b = h('button', { class: 'chip', type: 'button', 'aria-pressed': String(v === value), text: l, onclick: () => { if (!multi) box.querySelectorAll('.chip').forEach(x => x.setAttribute('aria-pressed', 'false')); b.setAttribute('aria-pressed', 'true'); onPick(v); } }); box.appendChild(b); }); return box; }
function seg(options, value, onPick) { const box = h('div', { class: 'seg', role: 'group' }); options.forEach(o => { const v = Array.isArray(o) ? o[0] : o, l = Array.isArray(o) ? o[1] : o; const b = h('button', { type: 'button', 'aria-pressed': String(v === value), text: l, onclick: () => { box.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', 'false')); b.setAttribute('aria-pressed', 'true'); onPick(v); } }); box.appendChild(b); }); return box; }
function areaTag(area) { return h('span', { class: 'tag ' + (AREA_CLASS[area] || ''), text: area }); }
function aiNote(e) { const m = { AI_LIMIT: 'AI limit aaj ke liye khatam. Request queue mein hai; limit reset hote hi chalega. Nothing was made up.', AI_DOWN: 'The AI service is not reachable right now. Nothing was made up. Try again in a while.', AI_NO_KEY: 'No working AI key is set. Add it in Settings > AI.', AI_CONFIG: e.message, AI_INVALID: 'The AI answer failed the checks and was thrown away. Nothing was changed.' }; return h('div', { class: 'banner warn', role: 'status' }, h('div', {}, h('div', { class: 'strong', text: 'System notice (not written by the AI)' }), h('div', { text: m[e.code] || e.message }))); }
function copyText(text) { (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject()).then(() => toast('Copied'), () => { const t = h('textarea', { value: text }); document.body.appendChild(t); t.select(); try { document.execCommand('copy'); toast('Copied'); } catch (e) { toast('Copy did not work. Select the text by hand.', null, true); } t.remove(); }); }
function download(name, text, type) { const a = h('a', { href: URL.createObjectURL(new Blob([text], { type: type || 'application/json' })), download: name }); document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500); }

/* ---------- fingerprint (WebAuthn) helpers. Phone only. ---------- */
const b64uEnc = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const b64uDec = s => { s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; return Uint8Array.from(atob(s), c => c.charCodeAt(0)); };
function fpSupported() { return !!(window.PublicKeyCredential && navigator.credentials && /Android/i.test(navigator.userAgent)); }
function fpOn() { return fpSupported() && LS.get('sa_fp', false) === true; }
async function fpAssert(challenge, credId) {
  const c = await navigator.credentials.get({ publicKey: { challenge: b64uDec(challenge), rpId: location.hostname, allowCredentials: [{ type: 'public-key', id: b64uDec(credId) }], userVerification: 'required', timeout: 60000 } });
  if (!c) throw { code: 'CANCELLED', message: 'Fingerprint cancelled.' };
  return { cred_id: b64uEnc(c.rawId), client_data: b64uEnc(c.response.clientDataJSON), authenticator_data: b64uEnc(c.response.authenticatorData), signature: b64uEnc(c.response.signature) };
}
/* purpose 'private' or 'check'. Resolves true when the fingerprint was accepted, false when the person should use the PIN. */
async function fpVerify(purpose) {
  if (!fpOn()) return false;
  try { const c = await api('passkey.challenge', { purpose }, { noRetry: true }); const a = await fpAssert(c.challenge, c.cred_id); await api('passkey.verify', Object.assign({ purpose }, a), { noRetry: true }); return true; }
  catch (e) { if (e.code === 'NO_PASSKEY') LS.set('sa_fp', false); if (e.name !== 'NotAllowedError' && e.code !== 'CANCELLED') toast((e.message || 'Fingerprint did not work.') + ' Use your PIN.', null, true); return false; }
}

/* ---------- lock, pairing, session ---------- */
function lockNow(msg) { S.session = ''; SS.del('sa_session'); S.data = null; sheetStack.slice().forEach(s => s.close()); renderLock(msg); }
function setTheme(t) { document.documentElement.setAttribute('data-theme', t); LS.set('sa_theme', t); const m = document.querySelector('meta[name=theme-color]'); if (m) m.setAttribute('content', t === 'light' ? '#F4F6FB' : '#0B132B'); }
function renderLock(msg) {
  const app = document.getElementById('app'), err = h('div', { class: 'err', role: 'alert', text: msg || '' });
  if (!apiOk()) { app.replaceChildren(h('div', { class: 'lock' }, h('div', { class: 'box' }, h('div', { class: 'logo', text: 'S' }), h('h1', { text: 'Saarthi' }), h('p', { class: 'muted', text: 'The app is installed, but it is not connected to your server yet. Paste the web app address into config.js (see the setup guide, step 6).' })))); return; }
  const pin = h('input', { class: 'input pin', type: 'password', inputmode: 'numeric', autocomplete: 'off', maxlength: 12, 'aria-label': 'PIN', placeholder: 'PIN' });
  const btn = h('button', { class: 'btn primary lg block', text: S.device ? 'Unlock' : 'Connect this device' });
  const code = S.device ? null : h('input', { class: 'input', autocomplete: 'off', autocapitalize: 'characters', maxlength: 12, 'aria-label': 'Pairing code', placeholder: 'Pairing code' });
  const go = async () => {
    if (btn.disabled) return; err.textContent = '';
    if (pin.value.length < 6) { err.textContent = 'Enter your PIN (6 digits or more).'; return; }
    btn.disabled = true; btn.replaceChildren(h('span', { class: 'spin' }), ' Checking');
    try {
      const d = S.device ? await post({ action: 'auth.unlock', args: { pin: pin.value }, device: S.device }) : await post({ action: 'auth.pair', args: { pin: pin.value, code: code.value.trim(), name: (/Android/i.test(navigator.userAgent) ? 'Android phone' : /Windows/i.test(navigator.userAgent) ? 'Windows browser' : 'Browser') + ' · ' + new Date().toLocaleDateString('en-IN') } });
      if (d.device) { S.device = d.device; LS.set('sa_device', d.device); }
      S.session = d.session; SS.set('sa_session', d.session); startApp();
    } catch (e) {
      if (e.code === 'NO_DEVICE') { S.device = ''; LS.del('sa_device'); renderLock('This device is no longer connected. Pair it again with a new code.'); return; }
      err.textContent = e.message || 'That did not work.'; btn.disabled = false; btn.textContent = S.device ? 'Unlock' : 'Connect this device'; pin.value = ''; pin.focus();
    }
  };
  pin.addEventListener('keydown', e => { if (e.key === 'Enter') go(); }); btn.addEventListener('click', go);
  const fpBtn = (S.device && fpOn()) ? h('button', { class: 'btn primary lg block', type: 'button' }, 'Unlock with fingerprint') : null;
  const fpGo = async () => {
    if (!fpBtn || fpBtn.disabled) return; err.textContent = ''; fpBtn.disabled = true;
    try {
      const c = await post({ action: 'auth.passkeyChallenge', device: S.device });
      const a = await fpAssert(c.challenge, c.cred_id);
      const d = await post({ action: 'auth.passkeyUnlock', args: a, device: S.device });
      S.session = d.session; SS.set('sa_session', d.session); startApp(); return;
    } catch (e) {
      if (e.code === 'NO_PASSKEY') { LS.set('sa_fp', false); fpBtn.remove(); err.textContent = 'Fingerprint unlock is off for this device. Use your PIN.'; }
      else if (e.code === 'NO_DEVICE') { S.device = ''; LS.del('sa_device'); renderLock('This device is no longer connected. Pair it again with a new code.'); return; }
      else if (e.name !== 'NotAllowedError' && e.code !== 'CANCELLED') err.textContent = (e.message || 'Fingerprint did not work.') + ' You can use your PIN.';
    }
    if (fpBtn) fpBtn.disabled = false;
  };
  if (fpBtn) fpBtn.addEventListener('click', fpGo);
  const draft = h('textarea', { class: 'input', placeholder: 'Type a thought to keep it. It is saved on this device and sent after you unlock.', 'aria-label': 'Quick draft' });
  const saveDraft = h('button', { class: 'btn soft block', text: 'Keep this draft', onclick: () => { const t = draft.value.trim(); if (!t) return; S.drafts.push({ id: 'c_' + rid(), text: t, at: Date.now() }); LS.set('sa_drafts', S.drafts); draft.value = ''; count.textContent = S.drafts.length + ' draft' + (S.drafts.length === 1 ? '' : 's') + ' waiting on this device'; } });
  const count = h('div', { class: 'xs muted', text: S.drafts.length ? S.drafts.length + ' draft' + (S.drafts.length === 1 ? '' : 's') + ' waiting on this device' : '' });
  app.replaceChildren(h('div', { class: 'lock' }, h('div', { class: 'box' }, h('div', { class: 'logo', text: 'S' }), h('h1', { text: 'Saarthi' }),
    !navigator.onLine ? h('div', { class: 'banner bad' }, 'No internet. You can keep a draft below; it stays on this device until you are back online.') : null,
    S.device ? null : h('p', { class: 'muted small', text: 'New device. Make a pairing code from your Sheet (Saarthi menu > Make a pairing code) or from Settings on a device that is already connected.' }),
    fpBtn, fpBtn ? h('div', { class: 'xs muted', text: 'or use your PIN' }) : null, code, pin, err, fpBtn ? btn.classList.remove('primary') || btn : btn, h('div', { class: 'col' }, draft, saveDraft, count))));
  if (fpBtn && navigator.onLine) setTimeout(fpGo, 300); else setTimeout(() => (code || pin).focus(), 50);
}
async function flushDrafts() {
  if (!S.drafts.length || flushDrafts.running || !S.session) return; flushDrafts.running = true;
  try { while (S.drafts.length) { const d = S.drafts[0]; await api('capture.parse', { id: d.id, text: d.text }, { timeout: 90000 }); S.drafts.shift(); LS.set('sa_drafts', S.drafts); } toast('Your offline drafts are in. Confirm them on Today.'); refresh(true); }
  catch (e) {} finally { flushDrafts.running = false; }
}
function startApp() {
  const c = LS.get('sa_cache', null);
  if (c && c.data && c.privacy === S.privacy) { S.data = c.data; S.stale = true; }
  render(); refresh();
  clearInterval(S.tick); S.tick = setInterval(() => { paintClock(); if (document.visibilityState === 'visible' && Date.now() - (S.lastRefresh || 0) > 5 * 60000 && !S.busy && !sheetStack.length) { S.lastRefresh = Date.now(); refresh(true); } }, 1000);
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') { S.hiddenAt = Date.now(); return; }
  const lim = ((S.data && S.data.settings && S.data.settings.auto_lock_min) || 5) * 60000;
  if (S.session && S.hiddenAt && Date.now() - S.hiddenAt > lim) { api('session.lock', {}).catch(() => {}); lockNow('Locked after ' + Math.round(lim / 60000) + ' minutes away.'); }
  else if (S.session && S.data) refresh(true);
});
window.addEventListener('online', () => { S.online = true; paintSync(); if (S.session) refresh(true); });
window.addEventListener('offline', () => { S.online = false; paintSync(); });
window.addEventListener('hashchange', () => { if (S.session && S.data) { S.route = (location.hash.replace(/^#\/?/, '') || 'today').split('?')[0]; render(); window.scrollTo(0, 0); } });
function go(route) { if (location.hash === '#/' + route) render(); else location.hash = '#/' + route; }

/* ---------- privacy mode: the server leaves Personal and Private data out, so it is not even in the browser ---------- */
async function togglePrivacy() {
  if (!S.privacy) { S.privacy = true; LS.set('sa_privacy', true); LS.del('sa_cache'); if (S.data) { S.data.privacy = true; const hideA = x => x.area !== 'Personal'; ['tasks', 'goals', 'projects', 'categories', 'routines', 'ideas', 'decisions'].forEach(k => { S.data[k] = (S.data[k] || []).filter(hideA); }); S.data.tasks = S.data.tasks.filter(t => !t.tag_private); S.data.messages = []; S.data.private_open = false; } S.dash.data = null; if (['personal', 'coach', 'reviews', 'noticed', 'notes'].includes(S.route)) go('today'); else render(); api('private.lock', {}).catch(() => {}); refresh(true); toast('Privacy mode is on. Personal and Private items are hidden.'); return; }
  let ok = await fpVerify('check'); let pin = null;
  if (!ok) { pin = await askPin('Turn Privacy mode off', 'Enter your PIN to show Personal and Private items again.'); if (!pin) return; }
  try { if (!ok) await api('pin.check', { pin }, { noRetry: true }); S.privacy = false; LS.set('sa_privacy', false); LS.del('sa_cache'); S.dash.data = null; await refresh(); toast('Privacy mode is off.'); } catch (e) { toast(e.message, null, true); }
}
async function unlockPrivate() { if (await fpVerify('private')) { await refresh(); return true; } const pin = await askPin('Show Private items', 'Private items stay open for 10 minutes on this device.'); if (!pin) return false; try { await api('private.unlock', { pin }, { noRetry: true }); await refresh(); return true; } catch (e) { toast(e.message, null, true); return false; } }

/* ---------- shell ---------- */
const NAV = [['today', 'Today', 'today'], ['business', 'Business', 'biz'], ['personal', 'Personal', 'per'], ['dash', 'Dashboard', 'dash'], ['more', 'More', 'more']];
const MORE = [['ideas', 'Idea Inbox', 'idea'], ['goals', 'Goals and projects', 'goal'], ['waiting', 'Waiting-on', 'wait'], ['decisions', 'Decision Log', 'log'], ['reviews', 'Reviews', 'review'], ['noticed', 'What the coach has noticed', 'notice'], ['coach', 'Coach chat', 'chat'], ['timeline', 'Day timeline', 'time'], ['notes', 'Notes', 'note'], ['search', 'Search', 'search'], ['bin', 'Recycle bin', 'bin'], ['settings', 'Settings', 'gear']];
const HIDDEN_IN_PRIVACY = { personal: 1, coach: 1, reviews: 1, noticed: 1 };
const TITLES = Object.fromEntries(NAV.concat(MORE).map(x => [x[0], x[1]]));
function render() {
  if (!S.session) { renderLock(); return; }
  const app = document.getElementById('app');
  if (!S.data) { app.replaceChildren(h('div', { class: 'shell' }, h('div', { class: 'content' }, h('div', { class: 'top' }, h('span', { class: 'title', text: 'Saarthi' })), h('div', { class: 'main' }, S.online ? [h('div', { class: 'skel' }), h('div', { class: 'skel' }), h('div', { class: 'skel' })] : h('div', { class: 'banner bad' }, 'No internet, and no saved copy on this device yet. Your drafts are kept. The app will load when you are back online.'))))); return; }
  const cur = S.route, top = NAV.some(n => n[0] === cur) ? cur : 'more';
  const navBtn = (n, cls) => (S.privacy && HIDDEN_IN_PRIVACY[n[0]]) ? null : h('button', { class: cls, 'aria-current': (cls === 'nv' ? cur === n[0] : top === n[0]) ? 'page' : null, onclick: () => go(n[0]) }, icon(n[2]), h('span', { text: n[1] }));
  const side = h('nav', { class: 'side', 'aria-label': 'Main' }, h('div', { class: 'brand' }, h('div', { class: 'logo', text: 'S' }), 'Saarthi'), NAV.slice(0, 4).map(n => navBtn(n, 'nv')), h('div', { class: 'sep' }), MORE.map(n => navBtn(n, 'nv')));
  const topBar = h('header', { class: 'top' },
    NAV.some(n => n[0] === cur) ? null : h('button', { class: 'btn ghost icon', 'aria-label': 'Back', onclick: () => go('more') }, icon('back')),
    h('span', { class: 'title grow clip', text: TITLES[cur] || 'Saarthi' }), h('span', { id: 'sync', class: 'sync', role: 'status' }),
    h('button', { class: 'btn ghost icon', 'aria-label': 'Search', title: 'Search ( / )', onclick: () => go('search') }, icon('search')),
    h('button', { class: 'btn ghost icon', 'aria-label': S.privacy ? 'Privacy mode is on. Turn off' : 'Turn Privacy mode on', 'aria-pressed': String(S.privacy), title: 'Privacy mode', onclick: togglePrivacy }, icon(S.privacy ? 'eyeoff' : 'eye')),
    h('button', { class: 'btn ghost icon', 'aria-label': 'Lock now', title: 'Lock', onclick: () => { api('session.lock', {}).catch(() => {}); lockNow(); } }, icon('lock')));
  const view = h('main', { class: 'main', id: 'view' });
  const cap = captureBar();
  const bottom = h('div', { class: 'bottom' }, cap, h('nav', { class: 'nav', 'aria-label': 'Sections' }, NAV.map(n => navBtn(n, '') || h('span'))));
  app.replaceChildren(h('div', { class: 'shell' }, side, h('div', { class: 'content' }, topBar, bottom, view)));
  paint(); paintSync();
}
function paint() {
  const view = document.getElementById('view'); if (!view) return;
  const fn = VIEWS[S.route] || VIEWS.today; view.replaceChildren(); let out;
  try { out = fn(); } catch (e) { out = [h('div', { class: 'banner bad' }, 'This screen could not be drawn. Pull to refresh or reopen the app.')]; if (window.console) console.error(e); }
  add(view, [S.data.settings.off_mode && S.data.settings.off_mode.active ? h('div', { class: 'banner info' }, 'Off mode is on until ' + fmtDay(S.data.settings.off_mode.until) + '. Business tasks and business nudges are hidden.') : null, S.privacy ? h('div', { class: 'banner' }, icon('eyeoff'), 'Privacy mode: Personal and Private items are hidden.') : null, out]);
  paintClock();
}
function captureBar() {
  const ta = h('textarea', { rows: 1, placeholder: 'Capture anything: task, idea, decision, note', 'aria-label': 'Capture', id: 'cap' });
  ta.value = LS.get('sa_draft_text', '');
  const fit = () => { ta.style.height = 'auto'; ta.style.height = Math.min(120, ta.scrollHeight) + 'px'; };
  ta.addEventListener('input', () => { LS.set('sa_draft_text', ta.value); fit(); });
  const send = () => { const t = ta.value.trim(); if (!t) { ta.focus(); return; } ta.value = ''; LS.del('sa_draft_text'); fit(); submitCapture(t); };
  ta.addEventListener('keydown', e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); send(); } });
  setTimeout(fit, 0);
  return h('div', { class: 'capture' }, ta, h('button', { class: 'btn primary icon', 'aria-label': 'Send capture', onclick: send }, icon('send')));
}
document.addEventListener('keydown', e => {
  if (!S.session || !S.data || sheetStack.length) return; const tag = (e.target.tagName || '').toLowerCase(); if (tag === 'input' || tag === 'textarea' || tag === 'select' || e.ctrlKey || e.metaKey || e.altKey) return;
  const map = { n: () => { const c = document.getElementById('cap'); if (c) c.focus(); }, '/': () => go('search'), t: () => go('today'), b: () => go('business'), p: () => { if (!S.privacy) go('personal'); }, d: () => go('dash'), i: () => go('ideas'), '?': () => sheet('Keyboard shortcuts', s => s.fill(h('dl', { class: 'kv' }, [['N', 'Capture'], ['/', 'Search'], ['T', 'Today'], ['B', 'Business'], ['P', 'Personal'], ['D', 'Dashboard'], ['I', 'Idea Inbox'], ['Ctrl + Enter', 'Send capture'], ['Esc', 'Close a panel']].map(x => [h('dt', { text: x[0] }), h('dd', { text: x[1] })])))) };
  if (map[e.key]) { e.preventDefault(); map[e.key](); }
});
const VIEWS = {};
window.addEventListener('DOMContentLoaded', () => {
  setTheme(LS.get('sa_theme', 'dark'));
  S.route = (location.hash.replace(/^#\/?/, '') || 'today').split('?')[0];
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').then(reg => { reg.addEventListener('updatefound', () => { const w = reg.installing; if (w) w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) toast('A new version is ready.', { label: 'Reload', run: () => location.reload() }); }); }); }).catch(() => {});
  if (S.session && S.device) startApp(); else renderLock();
});

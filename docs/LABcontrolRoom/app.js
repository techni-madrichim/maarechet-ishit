/* Lab control app — views, data layer and 3D model. Plain script, no build step. */
{
const B = window.BUILDING, C = window.CONFIG;
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const LAB = Object.fromEntries(B.LABS.map(l => [l.id, l]));
const MIN = 60000;
const fmtT = t => new Date(t).toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' });
const fmtD = t => new Date(t).toLocaleDateString('he-IL', { day: 'numeric', month: 'numeric' });
const fmtDT = t => { const d = new Date(t), n = new Date(); return (d.toDateString() === n.toDateString() ? 'היום' : fmtD(t)) + ' ' + fmtT(t); };
const dur = ms => { const m = Math.round(ms / MIN); return m < 60 ? m + ' דק\'' : Math.floor(m / 60) + ':' + String(m % 60).padStart(2, '0') + ' ש\''; };
const ls = { get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} } };
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
let toastT;
const toast = m => { const t = $('toast'); t.textContent = m; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 2600); };

/* ---------- icons ---------- */
const P = {
  bot: '<rect x="5" y="8" width="14" height="11" rx="3"/><path d="M12 4v4M9 13h.01M15 13h.01M9 16h6M3 12v3M21 12v3"/>',
  air: '<path d="M3 8h11a3 3 0 1 0-3-3M3 12h16a3 3 0 1 1-3 3M3 16h8"/>',
  drone: '<circle cx="5" cy="5" r="2.5"/><circle cx="19" cy="5" r="2.5"/><circle cx="5" cy="19" r="2.5"/><circle cx="19" cy="19" r="2.5"/><rect x="9" y="9" width="6" height="6" rx="1.5"/><path d="M7 7l2 2M17 7l-2 2M7 17l2-2M17 17l-2-2"/>',
  drop: '<path d="M12 3s6 7 6 11a6 6 0 0 1-12 0c0-4 6-11 6-11z"/><path d="M9 15a3 3 0 0 0 3 3"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1"/>',
  atom: '<circle cx="12" cy="12" r="1.5"/><ellipse cx="12" cy="12" rx="9" ry="3.6"/><ellipse cx="12" cy="12" rx="9" ry="3.6" transform="rotate(60 12 12)"/><ellipse cx="12" cy="12" rx="9" ry="3.6" transform="rotate(120 12 12)"/>',
  pc: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>',
  bolt: '<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>',
  dial: '<circle cx="12" cy="12" r="9"/><path d="M12 12l4-4M7 16h.01M12 7v.01M17 16h.01"/>',
  chip: '<rect x="7" y="7" width="10" height="10" rx="1.5"/><path d="M10 3v4M14 3v4M10 17v4M14 17v4M3 10h4M3 14h4M17 10h4M17 14h4"/>',
  spark: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5L18 18M6 18l2.5-2.5M15.5 8.5L18 6"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  warn: '<path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18h.01"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  open: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 7.5-2"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  arrow: '<path d="M9 6l6 6-6 6"/>'
};
const ic = (n, s = 24) => `<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${P[n] || ''}</svg>`;
const typeIc = l => ic(B.TYPES[l.type].icon);

/* ---------- data layer ---------- */
const MODE = (window.google && google.script && google.script.run) ? 'gas' : (C.API_URL ? 'remote' : 'demo');
const DEMO_KEY = 'labctl.demo.v1';

const demo = {
  db() {
    let d = ls.get(DEMO_KEY, null);
    if (!d) { d = demo.seed(); ls.set(DEMO_KEY, d); }
    return d;
  },
  save(d) { ls.set(DEMO_KEY, d); },
  seed() {
    const n = Date.now(), s = [], f = [];
    const add = (labId, ago, len, by, cls, comp, closed, okIn = true, okOut = true) => {
      const o = { id: uid(), labId, openedAt: n - ago * MIN, openedBy: by, cls, companions: comp, plannedEnd: n - ago * MIN + len * MIN, openOk: okIn, openNote: '' };
      if (closed) Object.assign(o, { closedAt: n - (ago - len + 3) * MIN, closedBy: by, closeOk: okOut, checklist: C.CHECKLIST.length });
      s.push(o); return o;
    };
    add('221', 38, 90, 'יוסי לוי', "י'2", ['רונית שגיא'], false);
    add('208', 125, 90, 'מאיר אזולאי', "י\"א1", [], false);
    add('219', 30, 135, 'דנה כהן', "ט'1", ['עומר ביטון', 'שירן מזרחי'], false);
    add('203', 300, 90, 'רונית שגיא', "י\"ב3", [], true, true, false);
    add('217', 1500, 90, 'יוסי לוי', "י'1", [], true);
    add('202', 1560, 135, 'דנה כהן', "י\"א2", ['מאיר אזולאי'], true);
    add('206', 1700, 90, 'עומר ביטון', "ט'3", [], true);
    f.push({ id: uid(), labId: '203', at: n - 210 * MIN, by: 'רונית שגיא', phase: 'close', category: 'ציוד מעבדה', severity: 'בינונית', text: 'ספק כוח בעמדה 4 לא נדלק', status: 'open' });
    f.push({ id: uid(), labId: '210', at: n - 2000 * MIN, by: 'דנה כהן', phase: 'adhoc', category: 'מחשבים ומקרן', severity: 'חמורה, מונעת שימוש', text: 'המקרן לא מציג תמונה', status: 'open' });
    f.push({ id: uid(), labId: '217', at: n - 3000 * MIN, by: 'יוסי לוי', phase: 'open', category: 'מיזוג', severity: 'קלה', text: 'המזגן מטפטף ליד היציע', status: 'fixed', fixedAt: n - 1400 * MIN, fixedBy: 'אב הבית' });
    return { sessions: s, faults: f, instructors: ['דנה כהן', 'יוסי לוי', 'מאיר אזולאי', 'רונית שגיא', 'עומר ביטון', 'שירן מזרחי'], sample: true };
  },
  getState() { const d = demo.db(); return { sessions: d.sessions, faults: d.faults, instructors: d.instructors, now: Date.now(), sample: d.sample }; },
  openLab(p) {
    const d = demo.db();
    const cur = d.sessions.find(s => s.labId === p.labId && !s.closedAt);
    if (cur) throw new Error('המעבדה כבר פתוחה על שם ' + cur.openedBy);
    const s = { id: uid(), labId: p.labId, openedAt: Date.now(), openedBy: p.name, email: p.email || '', cls: p.cls, companions: p.companions || [], plannedEnd: p.plannedEnd, openOk: p.ok, openNote: p.ok ? '' : p.fault.text };
    d.sessions.push(s);
    if (!p.ok) d.faults.push({ id: uid(), labId: p.labId, sessionId: s.id, at: Date.now(), by: p.name, phase: 'open', ...p.fault, status: 'open' });
    if (p.name && !d.instructors.includes(p.name)) d.instructors.push(p.name);
    demo.save(d); return s;
  },
  closeLab(p) {
    const d = demo.db();
    const s = d.sessions.find(x => x.id === p.sessionId);
    if (!s || s.closedAt) throw new Error('המעבדה כבר נסגרה');
    Object.assign(s, { closedAt: Date.now(), closedBy: p.name, closeOk: p.ok, checklist: p.checklist, closeNote: p.ok ? '' : p.fault.text });
    if (!p.ok) d.faults.push({ id: uid(), labId: s.labId, sessionId: s.id, at: Date.now(), by: p.name, phase: 'close', ...p.fault, status: 'open' });
    demo.save(d); return s;
  },
  reportFault(p) {
    const d = demo.db();
    const f = { id: uid(), labId: p.labId, at: Date.now(), by: p.name, phase: 'adhoc', ...p.fault, status: 'open' };
    d.faults.push(f); demo.save(d); return f;
  },
  resolveFault(p) {
    const d = demo.db();
    const f = d.faults.find(x => x.id === p.id);
    if (f) Object.assign(f, { status: 'fixed', fixedAt: Date.now(), fixedBy: p.name, fixNote: p.note || '' });
    demo.save(d); return f;
  }
};

const api = (fn, payload = {}) => {
  if (MODE === 'demo') return new Promise((res, rej) => { try { res(demo[fn](payload)); } catch (e) { rej(e); } });
  if (MODE === 'gas') return new Promise((res, rej) => google.script.run.withSuccessHandler(r => r && r.error ? rej(new Error(r.error)) : res(r)).withFailureHandler(rej).api(fn, payload));
  return fetch(C.API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ fn, payload }) })
    .then(r => r.json()).then(r => { if (r.error) throw new Error(r.error); return r; });
};

/* ---------- state ---------- */
let S = { sessions: [], faults: [], instructors: [], now: Date.now() };
const me = () => ls.get('labctl.me', { name: '', email: '' });
const mine = () => ls.get('labctl.mine', []);

function labStatus(id) {
  const now = Date.now();
  const open = S.sessions.find(s => s.labId === id && !s.closedAt);
  const faults = S.faults.filter(f => f.labId === id && f.status !== 'fixed');
  const late = open && now > open.plannedEnd + C.LATE_GRACE_MIN * MIN;
  const st = late ? 'late' : open ? 'use' : faults.length ? 'bad' : 'ok';
  return { st, open, faults, late };
}
const ST_TXT = { ok: 'פנויה ותקינה', use: 'בשימוש', bad: 'יש תקלה פתוחה', late: 'לא נסגרה בזמן' };
const ST_COL = { ok: 0x2fb36d, use: 0x3d6bf5, bad: 0xe5484d, late: 0xf0a020 };
const isMine = s => s && (mine().includes(s.id) || (me().name && s.openedBy === me().name));

async function refresh() {
  try {
    S = await api('getState');
    $('mode').textContent = MODE === 'demo' ? 'נתוני דוגמה' : 'מחובר';
  } catch (e) {
    $('mode').textContent = 'אין חיבור';
    toast('לא הצלחתי לטעון נתונים: ' + e.message);
  }
  renderAll();
}

/* ---------- router ---------- */
let view = 'building', curLab = null;
function route() {
  const h = location.hash.slice(1);
  let v = h || 'building';
  if (v.startsWith('lab-') && LAB[v.slice(4)]) { curLab = v.slice(4); v = 'lab'; }
  else if (!['building', 'labs', 'reports', 'qr'].includes(v)) v = 'building';
  view = v;
  document.querySelectorAll('.view').forEach(e => e.classList.toggle('on', e.id === 'v-' + v));
  document.querySelectorAll('#tabs a').forEach(a => a.classList.toggle('on', a.dataset.v === v || (v === 'lab' && a.dataset.v === 'labs')));
  renderView();
  if (v === 'building') M.start(); else M.stop();
  window.scrollTo(0, 0);
}
const go = h => { if (location.hash === '#' + h) route(); else location.hash = h; };

function renderAll() { renderMine(); renderView(); M.paint(); }
function renderView() {
  if (view === 'building') renderKpis($('kpis'));
  if (view === 'labs') renderList();
  if (view === 'lab') renderLab();
  if (view === 'reports') renderReports();
  if (view === 'qr') renderQR();
}

/* ---------- my-open-lab banner + reminder ---------- */
function renderMine() {
  const el = $('mine');
  const open = S.sessions.filter(s => !s.closedAt && isMine(s));
  if (!open.length) { el.className = 'mine'; el.innerHTML = ''; return; }
  const s = open[0], l = LAB[s.labId], late = Date.now() > s.plannedEnd;
  el.className = 'mine on' + (late ? ' late' : '');
  el.innerHTML = `${ic(late ? 'warn' : 'open', 22)}<div class="sp"><b>${esc(l.name)} ${esc(l.id)} פתוחה על שמך</b><div style="font-size:13.5px;color:var(--mute)">${late ? 'שעת הסיום ' + fmtT(s.plannedEnd) + ' עברה. נשאר למלא דוח סגירה.' : 'דוח סגירה עד ' + fmtT(s.plannedEnd)}</div></div><button class="ghost" id="mine-close">סגירת מעבדה</button>`;
  $('mine-close').onclick = () => openClose(s.labId);
}
const notified = new Set();
function remind() {
  renderMine();
  const now = Date.now();
  S.sessions.filter(s => !s.closedAt && isMine(s) && now > s.plannedEnd && !notified.has(s.id)).forEach(s => {
    notified.add(s.id);
    const l = LAB[s.labId];
    try { if ('Notification' in window && Notification.permission === 'granted') new Notification('תזכורת: דוח סגירת מעבדה', { body: `${l.name} ${l.id} עדיין פתוחה על שמך. נא למלא דוח סגירה.`, tag: s.id }); } catch {}
    toast(`תזכורת: ${l.name} ${l.id} עדיין פתוחה על שמך`);
  });
}

/* ---------- KPIs ---------- */
function stats() {
  const st = B.LABS.map(l => labStatus(l.id).st);
  const today = new Date().toDateString();
  return {
    use: st.filter(x => x === 'use' || x === 'late').length,
    free: st.filter(x => x === 'ok').length,
    faults: S.faults.filter(f => f.status !== 'fixed').length,
    late: st.filter(x => x === 'late').length,
    today: S.sessions.filter(s => new Date(s.openedAt).toDateString() === today).length
  };
}
function renderKpis(el) {
  const k = stats();
  el.innerHTML = [['use', k.use, 'מעבדות בשימוש עכשיו'], ['ok', k.free, 'פנויות ותקינות'], ['bad', k.faults, 'תקלות פתוחות'], ['warn', k.late, 'לא נסגרו בזמן']]
    .map(([c, n, t]) => `<div class="kpi ${c}"><b>${n}</b><span>${t}</span></div>`).join('');
}

/* ---------- lab list ---------- */
let filter = 'all';
const FILTERS = [['all', 'הכל'], ['free', 'פנויות'], ['use', 'בשימוש'], ['bad', 'עם תקלה'], ['tall', 'מעבדות גבוהות'], ['computers', 'כיתות מחשבים']];
function labCard(l) {
  const s = labStatus(l.id);
  const sub = s.open ? `${esc(s.open.openedBy)} · ${esc(s.open.cls)} · מ־${fmtT(s.open.openedAt)}` : (s.faults.length ? esc(s.faults[0].text) : B.TYPES[l.type].label);
  return `<a class="lab" href="#lab-${l.id}"><div class="ico">${typeIc(l)}</div><div class="t"><span class="num">חדר ${l.id}</span><h3>${esc(l.name)}</h3><p>${sub}</p></div><span class="pill ${s.st === 'ok' ? '' : s.st}">${ST_TXT[s.st]}</span></a>`;
}
function renderList() {
  $('filters').innerHTML = FILTERS.map(([k, t]) => `<button class="chip ${filter === k ? 'on' : ''}" data-f="${k}">${t}</button>`).join('');
  const q = $('q').value.trim();
  const ok = l => {
    const s = labStatus(l.id).st;
    if (filter === 'free' && s !== 'ok') return false;
    if (filter === 'use' && !(s === 'use' || s === 'late')) return false;
    if (filter === 'bad' && !labStatus(l.id).faults.length) return false;
    if (filter === 'tall' && !l.tall) return false;
    if (filter === 'computers' && l.type !== 'computers') return false;
    return !q || l.id.includes(q) || l.name.includes(q) || B.TYPES[l.type].label.includes(q);
  };
  const groups = [['מעבדות גבוהות עם יציע', l => l.tall], ['מעבדות הנדסה ומדעים', l => !l.tall && !['computers', 'learning'].includes(l.type)], ['כיתות מחשבים', l => l.type === 'computers'], ['מרחבי למידה מתקדמת', l => l.type === 'learning']];
  const html = groups.map(([t, fn]) => { const ls_ = B.LABS.filter(l => fn(l) && ok(l)); return ls_.length ? `<div class="grp">${t}</div><div class="labs">${ls_.map(labCard).join('')}</div>` : ''; }).join('');
  $('list').innerHTML = html || '<p class="empty">לא נמצאה מעבדה מתאימה.</p>';
}

/* ---------- mini plan ---------- */
function planSVG(hi) {
  const pts = p => p.map(([x, y]) => x.toFixed(0) + ',' + y.toFixed(0)).join(' ');
  const fl = B.FLOORS.map(f => `<polygon points="${pts(f.poly)}" fill="${f.kind === 'entry' ? '#c9d3ee' : '#e3e8f6'}"/>`).join('');
  const sv = B.SERVICE.map(s => `<polygon points="${pts(s.poly)}" fill="#cfd4de" stroke="#fff" stroke-width="6"/>`).join('');
  const lb = B.LABS.map(l => {
    const c = l.poly.reduce((a, [x, y]) => [a[0] + x / l.poly.length, a[1] + y / l.poly.length], [0, 0]);
    const on = l.id === hi;
    return `<polygon points="${pts(l.poly)}" fill="${on ? '#1240e0' : '#ffffff'}" stroke="#9fb0e6" stroke-width="6"/><text x="${c[0]}" y="${c[1] + 14}" font-size="${on ? 52 : 38}" font-weight="700" text-anchor="middle" fill="${on ? '#fff' : '#6a78a0'}" font-family="Rubik,sans-serif">${l.id}</text>`;
  }).join('');
  return `<svg viewBox="730 320 2930 945" role="img" aria-label="מיקום המעבדה במבנה">${fl}${sv}${lb}</svg>`;
}

/* ---------- lab page ---------- */
function renderLab() {
  const l = LAB[curLab]; if (!l) return;
  const s = labStatus(l.id);
  const hist = S.sessions.filter(x => x.labId === l.id).sort((a, b) => b.openedAt - a.openedAt).slice(0, 8);
  let stateTxt = ST_TXT[s.st], stateSub = '', action = '';
  if (s.open) {
    stateSub = `נפתחה ע"י ${esc(s.open.openedBy)} ב־${fmtT(s.open.openedAt)} · כיתה ${esc(s.open.cls)}${s.open.companions?.length ? ' · מלווים: ' + esc(s.open.companions.join(', ')) : ''} · סיום מתוכנן ${fmtT(s.open.plannedEnd)}`;
    action = `<button class="big close" id="act">${ic('lock')} ${isMine(s.open) ? 'סיום שיעור וסגירת מעבדה' : 'סגירת המעבדה'}</button>`;
  } else {
    stateSub = s.faults.length ? `${s.faults.length} תקלות פתוחות. אפשר לפתוח את המעבדה ולאשר שראית אותן.` : 'אפשר לפתוח את המעבדה לשיעור.';
    action = `<button class="big" id="act">${ic('open')} פתיחת מעבדה לשיעור</button>`;
  }
  $('v-lab').innerHTML = `
  <a class="back" href="#labs">${ic('arrow', 18)} כל המעבדות</a>
  <div class="two">
    <div>
      <div class="hero">
        <div class="hd"><div class="ico">${typeIc(l)}</div><div><span class="num">חדר ${l.id}</span><h2>${esc(l.name)}</h2>${l.tall ? '<div class="meta">מעבדה בגובה כפול, עם יציע</div>' : ''}</div></div>
        <div class="plan">${planSVG(l.id)}</div>
      </div>
      <div class="state ${s.st === 'ok' ? '' : s.st}"><div class="dot">${ic(s.st === 'ok' ? 'check' : s.st === 'bad' || s.st === 'late' ? 'warn' : 'user')}</div><div><b>${stateTxt}</b><span>${stateSub}</span></div></div>
      ${action}
      <div class="acts"><button class="ghost" id="rep" style="flex:1">${'דיווח על תקלה בלי לפתוח'}</button><button class="ghost" id="to3d" style="flex:1">הצג במודל</button></div>
    </div>
    <div>
      <div class="sec"><h3>תקלות פתוחות</h3>${s.faults.length ? s.faults.map(faultRow).join('') : '<p class="empty">אין תקלות פתוחות במעבדה.</p>'}</div>
      <div class="sec"><h3>שיעורים אחרונים</h3>${hist.length ? hist.map(h => `<div class="row"><div class="t"><b>${esc(h.openedBy)}</b> · ${esc(h.cls)}<p>${fmtDT(h.openedAt)}${h.closedAt ? ' עד ' + fmtT(h.closedAt) : ''}${h.companions?.length ? ' · מלווים: ' + esc(h.companions.join(', ')) : ''}</p></div>${sessBadge(h)}</div>`).join('') : '<p class="empty">עוד לא נרשמו שיעורים.</p>'}</div>
    </div>
  </div>`;
  $('act').onclick = () => s.open ? openClose(l.id) : openOpen(l.id);
  $('rep').onclick = () => openFault(l.id);
  $('to3d').onclick = () => { go('building'); setTimeout(() => M.select(l.id, true), 60); };
  $('v-lab').querySelectorAll('[data-fix]').forEach(b => b.onclick = () => openResolve(b.dataset.fix));
}
function faultRow(f) {
  return `<div class="row"><div class="t"><b>${esc(f.text)}</b><p>${esc(f.category)} · ${esc(f.severity)} · דווח ע"י ${esc(f.by)} ${fmtDT(f.at)}${f.phase === 'close' ? ' בסגירה' : f.phase === 'open' ? ' בפתיחה' : ''}</p></div><button class="ghost" data-fix="${esc(f.id)}">טופל</button></div>`;
}
function sessBadge(h) {
  if (!h.closedAt) return Date.now() > h.plannedEnd + C.LATE_GRACE_MIN * MIN ? '<span class="badge late">לא נסגרה</span>' : '<span class="badge use">פתוחה</span>';
  return h.closeOk && h.openOk ? '<span class="badge">תקינה</span>' : '<span class="badge bad">דווחה תקלה</span>';
}

/* ---------- sheets (forms) ---------- */
let draft = null; // {kind, labId, data}
const veil = $('veil'), sheet = $('sheet');
function showSheet(html) { sheet.innerHTML = html; veil.classList.add('on'); sheet.scrollTop = 0; }
function hideSheet() { veil.classList.remove('on'); draft = null; snap(); }
veil.addEventListener('click', e => { if (e.target === veil) hideSheet(); });
addEventListener('keydown', e => { if (e.key === 'Escape' && veil.classList.contains('on')) hideSheet(); });

const faultFields = (pfx) => `
  <div class="faultbox" id="${pfx}-fbox" hidden>
    <div class="f"><label for="${pfx}-cat">סוג התקלה</label><select id="${pfx}-cat">${C.FAULT_CATEGORIES.map(c => `<option>${c}</option>`).join('')}</select></div>
    <div class="f"><span class="lb">חומרה</span><div class="chips" id="${pfx}-sev">${C.SEVERITIES.map((s, i) => `<button type="button" class="chip ${i === 1 ? 'on' : ''}" data-v="${s}">${s}</button>`).join('')}</div></div>
    <div class="f"><label for="${pfx}-txt">מה קרה? מה תקול או שבור?</label><textarea id="${pfx}-txt" placeholder="למשל: ספק הכוח בעמדה 4 לא נדלק"></textarea></div>
  </div>`;
const okBad = (pfx, okTxt, badTxt) => `<div class="opt" id="${pfx}-ok"><button type="button" class="ok" data-v="1">${ic('check')}${okTxt}</button><button type="button" class="bad" data-v="0">${ic('warn')}${badTxt}</button></div>`;
function wireOkBad(pfx) {
  const box = $(pfx + '-ok');
  box.querySelectorAll('button').forEach(b => b.onclick = () => { box.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); box.dataset.v = b.dataset.v; $(pfx + '-fbox').hidden = b.dataset.v !== '0'; collect(); });
  const sev = $(pfx + '-sev');
  sev.querySelectorAll('button').forEach(b => b.onclick = () => { sev.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); collect(); });
}
const readFault = pfx => ({ category: $(pfx + '-cat').value, severity: $(pfx + '-sev').querySelector('.on')?.dataset.v || C.SEVERITIES[1], text: $(pfx + '-txt').value.trim() });
const nameList = () => `<datalist id="dl-names">${[...new Set(S.instructors || [])].map(n => `<option value="${esc(n)}">`).join('')}</datalist>`;
const fullName = n => n.trim().split(/\s+/).length >= 2;
// "HH:MM" -> the next moment with that clock time (today, or after midnight tomorrow); null if missing or over 12 hours away
function endFrom(hhmm, now) {
  const m = /^(\d{1,2}):(\d{2})/.exec(hhmm || ''); if (!m) return null;
  const d = new Date(now); d.setHours(+m[1], +m[2], 0, 0);
  if (d.getTime() <= now) d.setDate(d.getDate() + 1);
  return d.getTime() - now > 12 * 60 * MIN ? null : d.getTime();
}

function openOpen(labId) {
  const l = LAB[labId], m = me(), s = labStatus(labId);
  if (s.open) return openClose(labId);
  draft = { kind: 'open', labId };
  showSheet(`
  <h2>פתיחת ${esc(l.name)} ${l.id}</h2>
  <p class="sub">ממלאים בכניסה לשיעור. בסיום תגיע אליך תזכורת למלא דוח סגירה.</p>
  ${s.faults.length ? `<div class="note">במעבדה ${s.faults.length} תקלות פתוחות: ${esc(s.faults.map(f => f.text).join(' · '))}</div>` : ''}
  <form id="frm" novalidate>
    <div class="f"><label for="o-name">שם מלא של המדריך</label><input type="text" id="o-name" list="dl-names" autocomplete="name" value="${esc(m.name)}" placeholder="שם פרטי ושם משפחה">${nameList()}</div>
    <div class="f"><label for="o-cls">כיתה שנכנסת למעבדה</label><input type="text" id="o-cls" list="dl-cls" placeholder="למשל י'2"><datalist id="dl-cls">${C.CLASSES.map(c => `<option value="${esc(c)}">`).join('')}</datalist></div>
    <div class="f"><label for="o-comp">מדריכים מלווים</label><div class="inl"><input type="text" id="o-comp" list="dl-names" placeholder="שם מלא ולחיצה על הוספה"><button type="button" class="ghost" id="o-add">הוספה</button></div><div class="tokens" id="o-toks"></div></div>
    <div class="f"><span class="lb">משך השיעור</span><div class="chips" id="o-len">${C.LESSON_MINUTES.map(n => `<button type="button" class="chip ${n === C.DEFAULT_MINUTES ? 'on' : ''}" data-v="${n}">${n} דק'</button>`).join('')}<input type="time" id="o-end" aria-label="שעת סיום" style="width:auto;min-height:40px;border:1px solid var(--line);border-radius:99px;padding:6px 12px;background:var(--bg)"></div></div>
    <div class="f"><label for="o-mail">מייל לתזכורת סגירה (לא חובה)</label><input type="email" id="o-mail" autocomplete="email" value="${esc(m.email)}" placeholder="name@example.com"></div>
    <div class="f"><span class="lb">מצב המעבדה בכניסה</span>${okBad('o', 'המעבדה תקינה', 'יש תקלה')}</div>
    ${faultFields('o')}
    <div class="err" id="o-err"></div>
    <div class="acts"><button type="button" class="ghost" id="cx">ביטול</button><button class="big" id="go">${ic('open')} פתיחה</button></div>
  </form>`);
  const comps = [];
  const drawToks = () => { $('o-toks').innerHTML = comps.map((c, i) => `<span class="token">${esc(c)}<button type="button" aria-label="הסרה" data-i="${i}">×</button></span>`).join(''); $('o-toks').querySelectorAll('button').forEach(b => b.onclick = () => { comps.splice(+b.dataset.i, 1); drawToks(); collect(); }); };
  const addComp = () => { const v = $('o-comp').value.trim(); if (v && !comps.includes(v)) comps.push(v); $('o-comp').value = ''; drawToks(); collect(); };
  $('o-add').onclick = addComp;
  $('o-comp').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); addComp(); } });
  const setEnd = mins => { const d = new Date(Date.now() + mins * MIN); $('o-end').value = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
  setEnd(C.DEFAULT_MINUTES);
  $('o-len').querySelectorAll('.chip').forEach(b => b.onclick = () => { $('o-len').querySelectorAll('.chip').forEach(x => x.classList.toggle('on', x === b)); setEnd(+b.dataset.v); collect(); });
  $('o-end').oninput = () => $('o-len').querySelectorAll('.chip').forEach(x => x.classList.remove('on'));
  wireOkBad('o');
  sheet._comps = comps; sheet._drawToks = drawToks;
  $('cx').onclick = hideSheet;
  $('frm').onsubmit = async e => {
    e.preventDefault();
    const name = $('o-name').value.trim(), cls = $('o-cls').value.trim(), okv = $('o-ok').dataset.v, err = $('o-err');
    if (!fullName(name)) return err.textContent = 'נא למלא שם מלא: שם פרטי ושם משפחה.';
    if (!cls) return err.textContent = 'נא לבחור או לכתוב את הכיתה.';
    if (okv === undefined) return err.textContent = 'נא לסמן אם המעבדה תקינה או שיש תקלה.';
    const fault = readFault('o');
    if (okv === '0' && fault.text.length < 3) return err.textContent = 'נא לתאר בקצרה מה התקלה.';
    const end = endFrom($('o-end').value, Date.now());
    if (!end) return err.textContent = 'נא לבחור שעת סיום, עד 12 שעות מעכשיו.';
    if ($('o-comp').value.trim()) addComp();
    err.textContent = ''; $('go').disabled = true;
    try {
      const s = await api('openLab', { labId, name, email: $('o-mail').value.trim(), cls, companions: comps.slice(), plannedEnd: end.getTime(), ok: okv === '1', fault });
      ls.set('labctl.me', { name, email: $('o-mail').value.trim() });
      ls.set('labctl.mine', [...mine().filter(id => S.sessions.some(x => x.id === id && !x.closedAt)), s.id]);
      draft = null; snap();
      await refresh();
      openedDone(s);
    } catch (x) { err.textContent = x.message; $('go').disabled = false; }
  };
  sheet.addEventListener('input', collect);
}

function pushBlock(name) {
  const ps = window.PUSH ? PUSH.state() : 'unsupported';
  if (ps === 'on') return '<div class="note" style="background:var(--okbg)">הודעות פוש פעילות במכשיר הזה. התזכורת תקפוץ בטלפון.</div>';
  if (ps === 'install') return `<div class="note"><b>כדי לקבל תזכורת כהודעה בטלפון:</b><ol class="steps"><li>בספארי, לוחצים על כפתור השיתוף (ריבוע עם חץ).</li><li>בוחרים "הוספה למסך הבית".</li><li>פותחים את "בקרת מעבדות" מהמסך הראשי ומפעילים הודעות.</li></ol></div>`;
  if (ps === 'denied') return '<div class="note">ההודעות חסומות במכשיר הזה. אפשר להפעיל אותן בהגדרות הטלפון, תחת הודעות.</div>';
  if (ps === 'off') return `<button class="ghost" id="push-on" style="width:100%;margin-bottom:10px">${ic('clock', 20)} הפעלת הודעות פוש לתזכורות</button><div class="err" id="push-err"></div>`;
  return '';
}
function wirePush(name, after) {
  const b = $('push-on'); if (!b) return;
  b.onclick = async () => {
    b.disabled = true; $('push-err').textContent = '';
    try { await PUSH.enable(api, name); toast('הודעות פוש הופעלו'); bellDot(); after && after(); }
    catch (x) { $('push-err').textContent = x.message; b.disabled = false; }
  };
}
function bellDot() { const d = $('bell-dot'); if (d && window.PUSH) d.classList.toggle('on', ['off', 'install'].includes(PUSH.state())); }
function openPush() {
  const m = me(), ps = window.PUSH ? PUSH.state() : 'unsupported';
  showSheet(`<h2>הודעות פוש</h2><p class="sub">מי שפותח מעבדה מקבל הודעה בטלפון כששעת הסיום עוברת, כדי למלא דוח סגירה.</p>
  ${ps === 'off' ? `<div class="f"><label for="p-name">השם המלא שלך, כמו בדוח הפתיחה</label><input type="text" id="p-name" value="${esc(m.name)}" autocomplete="name"></div>` : ''}
  ${ps === 'unsupported' ? '<div class="note">הדפדפן הזה לא תומך בהודעות פוש. באייפון צריך iOS 16.4 ומעלה, ולפתוח את האפליקציה מהמסך הראשי.</div>' : pushBlock(m.name)}
  <button class="big" id="ok" style="margin-top:6px">סגירה</button>`);
  $('ok').onclick = hideSheet;
  const b = $('push-on');
  if (b) b.onclick = async () => {
    const name = ($('p-name')?.value || '').trim();
    if (!fullName(name)) return $('push-err').textContent = 'נא למלא שם מלא: שם פרטי ושם משפחה.';
    b.disabled = true; $('push-err').textContent = '';
    try { await PUSH.enable(api, name); ls.set('labctl.me', { ...me(), name }); toast('הודעות פוש הופעלו'); bellDot(); openPush(); }
    catch (x) { $('push-err').textContent = x.message; b.disabled = false; }
  };
}

function openedDone(s) {
  const l = LAB[s.labId];
  if (window.PUSH) PUSH.syncName(api, s.openedBy);
  showSheet(`<div class="done"><div class="dot">${ic('check')}</div><h2>${esc(l.name)} ${l.id} פתוחה</h2>
  <p class="sub">הפתיחה נרשמה על שמך. בסיום השיעור, ${fmtT(s.plannedEnd)}, נזכיר לך למלא דוח סגירה.${s.email ? ' התזכורת תישלח גם למייל ' + esc(s.email) + '.' : ''}</p></div>
  ${pushBlock(s.openedBy)}
  ${MODE !== 'demo' ? '<button class="ghost" id="ics" style="width:100%;margin-bottom:10px">הוספת תזכורת ליומן בטלפון</button>' : ''}
  <button class="big" id="ok">סיום</button>`);
  $('ok').onclick = () => { hideSheet(); go('lab-' + s.labId); };
  wirePush(s.openedBy, () => openedDone(s));
  if ($('ics')) $('ics').onclick = () => {
    const t = d => new Date(d).toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
    const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//labctl//he', 'BEGIN:VEVENT', 'UID:' + s.id + '@labctl', 'DTSTAMP:' + t(Date.now()), 'DTSTART:' + t(s.plannedEnd), 'DTEND:' + t(s.plannedEnd + 10 * MIN), 'SUMMARY:דוח סגירה - ' + l.name + ' ' + l.id, 'DESCRIPTION:' + (APP_BASE ? APP_BASE + '?lab=' + l.id : ''), 'BEGIN:VALARM', 'TRIGGER:-PT0M', 'ACTION:DISPLAY', 'DESCRIPTION:דוח סגירת מעבדה', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' })); a.download = 'lab-' + l.id + '.ics'; a.click();
  };
}

function openClose(labId) {
  const l = LAB[labId], s = labStatus(labId).open, m = me();
  if (!s) return openOpen(labId);
  const other = !isMine(s);
  draft = { kind: 'close', labId };
  showSheet(`
  <h2>סגירת ${esc(l.name)} ${l.id}</h2>
  <p class="sub">נפתחה ע"י ${esc(s.openedBy)} ב־${fmtT(s.openedAt)} · כיתה ${esc(s.cls)}${s.companions?.length ? ' · מלווים: ' + esc(s.companions.join(', ')) : ''}</p>
  ${other ? `<div class="note">המעבדה פתוחה על שם ${esc(s.openedBy)}. אם אתה סוגר במקומו, הסגירה תירשם על שמך.</div>` : ''}
  <form id="frm" novalidate>
    <div class="f"><label for="c-name">שם מלא של מי שסוגר</label><input type="text" id="c-name" list="dl-names" autocomplete="name" value="${esc(other ? m.name : s.openedBy)}" placeholder="שם פרטי ושם משפחה">${nameList()}</div>
    <div class="f"><span class="lb">לפני היציאה</span>${C.CHECKLIST.map((c, i) => `<label class="check"><input type="checkbox" id="c-k${i}"> ${esc(c)}</label>`).join('')}</div>
    <div class="f"><span class="lb">מצב המעבדה ביציאה</span>${okBad('c', 'השארתי אותה תקינה', 'משהו תקול או שבור')}</div>
    ${faultFields('c')}
    <div class="err" id="c-err"></div>
    <div class="acts"><button type="button" class="ghost" id="cx">ביטול</button><button class="big close" id="go">${ic('lock')} סגירה</button></div>
  </form>`);
  wireOkBad('c');
  $('cx').onclick = hideSheet;
  $('frm').onsubmit = async e => {
    e.preventDefault();
    const name = $('c-name').value.trim(), okv = $('c-ok').dataset.v, err = $('c-err');
    const ticked = C.CHECKLIST.filter((_, i) => $('c-k' + i).checked).length;
    if (!fullName(name)) return err.textContent = 'נא למלא שם מלא: שם פרטי ושם משפחה.';
    if (okv === undefined) return err.textContent = 'נא לסמן אם המעבדה נשארה תקינה.';
    if (okv === '1' && ticked < C.CHECKLIST.length) return err.textContent = 'נא לסמן את כל הסעיפים, או לבחור "משהו תקול או שבור" ולכתוב מה.';
    const fault = readFault('c');
    if (okv === '0' && fault.text.length < 3) return err.textContent = 'נא לתאר מה תקול או שבור.';
    err.textContent = ''; $('go').disabled = true;
    try {
      await api('closeLab', { sessionId: s.id, name, ok: okv === '1', checklist: ticked, fault });
      if (!me().name) ls.set('labctl.me', { name, email: '' });
      ls.set('labctl.mine', mine().filter(id => id !== s.id));
      draft = null; snap();
      await refresh();
      showSheet(`<div class="done"><div class="dot" style="${okv === '1' ? '' : 'background:var(--bad)'}">${ic(okv === '1' ? 'check' : 'warn')}</div><h2>המעבדה נסגרה</h2><p class="sub">${okv === '1' ? 'תודה. נרשם שהמעבדה נשארה תקינה.' : 'התקלה נרשמה ותופיע אצל האחראי על המעבדות.'}</p></div><button class="big" id="ok">סיום</button>`);
      $('ok').onclick = () => { hideSheet(); go('lab-' + labId); };
    } catch (x) { err.textContent = x.message; $('go').disabled = false; }
  };
  sheet.addEventListener('input', collect);
}

function openFault(labId) {
  const l = LAB[labId], m = me();
  draft = { kind: 'fault', labId };
  showSheet(`<h2>דיווח תקלה · ${esc(l.name)} ${l.id}</h2><p class="sub">לדיווח בלי לפתוח את המעבדה לשיעור.</p>
  <form id="frm" novalidate>
    <div class="f"><label for="r-name">שם מלא</label><input type="text" id="r-name" list="dl-names" value="${esc(m.name)}">${nameList()}</div>
    <div id="r-ok" data-v="0" hidden></div>
    ${faultFields('r')}
    <div class="err" id="r-err"></div>
    <div class="acts"><button type="button" class="ghost" id="cx">ביטול</button><button class="big" id="go">שליחת דיווח</button></div>
  </form>`);
  $('r-fbox').hidden = false;
  const sev = $('r-sev'); sev.querySelectorAll('button').forEach(b => b.onclick = () => sev.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)));
  $('cx').onclick = hideSheet;
  $('frm').onsubmit = async e => {
    e.preventDefault();
    const name = $('r-name').value.trim(), fault = readFault('r'), err = $('r-err');
    if (!fullName(name)) return err.textContent = 'נא למלא שם מלא.';
    if (fault.text.length < 3) return err.textContent = 'נא לתאר מה התקלה.';
    try { await api('reportFault', { labId, name, fault }); draft = null; hideSheet(); await refresh(); toast('התקלה נרשמה'); } catch (x) { err.textContent = x.message; }
  };
  sheet.addEventListener('input', collect);
}

function openResolve(id) {
  const f = S.faults.find(x => x.id === id); if (!f) return;
  showSheet(`<h2>סימון תקלה כטופלה</h2><p class="sub">${esc(f.text)} · חדר ${esc(f.labId)}</p>
  <form id="frm" novalidate><div class="f"><label for="x-name">מי טיפל?</label><input type="text" id="x-name" value="${esc(me().name)}"></div>
  <div class="f"><label for="x-note">מה נעשה? (לא חובה)</label><input type="text" id="x-note"></div><div class="err" id="x-err"></div>
  <div class="acts"><button type="button" class="ghost" id="cx">ביטול</button><button class="big" id="go">סימון כטופלה</button></div></form>`);
  $('cx').onclick = hideSheet;
  $('frm').onsubmit = async e => {
    e.preventDefault();
    if ($('x-name').value.trim().length < 2) return $('x-err').textContent = 'נא לכתוב מי טיפל.';
    try { await api('resolveFault', { id, name: $('x-name').value.trim(), note: $('x-note').value.trim() }); hideSheet(); await refresh(); toast('התקלה סומנה כטופלה'); } catch (x) { $('x-err').textContent = x.message; }
  };
}

/* keep an unsent form through a page reload */
function collect() {
  if (!draft) return;
  const data = {};
  sheet.querySelectorAll('input,textarea,select').forEach(e => { if (e.id) data[e.id] = e.type === 'checkbox' ? e.checked : e.value; });
  sheet.querySelectorAll('.opt,.chips').forEach(e => { if (e.id) data['@' + e.id] = e.dataset.v ?? e.querySelector('.on')?.dataset.v ?? null; });
  if (sheet._comps) data['@comps'] = sheet._comps.slice();
  draft.data = data; snap();
}
function snap() { try { window.claude?.hot?.snapshot(() => ({ draft, hash: location.hash })); } catch {} }
function restore(d) {
  if (!d || !d.draft || !LAB[d.draft.labId]) return;
  const { kind, labId, data } = d.draft;
  ({ open: openOpen, close: openClose, fault: openFault })[kind]?.(labId);
  if (!data) return;
  Object.entries(data).forEach(([k, v]) => {
    if (k === '@comps') { if (sheet._comps) { sheet._comps.push(...v); sheet._drawToks(); } return; }
    if (k[0] === '@') { const box = $(k.slice(1)); const b = v != null && box?.querySelector(`[data-v="${CSS.escape(String(v))}"]`); if (b) b.click(); return; }
    const e = $(k); if (!e) return; if (e.type === 'checkbox') e.checked = !!v; else e.value = v;
  });
  draft.data = data;
}

/* ---------- reports ---------- */
let rLab = '', rPer = '7';
function renderReports() {
  const now = Date.now();
  const late = S.sessions.filter(s => !s.closedAt && now > s.plannedEnd + C.LATE_GRACE_MIN * MIN);
  const faults = S.faults.filter(f => f.status !== 'fixed').sort((a, b) => b.at - a.at);
  const since = rPer === 'all' ? 0 : rPer === '1' ? new Date().setHours(0, 0, 0, 0) : now - (+rPer) * 1440 * MIN;
  const rows = S.sessions.filter(s => s.openedAt >= since && (!rLab || s.labId === rLab)).sort((a, b) => b.openedAt - a.openedAt);
  $('v-reports').innerHTML = `
  <h2 style="font-size:clamp(24px,5vw,34px);margin:4px 0">בקרת מעבדות</h2>
  <div class="kpis" id="r-kpis"></div>
  <div class="two">
    <div class="sec"><h3>לא נסגרו בזמן</h3>${late.length ? late.map(s => `<div class="row"><div class="t"><b>${esc(LAB[s.labId].name)} ${esc(s.labId)}</b><p>${esc(s.openedBy)} · ${esc(s.cls)} · היה אמור להיסגר ב־${fmtT(s.plannedEnd)}</p></div><button class="ghost" data-close="${esc(s.labId)}">סגירה</button></div>`).join('') : '<p class="empty">כל המעבדות שנפתחו נסגרו בזמן.</p>'}</div>
    <div class="sec"><h3>תקלות פתוחות</h3>${faults.length ? faults.map(f => faultRow(f).replace('<b>', `<b>${esc(LAB[f.labId]?.id || '')} · `)).join('') : '<p class="empty">אין תקלות פתוחות.</p>'}</div>
  </div>
  <div class="sec">
    <h3>יומן פתיחות וסגירות</h3>
    <div class="bar"><select id="r-lab" class="search" style="flex:1 1 200px" aria-label="סינון לפי מעבדה"><option value="">כל המעבדות</option>${B.LABS.map(l => `<option value="${l.id}" ${rLab === l.id ? 'selected' : ''}>${l.id} · ${esc(l.name)}</option>`).join('')}</select>
    <div class="chips" id="r-per">${[['1', 'היום'], ['7', '7 ימים'], ['30', '30 יום'], ['all', 'הכל']].map(([k, t]) => `<button class="chip ${rPer === k ? 'on' : ''}" data-p="${k}">${t}</button>`).join('')}</div>
    <button class="ghost" id="r-copy">העתקה כ־CSV</button></div>
    ${rows.length ? `<table class="stack"><thead><tr><th>מעבדה</th><th>מדריך</th><th>כיתה</th><th>מלווים</th><th>פתיחה</th><th>סגירה</th><th>מצב</th></tr></thead><tbody>${rows.map(s => `<tr><td>${esc(s.labId)} ${esc(LAB[s.labId]?.name || '')}</td><td>${esc(s.openedBy)}</td><td>${esc(s.cls)}</td><td>${esc((s.companions || []).join(', '))}</td><td>${fmtDT(s.openedAt)}</td><td>${s.closedAt ? fmtT(s.closedAt) + (s.closedBy && s.closedBy !== s.openedBy ? ' (' + esc(s.closedBy) + ')' : '') + ' · ' + dur(s.closedAt - s.openedAt) : ''}</td><td>${sessBadge(s)}</td></tr>`).join('')}</tbody></table>` : '<p class="empty">אין רשומות בטווח הזה.</p>'}
  </div>
  ${S.sample ? '<p class="hint">השמות והרשומות כאן הם נתוני דוגמה להדגמה בלבד.</p>' : ''}`;
  renderKpis($('r-kpis'));
  $('v-reports').querySelectorAll('[data-fix]').forEach(b => b.onclick = () => openResolve(b.dataset.fix));
  $('v-reports').querySelectorAll('[data-close]').forEach(b => b.onclick = () => openClose(b.dataset.close));
  $('r-lab').onchange = e => { rLab = e.target.value; renderReports(); };
  $('r-per').querySelectorAll('.chip').forEach(b => b.onclick = () => { rPer = b.dataset.p; renderReports(); });
  $('r-copy').onclick = () => {
    const q = v => '"' + String(v ?? '').replace(/"/g, '""') + '"';
    const csv = [['מעבדה', 'שם', 'מדריך', 'כיתה', 'מלווים', 'פתיחה', 'סיום מתוכנן', 'סגירה', 'נסגר ע"י', 'תקין בכניסה', 'תקין ביציאה'].map(q).join(',')]
      .concat(rows.map(s => [s.labId, LAB[s.labId]?.name, s.openedBy, s.cls, (s.companions || []).join(' / '), new Date(s.openedAt).toLocaleString('he-IL'), fmtT(s.plannedEnd), s.closedAt ? new Date(s.closedAt).toLocaleString('he-IL') : '', s.closedBy || '', s.openOk ? 'כן' : 'לא', s.closedAt ? (s.closeOk ? 'כן' : 'לא') : ''].map(q).join(','))).join('\n');
    navigator.clipboard.writeText('\ufeff' + csv).then(() => toast('הטבלה הועתקה. אפשר להדביק ב־Excel או בגיליון.'), () => toast('ההעתקה לא הצליחה בדפדפן הזה'));
  };
}

/* ---------- QR stickers ---------- */
const APP_BASE = C.PUBLIC_URL || window.APP_URL || (MODE === 'remote' ? location.href.split(/[?#]/)[0] : '');
let qrBase = APP_BASE;
function qrSVG(text) {
  const q = qrcode(0, 'M'); q.addData(unescape(encodeURIComponent(text))); q.make();
  return q.createSvgTag({ cellSize: 6, margin: 2, scalable: true });
}
function renderQR() {
  const base = qrBase || 'https://your-app-address';
  $('v-qr').innerHTML = `
  <h2 style="font-size:clamp(24px,5vw,34px);margin:4px 0">מדבקות ברקוד למעבדות</h2>
  <p class="hint noprint">מדביקים בכניסה לכל מעבדה. סריקה במצלמה של הטלפון פותחת את דף המעבדה, ושם המדריך פותח או סוגר אותה.</p>
  <div class="sec noprint"><div class="f" style="margin:0"><label for="qb">הכתובת שהברקוד פותח</label><input type="text" id="qb" dir="ltr" value="${esc(qrBase)}" placeholder="https://..."></div>
  ${qrBase ? '' : '<div class="note">הכתובת הסופית תהיה ידועה אחרי שהאפליקציה תעלה לשרת של בית הספר. עד אז הברקודים כאן הם לדוגמה ולא להדפסה.</div>'}
  ${MODE !== 'demo' ? '<button class="big" id="qp" style="margin-top:12px">הדפסת המדבקות</button>' : ''}</div>
  <div class="qrs" style="margin-top:14px">${B.LABS.map(l => `<div class="qr"><div class="n">${l.id}</div><div class="nm">${esc(l.name)}</div>${qrSVG(base.replace(/\/$/, '') + (base.includes('?') ? '&' : '?') + 'lab=' + l.id)}<p>סריקה בכניסה ובסיום השיעור</p></div>`).join('')}</div>`;
  $('qb').onchange = e => { qrBase = e.target.value.trim(); renderQR(); };
  if ($('qp')) $('qp').onclick = () => window.print();
}

/* ---------- 3D model ---------- */
const M = (() => {
  let ready = false, running = false, renderer, scene, camera, controls, ray, tagEls = {}, rooms = {}, cut = false, sel = null, anim = null, raf = 0, hover = null;
  const stage = $('stage');
  const T = window.THREE;
  const H = l => (l.tall ? B.H.tall : B.H.normal);

  function inset(poly, d) {
    const n = poly.length;
    const area = poly.reduce((a, p, i) => { const q = poly[(i + 1) % n]; return a + p[0] * q[1] - q[0] * p[1]; }, 0);
    const s = area > 0 ? 1 : -1;
    const lines = poly.map((p, i) => { const q = poly[(i + 1) % n]; const dx = q[0] - p[0], dz = q[1] - p[1], L = Math.hypot(dx, dz); const nx = -dz / L * s, nz = dx / L * s; return [[p[0] + nx * d, p[1] + nz * d], [dx, dz]]; });
    return lines.map((ln, i) => {
      const [p1, d1] = lines[(i + n - 1) % n], [p2, d2] = ln;
      const den = d1[0] * d2[1] - d1[1] * d2[0];
      if (Math.abs(den) < 1e-9) return p2;
      const t = ((p2[0] - p1[0]) * d2[1] - (p2[1] - p1[1]) * d2[0]) / den;
      return [p1[0] + d1[0] * t, p1[1] + d1[1] * t];
    });
  }
  const shapeOf = pts => { const sh = new T.Shape(); pts.forEach(([x, z], i) => i ? sh.lineTo(x, -z) : sh.moveTo(x, -z)); sh.closePath(); return sh; };
  function slab(pts, h, mat, y = 0) {
    const g = new T.ExtrudeGeometry(shapeOf(pts), { depth: h, bevelEnabled: false });
    g.rotateX(-Math.PI / 2);
    const m = new T.Mesh(g, mat); m.position.y = y; m.receiveShadow = true; return m;
  }
  function walls(pts, h, mat, grp) {
    pts.forEach((p, i) => {
      const q = pts[(i + 1) % pts.length], L = Math.hypot(q[0] - p[0], q[1] - p[1]);
      const m = new T.Mesh(new T.BoxGeometry(L, 1, 0.16), mat);
      m.scale.y = h; m.position.set((p[0] + q[0]) / 2, h / 2, (p[1] + q[1]) / 2);
      m.rotation.y = -Math.atan2(q[1] - p[1], q[0] - p[0]);
      m.castShadow = true; m.receiveShadow = true; m.userData.wall = h;
      grp.add(m);
    });
  }
  function outline(pts, h, mat) {
    const v = [];
    pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length]; v.push(p[0], h, p[1], q[0], h, q[1], p[0], 0.16, p[1], q[0], 0.16, q[1], p[0], 0.16, p[1], p[0], h, p[1]); });
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(v, 3));
    const ln = new T.LineSegments(g, mat); ln.userData.edge = h; return ln;
  }
  function desks(l, grp, mat) {
    const pts = l.poly.map(B.toM);
    const xs = pts.map(p => p[0]), zs = pts.map(p => p[1]);
    const x0 = Math.min(...xs) + 1.2, x1 = Math.max(...xs) - 1.2;
    let z0 = Math.max(...zs.filter((_, i) => true).slice(0, 2)) + 1.3, z1 = Math.max(...zs) - 1.2;
    if (l.tall) z1 = B.toM([0, B.TRIBUNE.y0])[1] - 0.8;
    if (l.wing === 's') { z0 = Math.min(...zs) + 1.4; z1 = Math.max(...zs) - 1.4; }
    const spec = l.type === 'computers' ? [1.2, 0.6, 1.5, 1.6] : l.type === 'learning' ? [1.2, 1.2, 2.6, 2.6] : l.tall ? [2.2, 1.1, 3.4, 3.0] : [1.8, 0.75, 2.4, 2.1];
    const [w, d, sx, sz] = spec, cells = [];
    for (let z = z0; z <= z1 - d; z += sz) for (let x = x0; x <= x1 - w; x += sx) cells.push([x + w / 2, z + d / 2]);
    if (!cells.length) return;
    const im = new T.InstancedMesh(new T.BoxGeometry(w, 0.75, d), mat, cells.length);
    const o = new T.Object3D();
    cells.forEach(([x, z], i) => { o.position.set(x, 0.53, z); o.updateMatrix(); im.setMatrixAt(i, o.matrix); });
    im.castShadow = true; grp.add(im);
  }
  function tribune(l, grp, mat) {
    const [a, b] = B.TRIBUNE.inset, xs = l.poly.map(p => p[0]);
    const x0 = Math.min(...xs) + a, x1 = Math.max(...xs) - b, y0 = B.TRIBUNE.y0, y1 = B.TRIBUNE.y1, n = B.TRIBUNE.steps;
    for (let i = 0; i < n; i++) {
      const ya = y0 + (y1 - y0) * i / n;
      const p = [[x0, ya], [x1, ya], [x1, y1], [x0, y1]].map(B.toM);
      const m = slab(p, B.TRIBUNE.rise, mat, 0.15 + B.TRIBUNE.rise * i);
      m.castShadow = true; grp.add(m);
    }
  }

  function build() {
    if (!T) { $('loading').textContent = 'לא הצלחתי לטעון את מנוע התלת־ממד.'; return; }
    renderer = new T.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap;
    stage.prepend(renderer.domElement);
    scene = new T.Scene();
    camera = new T.PerspectiveCamera(38, 1, 0.5, 600);
    controls = new T.OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true; controls.dampingFactor = 0.08; controls.maxPolarAngle = Math.PI * 0.47; controls.minDistance = 12; controls.maxDistance = 190; controls.screenSpacePanning = false;
    scene.add(new T.HemisphereLight(0xffffff, 0x9aa8d0, 0.62));
    const sun = new T.DirectionalLight(0xffffff, 0.55); sun.position.set(-35, 70, 40); sun.castShadow = true;
    Object.assign(sun.shadow.camera, { left: -60, right: 60, top: 40, bottom: -40, near: 10, far: 200 }); sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0005;
    scene.add(sun);
    const ground = new T.Mesh(new T.CircleGeometry(420, 64), new T.MeshLambertMaterial({ color: 0xdde4f2 }));
    ground.rotation.x = -Math.PI / 2; ground.position.y = -0.02; ground.receiveShadow = true; scene.add(ground);
    const mFloor = new T.MeshLambertMaterial({ color: 0xffffff }), mEntry = new T.MeshLambertMaterial({ color: 0xb8c8f2 });
    const mSvc = new T.MeshLambertMaterial({ color: 0xaeb5c4 }), mWall = new T.MeshLambertMaterial({ color: 0xe8eeff, transparent: true, opacity: 0.38, depthWrite: false });
    const mEdge = new T.LineBasicMaterial({ color: 0x2b3f86 });
    const mDesk = new T.MeshLambertMaterial({ color: 0x55638c }), mTrib = new T.MeshLambertMaterial({ color: 0x8e9cc6 });
    B.FLOORS.forEach(f => scene.add(slab(f.poly.map(B.toM), 0.1, f.kind === 'entry' ? mEntry : mFloor)));
    B.SERVICE.forEach(s => { const g = new T.Group(); const p = inset(s.poly.map(B.toM), 0.08); g.add(slab(p, 0.12, mSvc)); walls(p, B.H.normal, mSvc, g); g.add(slab(p, 0.2, mSvc, B.H.normal - 0.2)); g.userData.roof = g.children[g.children.length - 1]; scene.add(g); });
    B.LABS.forEach(l => {
      const g = new T.Group(), p = inset(l.poly.map(B.toM), 0.1);
      const mF = new T.MeshLambertMaterial({ color: ST_COL.ok, emissive: 0x000000 });
      const floor = slab(p, 0.15, mF); floor.userData.id = l.id; g.add(floor);
      const mW = mWall.clone(), mE = mEdge.clone();
      walls(p, H(l), mW, g);
      g.add(outline(p, H(l), mE));
      g.children.forEach(c => c.userData.id = l.id);
      desks(l, g, mDesk);
      if (l.tall) tribune(l, g, mTrib);
      scene.add(g);
      const c = p.reduce((a, q) => [a[0] + q[0] / p.length, a[1] + q[1] / p.length], [0, 0]);
      rooms[l.id] = { g, floor, mF, mW, mE, c, h: H(l) };
      const t = document.createElement('button'); t.className = 'tag'; t.innerHTML = `<i></i>${l.id}`; t.setAttribute('aria-label', l.name + ' ' + l.id);
      t.onclick = e => { e.stopPropagation(); select(l.id, true); };
      $('tags').appendChild(t); tagEls[l.id] = t;
    });
    ray = new T.Raycaster(); ray.params.Line.threshold = 0.05;
    const pt = new T.Vector2();
    let down = null;
    const pick = e => {
      const r = renderer.domElement.getBoundingClientRect();
      pt.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(pt, camera);
      const hit = ray.intersectObjects(Object.values(rooms).map(r => r.g), true).find(h => h.object.userData.id);
      return hit && hit.object.userData.id;
    };
    renderer.domElement.addEventListener('pointerdown', e => down = [e.clientX, e.clientY]);
    renderer.domElement.addEventListener('pointerup', e => { if (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 6) { const id = pick(e); id ? select(id, true) : select(null); } down = null; });
    renderer.domElement.addEventListener('pointermove', e => { if (e.pointerType !== 'mouse' || down) return; const id = pick(e); if (id !== hover) { hover = id; renderer.domElement.style.cursor = id ? 'pointer' : ''; paint(); } });
    const ro = new ResizeObserver(size); ro.observe(stage);
    size(); view('iso', false); paint();
    $('loading').remove();
    $('b-iso').onclick = () => { select(null); view('iso'); };
    $('b-top').onclick = () => view('top');
    $('b-roof').onclick = () => { cut = !cut; $('b-roof').textContent = cut ? 'הצג גובה מלא' : 'הסתר גבהים'; scene.traverse(o => { if (o.userData.wall) { o.scale.y = cut ? 1.1 : o.userData.wall; o.position.y = o.scale.y / 2; } if (o.userData.roof) o.userData.roof.visible = !cut; if (o.userData.edge) { const a = o.geometry.attributes.position; for (let i = 0; i < a.count; i++) if (a.getY(i) > 0.5) a.setY(i, cut ? 1.1 : o.userData.edge); a.needsUpdate = true; } }); };
    ready = true;
  }
  function size() { const w = stage.clientWidth, h = stage.clientHeight; if (!w || !h) return; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
  function fly(pos, tgt, ms = 700) {
    if (!ms) { camera.position.copy(pos); controls.target.copy(tgt); controls.update(); return; }
    anim = { p0: camera.position.clone(), t0: controls.target.clone(), p1: pos, t1: tgt, s: performance.now(), ms };
  }
  function view(kind, animate = true) {
    const asp = stage.clientWidth / stage.clientHeight, narrow = asp < 1.1;
    const k = Math.max(1, 1.6 / asp);
    const pos = kind === 'top' ? (narrow ? new T.Vector3(0.1, 150, 0) : new T.Vector3(0, 115 * k, 0.1)) : narrow ? new T.Vector3(52, 128, 12) : new T.Vector3(-38 * k, 52 * k, 70 * k);
    fly(pos, new T.Vector3(0, 0, 0), animate ? 800 : 0);
  }
  function select(id, focus) {
    sel = id; paint();
    const pk = $('pick');
    if (!id) { pk.classList.remove('on'); return; }
    const l = LAB[id], s = labStatus(id);
    pk.innerHTML = `<div class="ico">${typeIc(l)}</div><div class="sp"><span class="num">חדר ${l.id}</span><h3 style="font-size:17px">${esc(l.name)}</h3><p style="margin:2px 0 0;font-size:13.5px;color:var(--mute)">${ST_TXT[s.st]}${s.open ? ' · ' + esc(s.open.openedBy) : ''}</p></div><a class="big" style="width:auto;padding:12px 16px;font-size:16px;min-height:48px;text-decoration:none" href="#lab-${l.id}">לדף המעבדה</a>`;
    pk.classList.add('on');
    if (focus && ready) { const r = rooms[id]; const t = new T.Vector3(r.c[0], 1.5, r.c[1]); const off = stage.clientWidth < 600 ? 1.5 : 1; fly(new T.Vector3(r.c[0] - 13 * off, 30 * off + r.h, r.c[1] + 34 * off), t); }
  }
  function paint() {
    if (!ready) return;
    B.LABS.forEach(l => {
      const st = labStatus(l.id).st, r = rooms[l.id];
      r.mF.color.setHex(ST_COL[st]);
      const on = l.id === sel;
      r.mF.emissive.setHex(on ? 0x1a2a66 : l.id === hover ? 0x16224f : 0x000000);
      r.mW.opacity = on ? 0.7 : 0.38; r.mW.color.setHex(on ? 0xb7c8ff : 0xe8eeff); r.mE.color.setHex(on ? 0x1240e0 : 0x2b3f86);
      tagEls[l.id].className = 'tag ' + (st === 'ok' ? '' : st) + (l.id === sel ? ' sel' : '');
    });
  }
  const v3 = T ? new T.Vector3() : null;
  function frame(t) {
    if (!running) return;
    raf = requestAnimationFrame(frame);
    if (anim) { const k = Math.min(1, (t - anim.s) / anim.ms), e = k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2; camera.position.lerpVectors(anim.p0, anim.p1, e); controls.target.lerpVectors(anim.t0, anim.t1, e); if (k >= 1) anim = null; }
    controls.update();
    renderer.render(scene, camera);
    const w = stage.clientWidth, h = stage.clientHeight;
    for (const id in rooms) {
      const r = rooms[id]; v3.set(r.c[0], (cut ? 1.1 : r.h) + 0.6, r.c[1]).project(camera);
      const el = tagEls[id];
      if (v3.z > 1) { el.style.display = 'none'; continue; }
      el.style.display = ''; el.style.left = ((v3.x + 1) / 2 * w) + 'px'; el.style.top = ((1 - v3.y) / 2 * h) + 'px';
    }
  }
  return {
    start() { if (!ready) { try { build(); } catch (e) { $('loading') && ($('loading').textContent = 'המודל לא נטען במכשיר הזה. אפשר להמשיך מרשימת המעבדות.'); console.error(e); return; } } if (!running && ready) { running = true; size(); raf = requestAnimationFrame(frame); } },
    stop() { running = false; cancelAnimationFrame(raf); },
    paint, select: (id, f) => { M.start(); select(id, f); }
  };
})();

/* ---------- boot ---------- */
$('q').addEventListener('input', renderList);
$('bell').onclick = openPush;
$('filters').addEventListener('click', e => { const b = e.target.closest('[data-f]'); if (b) { filter = b.dataset.f; renderList(); } });
addEventListener('hashchange', route);
addEventListener('claude:export', e => e.detail.setRows('#list', B.LABS.map(l => { const s = labStatus(l.id); return { 'חדר': l.id, 'שם': l.name, 'מצב': ST_TXT[s.st], 'פתוחה ע"י': s.open?.openedBy || '', 'תקלות פתוחות': s.faults.map(f => f.text).join('; ') }; })));

function boot(hot) {
  const qs = new URLSearchParams(location.search);
  const fromQR = window.INITIAL_LAB || qs.get('lab');
  if (fromQR && LAB[fromQR]) location.hash = 'lab-' + fromQR;
  route();
  refresh().then(() => {
    if (hot && hot.draft) restore(hot);
    else if (fromQR && LAB[fromQR]) { const s = labStatus(fromQR); s.open ? openClose(fromQR) : openOpen(fromQR); }
  });
  setInterval(() => { remind(); M.paint(); if (view !== 'building') renderView(); }, 30000);
  setInterval(() => { if (MODE !== 'demo' && !veil.classList.contains('on')) refresh(); }, 60000);
  setTimeout(remind, 1500);
  bellDot();
}
window.claude?.hot?.ready ? window.claude.hot.ready(boot) : boot(window.claude?.hot?.data ?? {});
}

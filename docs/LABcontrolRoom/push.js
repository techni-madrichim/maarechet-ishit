/* Push notifications through Firebase Cloud Messaging. The Firebase settings come from the school's sheet (getConfig). */
window.PUSH = (() => {
  const FB = 'https://www.gstatic.com/firebasejs/10.12.2/';
  const ua = navigator.userAgent;
  const ios = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const supported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  const key = 'labctl.push';
  const saved = () => { try { return JSON.parse(localStorage.getItem(key)) || {}; } catch { return {}; } };
  const save = v => { try { localStorage.setItem(key, JSON.stringify(v)); } catch {} };
  let reg = null, cfg = null;
  const norm = s => String(s || '').trim().replace(/\s+/g, ' ');

  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    const had = !!navigator.serviceWorker.controller;
    let reloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (had && !reloaded) { reloaded = true; location.reload(); } });
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(r => { reg = r; r.update().catch(() => {}); }).catch(() => {});
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && reg) reg.update().catch(() => {}); });
  }
  const load = src => new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('טעינת Firebase נכשלה')); document.head.appendChild(s); });

  async function config(api) {
    if (cfg) return cfg;
    const r = await api('getConfig');
    cfg = r && r.firebase && r.vapidKey ? r : null;
    return cfg;
  }
  function state() {
    if (ios && !standalone()) return 'install';
    if (!supported()) return 'unsupported';
    if (Notification.permission === 'denied') return 'denied';
    return Notification.permission === 'granted' && saved().token ? 'on' : 'off';
  }
  async function enable(api, name) {
    if (!supported()) throw new Error('המכשיר או הדפדפן הזה לא תומכים בהודעות פוש');
    const perm = await Notification.requestPermission(); // must run from a tap
    if (perm !== 'granted') throw new Error('ההרשאה להודעות לא אושרה');
    const c = await config(api);
    if (!c) throw new Error('הודעות הפוש עוד לא הוגדרו בגיליון של בית הספר');
    if (!window.firebase || !firebase.messaging) { await load(FB + 'firebase-app-compat.js'); await load(FB + 'firebase-messaging-compat.js'); }
    if (!firebase.apps.length) firebase.initializeApp(c.firebase);
    reg = reg || await navigator.serviceWorker.ready;
    const token = await firebase.messaging().getToken({ vapidKey: c.vapidKey, serviceWorkerRegistration: reg });
    if (!token) throw new Error('לא התקבל אישור מהשרת של Google');
    await api('saveToken', { name: norm(name), token, device: ios ? 'iPhone' : /Android/.test(ua) ? 'Android' : 'מחשב' });
    save({ token, name: norm(name) });
    return token;
  }
  async function syncName(api, name) {
    const s = saved();
    if (state() === 'on' && s.token && norm(name) && s.name !== norm(name)) {
      try { await api('saveToken', { name: norm(name), token: s.token, device: ios ? 'iPhone' : 'אחר' }); save({ ...s, name: norm(name) }); } catch {}
    }
  }
  return { ios, standalone, state, enable, syncName, saved };
})();

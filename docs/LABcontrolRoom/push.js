/* Push notifications (standard Web Push). The keys are the staff system's; reminders are sent by tracker/lab_push.py. */
window.PUSH = (() => {
  const ua = navigator.userAgent;
  const ios = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const supported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  const key = 'labctl.push';
  const saved = () => { try { return JSON.parse(localStorage.getItem(key)) || {}; } catch { return {}; } };
  const save = v => { try { localStorage.setItem(key, JSON.stringify(v)); } catch {} };
  let reg = null;
  const norm = s => String(s || '').trim().replace(/\s+/g, ' ');

  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    const had = !!navigator.serviceWorker.controller;
    let reloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (had && !reloaded) { reloaded = true; location.reload(); } });
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(r => { reg = r; r.update().catch(() => {}); }).catch(() => {});
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && reg) reg.update().catch(() => {}); });
  }

  const keyBytes = b64 => { const p = '='.repeat((4 - b64.length % 4) % 4), raw = atob((b64 + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(raw, c => c.charCodeAt(0)); };
  function state() {
    if (ios && !standalone()) return 'install';
    if (!supported() || !window.CONFIG || !CONFIG.VAPID_PUBLIC || !CONFIG.API_URL) return 'unsupported';
    if (Notification.permission === 'denied') return 'denied';
    return Notification.permission === 'granted' && saved().endpoint ? 'on' : 'off';
  }
  async function enable(api, name) {
    if (!supported()) throw new Error('המכשיר או הדפדפן הזה לא תומכים בהודעות פוש');
    if (!CONFIG.VAPID_PUBLIC || !CONFIG.API_URL) throw new Error('הודעות הפוש עוד לא מחוברות לשרת');
    const perm = await Notification.requestPermission(); // must run from a tap
    if (perm !== 'granted') throw new Error('ההרשאה להודעות לא אושרה');
    reg = reg || await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(CONFIG.VAPID_PUBLIC) });
    await api('saveSub', { name: norm(name), sub: sub.toJSON() });
    save({ endpoint: sub.endpoint, name: norm(name) });
    return sub.endpoint;
  }
  async function syncName(api, name) {
    const s = saved();
    if (state() === 'on' && s.endpoint && norm(name) && s.name !== norm(name)) {
      try { reg = reg || await navigator.serviceWorker.ready; const sub = await reg.pushManager.getSubscription(); if (sub) { await api('saveSub', { name: norm(name), sub: sub.toJSON() }); save({ ...s, name: norm(name) }); } } catch {}
    }
  }
  return { ios, standalone, state, enable, syncName, saved };
})();

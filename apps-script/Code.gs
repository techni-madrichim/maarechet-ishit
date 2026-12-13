/**
 * "המערכת האישית שלי" — personal reminders, personal codes and the HQ view.
 *
 * A standalone Apps Script project (script.google.com, signed in as the unit), deployed as a web app:
 *   Deploy → New deployment → Web app → Execute as: Me → Who has access: Anyone.
 * The first run creates a separate, private spreadsheet "המערכת האישית — קודים ותזכורות"
 * in the owner's Drive. Codes and reminders live only there, never in the public site.
 */

var SHEET_ID = '11AgQeq267joV3MHYxot3YrSCvdH2UfEf4WvLx5S_Kt4';  // the management sheet
var STAFF_TAB = 'אנשי צוות';
var COL_NAME = 'שם (כמו בשחף: משפחה ואז פרטי)';
var MAX_TEXT = 120;

function doGet() {
  return out({ ok: true, service: 'maarechet-ishit' });
}

function doPost(e) {
  var req;
  try { req = JSON.parse(e.postData.contents); } catch (err) { return out({ ok: false, error: 'bad request' }); }
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    return out(handle(req));
  } catch (err) {
    return out({ ok: false, error: String(err && err.message || err) });
  } finally {
    lock.releaseLock();
  }
}

function handle(req) {
  var a = req.action;
  if (a === 'hq') return hq(req);
  if (a === 'cmd_team' || a === 'cmd_subscribe') return commander(req);
  if (a === 'push_feed' || a === 'push_drop') return pushFeed(req);
  if (a === 'duty_get') return dutyGet(req);
  if (a === 'duty_set' || a === 'duty_clear') return dutySet(req);
  if (String(a || '').indexOf('dl_') === 0) return duchlan(req);
  var name = clean(req.name), me;
  if (req.morim === true) {
    // The teachers' copy (.../morim/): a teacher on the published teachers' list. Their rows here carry
    // "מורה: " before the name, so they never mix with the staff's, and the "מורים" tab lists them.
    if (teacherList_().indexOf(name) < 0) return { ok: false, error: 'unknown name' };
    if (a === 'morim_visit') { try { morimTab_(name); } catch (err) {} return { ok: true }; }
    if (a === 'team') return { ok: false, error: 'not a team lead' };
    me = { name: MORIM_PREFIX + name, team: 'מורים', lead: false };
    name = me.name;
  } else {
    var staff = staffList();
    me = staff.filter(function (p) { return p.name === name; })[0];
    if (!me) return { ok: false, error: 'unknown name' };
  }
  // Each person's reminders open only on the browsers linked to them. The first browser links freely;
  // another browser (Chrome next to Safari, the home-screen icon, a new phone) needs a one-time code
  // shown on a browser that is already linked. To reset someone, delete their rows in "מכשירים".
  var dev = ensureSheet('מכשירים', ['שם', 'מפתח מכשיר', 'קושר']);
  var mine = dev.getDataRange().getValues().slice(1).filter(function (r) { return String(r[0]) === name; });
  if (a === 'status') return { ok: true, bound: mine.length > 0 };
  if (a === 'bind') {
    if (req.token && mine.some(function (r) { return String(r[1]) === String(req.token); })) return { ok: true, token: req.token };
    if (mine.length) {
      // Another browser: a 6-digit code from a linked browser, or the person's own 8-digit recovery code.
      var cache = CacheService.getScriptCache(), want = cache.get('link:' + name);
      if (!req.link) return { ok: false, error: 'bound elsewhere' };
      var given = String(req.link).replace(/\D/g, ''), tries = Number(cache.get('tries:' + name) || 0);
      var good = tries < 5 && (given.length === 8 ? recoveryOk_(name, given) : (!!want && given === want));
      if (!good) {
        tries += 1;
        if (tries >= 5) cache.remove('link:' + name);
        cache.put('tries:' + name, String(tries), 600);  // 5 wrong tries lock linking for 10 minutes
        Utilities.sleep(800);
        return { ok: false, error: tries >= 5 ? 'too many tries' : 'wrong link code' };
      }
      cache.remove('link:' + name); cache.remove('tries:' + name);
    }
    var token = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
    dev.appendRow([name, token, new Date()]);
    var res = { ok: true, token: token };
    if (!recoveryRow_(name)) res.recovery = newRecovery_(name);  // shown once, on the first link
    if (req.morim === true) { try { morimTab_(); } catch (err) {} }
    return res;
  }
  if (!req.token || !mine.some(function (r) { return String(r[1]) === String(req.token); })) {
    Utilities.sleep(800);
    return { ok: false, error: 'not this phone' };
  }
  if (a === 'link_code') {  // a 6-digit code, good for 10 minutes, to link one more browser
    var code = String(Math.floor(100000 + Math.random() * 900000));
    CacheService.getScriptCache().put('link:' + name, code, 600);
    CacheService.getScriptCache().remove('tries:' + name);
    return { ok: true, code: code };
  }
  if (a === 'recovery_code') return { ok: true, code: newRecovery_(name) };  // a new one replaces the old
  if (a === 'prefs') {  // per-person settings; for now: a notification before each lesson (on unless turned off)
    var pt = ensureSheet('העדפות', ['שם', 'התראה לפני שיעור', 'עודכן']), pr = findRow(pt, 1, name);
    if (typeof req.lesson_alerts === 'boolean') {
      var v = req.lesson_alerts ? 'כן' : 'לא';
      if (pr > 0) pt.getRange(pr, 2, 1, 2).setValues([[v, new Date()]]); else pt.appendRow([name, v, new Date()]);
      return { ok: true, lesson_alerts: req.lesson_alerts };
    }
    return { ok: true, lesson_alerts: !(pr > 0 && String(pt.getRange(pr, 2).getValue()) === 'לא') };
  }
  var rem = sheet('תזכורות');
  if (a === 'list') return { ok: true, reminders: reminders(rem, function (r) { return r.name === name; }) };
  if (a === 'add') {
    var r = req.reminder || {};
    var text = clean(r.text).slice(0, MAX_TEXT);
    var hour = Number(r.hour);
    if (!text || !(hour >= 0 && hour <= 10)) return { ok: false, error: 'bad reminder' };
    var date = /^\d{4}-\d{2}-\d{2}$/.test(r.date || '') ? r.date : '';
    var dow = date ? '' : Number(r.dow);
    if (!date && !(dow >= 0 && dow <= 6)) return { ok: false, error: 'bad reminder' };
    var id = Utilities.getUuid().slice(0, 12);
    rem.appendRow([id, name, me.team, "'" + date, dow, hour, text, new Date()]);
    return { ok: true, id: id };
  }
  if (a === 'delete') {
    var rr = findRow(rem, 1, String(req.id || ''));
    if (rr > 0 && rem.getRange(rr, 2).getValue() === name) rem.deleteRow(rr);
    return { ok: true };
  }
  if (a === 'subscribe') {
    var sub = req.sub || {};
    if (!sub.endpoint || !/^https:\/\//.test(sub.endpoint)) return { ok: false, error: 'bad subscription' };
    var subs = sheet('מנויים');
    var at = findRow(subs, 2, sub.endpoint);
    if (at > 0) subs.deleteRow(at);
    subs.appendRow([name, sub.endpoint, JSON.stringify(sub), new Date()]);
    if (req.morim === true) { try { morimTab_(); } catch (err) {} }
    return { ok: true };
  }
  if (a === 'team') {
    if (!me.lead) return { ok: false, error: 'not a team lead' };
    return { ok: true, team: me.team, reminders: reminders(rem, function (r) { return r.team === me.team && r.name !== name; }) };
  }
  return { ok: false, error: 'unknown action' };
}

/** For the hourly update only: who wants notifications, and the reminders to send. Needs the notification key. */
function pushFeed(req) {
  var key = String(setting('מפתח התראות') || '');
  if (!key || String(req.token || '') !== key) { Utilities.sleep(800); return { ok: false, error: 'wrong token' }; }
  var subs = sheet('מנויים');
  if (req.action === 'push_drop') {
    var at = findRow(subs, 2, String(req.endpoint || ''));
    if (at > 0) subs.deleteRow(at);
    return { ok: true };
  }
  var rows = subs.getDataRange().getValues().slice(1).filter(function (r) { return r[0] && r[2]; });
  try { morimTab_(); } catch (err) {}  // keeps the teachers' tab current; must never stop the notifications
  var off = ensureSheet('העדפות', ['שם', 'התראה לפני שיעור', 'עודכן']).getDataRange().getValues().slice(1)
    .filter(function (r) { return String(r[1]) === 'לא'; }).map(function (r) { return String(r[0]); });
  return { ok: true, subs: rows.map(function (r) { return { name: r[0], sub: JSON.parse(r[2]) }; }),
           reminders: reminders(sheet('תזכורות'), function () { return true; }), lesson_off: off, duchlan: dlFeedSafe_() };
}

/** Administration staff: the code only opens every page; personal reminders stay private. */
function hq(req) {
  var want = String(setting('קוד אנשי מנהלה') || '');
  if (!want || String(req.code || '').trim() !== want) {
    Utilities.sleep(800);
    return { ok: false, error: 'wrong code' };
  }
  return { ok: true };
}

/** A team's commander (above the team lead): the team's reminders, and notifications for the team. */
function commander(req) {
  var want = String(setting('קוד מפקדים') || '');
  if (!want || String(req.code || '').trim() !== want) {
    Utilities.sleep(800);
    return { ok: false, error: 'wrong code' };
  }
  var team = clean(req.team);
  if (!team || !staffList().some(function (p) { return p.team === team; })) return { ok: false, error: 'unknown team' };
  if (req.action === 'cmd_team') {
    return { ok: true, reminders: reminders(sheet('תזכורות'), function (r) { return r.team === team; }) };
  }
  var sub = req.sub || {};
  if (!sub.endpoint || !/^https:\/\//.test(sub.endpoint)) return { ok: false, error: 'bad subscription' };
  var subs = sheet('מנויים');
  var at = findRow(subs, 2, sub.endpoint);
  if (at > 0) subs.deleteRow(at);
  subs.appendRow(['מפקד:' + team, sub.endpoint, JSON.stringify(sub), new Date()]);
  return { ok: true };
}

/** Yard duty edited by hand (team leads, commanders, administration): who, and a short note. */
var DUTY_HEAD = ['תאריך', 'שכבה', 'שעה', 'תפקיד', 'מדריך', 'הערה', 'נערך על ידי', 'מתי'];
var GRADES = ['ט', 'י', 'יא', 'יב', 'יג', 'יד', 'מכללה'];  // 13 and 14 share one list, "מכללה"

function dutyGet(req) {
  var date = String(req.date || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { ok: false, error: 'bad date' };
  try { countVisit(clean(req.who)); } catch (err) {}  // the visit counter must never break the page
  var rows = ensureSheet('תורנויות ידניות', DUTY_HEAD).getDataRange().getDisplayValues().slice(1);
  return { ok: true, edits: rows.filter(function (r) { return r[0] === date; }).map(function (r) {
    return { grade: r[1], hour: Number(r[2]), role: r[3], person: r[4], note: r[5], by: r[6] };
  }) };
}

function dutySet(req) {
  var date = String(req.date || ''), grade = clean(req.grade), hour = Number(req.hour), role = clean(req.role).slice(0, 30);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || GRADES.indexOf(grade) < 0 || !(hour >= 0 && hour <= 12)) return { ok: false, error: 'bad slot' };
  var staff = staffList();
  // Team leads, commanders and administration use their code; any other staff member edits from the
  // phone linked to them, and only the grades of their own team.
  var code = String(req.code || '').trim();
  var ok = code && [setting('קוד מפקדים'), setting('קוד אנשי מנהלה')].some(function (w) { return w && code === String(w); });
  if (!ok && !code && req.name && req.token) {
    var name = clean(req.name), me = staff.filter(function (p) { return p.name === name; })[0];
    var linked = ensureSheet('מכשירים', ['שם', 'מפתח מכשיר', 'קושר']).getDataRange().getValues().slice(1)
      .some(function (r) { return String(r[0]) === name && String(r[1]) === String(req.token); });
    if (!me || !linked) { Utilities.sleep(800); return { ok: false, error: 'not this phone' }; }
    if (teamGrades(me.team).indexOf(grade) < 0) return { ok: false, error: 'not your team' };
    ok = true;
  }
  if (!ok) { Utilities.sleep(800); return { ok: false, error: 'wrong code' }; }
  // one name, or two joined by "|" (the lunch-break roles can take two people)
  var names = String(req.person || '').split('|').map(clean).filter(function (x) { return x; }).slice(0, 2);
  if (names.some(function (n) { return !staff.some(function (p) { return p.name === n; }); })) return { ok: false, error: 'unknown name' };
  var person = names.join('|');
  var tab = ensureSheet('תורנויות ידניות', DUTY_HEAD);
  var rows = tab.getDataRange().getDisplayValues();
  for (var i = rows.length - 1; i >= 1; i--) {
    if (rows[i][0] === date && rows[i][1] === grade && Number(rows[i][2]) === hour && rows[i][3] === role) tab.deleteRow(i + 1);
  }
  if (req.action === 'duty_set') {
    tab.appendRow(["'" + date, grade, "'" + hour, role, person, clean(req.note).slice(0, 40), clean(req.by).slice(0, 40), new Date()]);
  }
  return { ok: true };
}

/** Who opened the site today: one row a day in "כניסות" (date, how many, who), written only when
 *  someone new comes in that day. The names of the day are kept in the script properties. */
function countVisit(who) {
  if (!who || who.length > 40) return;
  var today = Utilities.formatDate(new Date(), 'Asia/Jerusalem', 'yyyy-MM-dd');
  var props = PropertiesService.getScriptProperties(), key = 'visits:' + today;
  var names = JSON.parse(props.getProperty(key) || '[]');
  if (names.indexOf(who) >= 0) return;
  if (!staffList().some(function (p) { return p.name === who; }) && who.indexOf('מפקד ') !== 0) return;
  names.push(who);
  props.setProperty(key, JSON.stringify(names));
  var tab = ensureSheet('כניסות', ['תאריך', 'כמה נכנסו', 'מי']);
  var last = tab.getLastRow();
  var row = last > 1 && tab.getRange(last, 1).getDisplayValue() === today ? last : last + 1;
  tab.getRange(row, 1, 1, 3).setValues([["'" + today, names.length, names.join(', ')]]);
  if (row !== last) {  // a new day: drop the names kept for older days
    props.getKeys().forEach(function (k) { if (k.indexOf('visits:') === 0 && k !== key) props.deleteProperty(k); });
  }
}

// ---- the teachers' copy

var MORIM_PREFIX = 'מורה: ';
var MORIM_LIST_URL = 'https://techni-madrichim.github.io/maarechet-ishit/morim/data/staff.json';
var MORIM_HEAD = ['שם', 'טלפון מקושר', 'התראות פעילות', 'קושר לראשונה', 'כניסה ראשונה', 'כניסה אחרונה', 'ימי כניסה'];

/** The teachers' names, from the teachers' list the hourly update publishes (kept for an hour). */
function teacherList_() {
  var cache = CacheService.getScriptCache(), hit = cache.get('morim:list');
  if (hit) return JSON.parse(hit);
  var names = [];
  try {
    var r = UrlFetchApp.fetch(MORIM_LIST_URL + '?t=' + Date.now(), { muteHttpExceptions: true });
    if (r.getResponseCode() === 200) names = (JSON.parse(r.getContentText()).people || []).map(function (p) { return clean(p.name); }).filter(String);
  } catch (err) {}
  if (names.length) cache.put('morim:list', JSON.stringify(names), 3600);
  return names;
}

/** The "מורים" tab: every teacher, whether a phone is linked and notifications are on, and their visits.
 *  The top row of the last column counts them. visitor: a teacher who opened their page now. */
function morimTab_(visitor) {
  var list = teacherList_();
  if (!list.length) return;
  var tab = ensureSheet('מורים', MORIM_HEAD);
  var today = Utilities.formatDate(new Date(), 'Asia/Jerusalem', 'yyyy-MM-dd');
  var old = {};
  tab.getDataRange().getDisplayValues().slice(1).forEach(function (r) { if (r[0]) old[r[0]] = [r[4], r[5], Number(r[6]) || 0]; });
  if (visitor) {
    var v = old[visitor] || ['', '', 0];
    if (v[1] === today) return;  // already counted today
    old[visitor] = [v[0] || today, today, v[2] + 1];
  }
  var day = function (d) { return d ? Utilities.formatDate(new Date(d), 'Asia/Jerusalem', 'yyyy-MM-dd') : ''; };
  var linked = {}, subs = {};
  ensureSheet('מכשירים', ['שם', 'מפתח מכשיר', 'קושר']).getDataRange().getValues().slice(1).forEach(function (r) {
    var n = String(r[0]);
    if (n.indexOf(MORIM_PREFIX) !== 0) return;
    n = n.slice(MORIM_PREFIX.length);
    var d = day(r[2]);
    if (!linked[n] || (d && d < linked[n])) linked[n] = d || linked[n] || today;
  });
  sheet('מנויים').getDataRange().getValues().slice(1).forEach(function (r) {
    var n = String(r[0]);
    if (n.indexOf(MORIM_PREFIX) === 0) subs[n.slice(MORIM_PREFIX.length)] = true;
  });
  var rows = list.slice().sort().map(function (n) {
    var v = old[n] || ['', '', 0];
    return [n, linked[n] ? 'כן' : 'לא', subs[n] ? 'כן' : 'לא', linked[n] ? "'" + linked[n] : '', v[0] ? "'" + v[0] : '', v[1] ? "'" + v[1] : '', v[2] || ''];
  });
  var nLinked = rows.filter(function (r) { return r[1] === 'כן'; }).length, nSubs = rows.filter(function (r) { return r[2] === 'כן'; }).length;
  var nVisit = rows.filter(function (r) { return r[5]; }).length;
  tab.getRange(1, 1, Math.max(tab.getLastRow(), rows.length + 1), MORIM_HEAD.length + 1).clearContent();
  tab.getRange(1, 1, 1, MORIM_HEAD.length).setValues([MORIM_HEAD]);
  if (rows.length) tab.getRange(2, 1, rows.length, MORIM_HEAD.length).setValues(rows);
  tab.getRange(1, MORIM_HEAD.length + 1).setValue(nLinked + ' מתוך ' + rows.length + ' קישרו טלפון · ' + nSubs + ' עם התראות · ' + nVisit + ' נכנסו לפחות פעם אחת');
}

// ---- data

function teamGrades(team) {
  var tab = SpreadsheetApp.openById(SHEET_ID).getSheetByName('צוותים');
  if (!tab || !team) return [];
  var rows = tab.getDataRange().getValues(), head = rows.shift();
  var n = head.indexOf('שם הצוות'), g = head.indexOf('שכבות');
  for (var i = 0; i < rows.length; i++) {
    if (String(rows[i][n]).trim() === team) {
      var list = String(rows[i][g] || '').replace(/['"׳״]/g, '').split(/[,\s]+/).filter(function (x) { return x; });
      if (list.indexOf('יג') >= 0 || list.indexOf('יד') >= 0) list.push('מכללה');
      return list;
    }
  }
  return [];
}

function staffList() {
  var tab = SpreadsheetApp.openById(SHEET_ID).getSheetByName(STAFF_TAB);
  var rows = tab.getDataRange().getValues();
  var head = rows.shift();
  var col = function (h) { return head.indexOf(h); };
  var n = col(COL_NAME), t = col('צוות'), l = col('ראש צוות'), act = col('פעיל');
  return rows.filter(function (r) { return r[n] && (act < 0 || String(r[act]).trim() !== 'לא'); }).map(function (r) {
    return { name: clean(r[n]), team: t >= 0 ? String(r[t]).trim() : '', lead: l >= 0 && String(r[l]).trim() === 'כן' };
  });
}

function reminders(rem, keep) {
  var rows = rem.getDataRange().getValues().slice(1);
  return rows.map(function (r) {
    return { id: String(r[0]), name: r[1], team: r[2], date: String(r[3] || ''), dow: r[4] === '' ? null : Number(r[4]), hour: Number(r[5]), text: r[6] };
  }).filter(function (r) { return r.id && keep(r); });
}

function store() {
  var props = PropertiesService.getScriptProperties();
  var id = props.getProperty('STORE_ID');
  if (id) return SpreadsheetApp.openById(id);
  var ss = SpreadsheetApp.create('המערכת האישית — קודים ותזכורות (פרטי)');
  ss.getSheets()[0].setName('מכשירים').appendRow(['שם', 'מפתח מכשיר', 'קושר']);
  ss.insertSheet('תזכורות').appendRow(['מזהה', 'שם', 'צוות', 'תאריך', 'יום בשבוע', 'שעה', 'תזכורת', 'נוצר']);
  ss.insertSheet('הגדרות').appendRow(['קוד אנשי מנהלה', '']);
  ss.getSheetByName('הגדרות').appendRow(['מפתח התראות', Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '')]);
  ss.insertSheet('מנויים').appendRow(['שם', 'כתובת', 'מנוי', 'נוצר']);
  ss.getSheetByName('הגדרות').getRange('A4').setValue('כותבים את קוד אנשי המנהלה בתא B1. רק מי שיודע אותו רואה את כל התזכורות של היחידה.');
  props.setProperty('STORE_ID', ss.getId());
  return ss;
}

function sheet(name) { return store().getSheetByName(name); }

// A personal recovery code links a new browser without a code from a linked one (an iPhone home-screen
// icon that was deleted, a new phone). Only its hash is kept, in "שחזור".
function recoveryHash_(name, code) {
  return Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, 'recovery:' + name + ':' + code, Utilities.Charset.UTF_8));
}
function recoveryRow_(name) {
  return findRow(ensureSheet('שחזור', ['שם', 'טביעת קוד', 'עודכן']), 1, name);
}
function recoveryOk_(name, code) {
  var r = recoveryRow_(name);
  return r > 0 && String(sheet('שחזור').getRange(r, 2).getValue()) === recoveryHash_(name, code);
}
function newRecovery_(name) {
  var code = String(10000000 + parseInt(Utilities.getUuid().replace(/-/g, '').slice(0, 12), 16) % 90000000);
  var t = ensureSheet('שחזור', ['שם', 'טביעת קוד', 'עודכן']), r = findRow(t, 1, name), row = [name, recoveryHash_(name, code), new Date()];
  if (r > 0) t.getRange(r, 1, 1, 3).setValues([row]); else t.appendRow(row);
  return code;
}

function ensureSheet(name, head) {
  var ss = store(), tab = ss.getSheetByName(name);
  if (!tab) { tab = ss.insertSheet(name); tab.appendRow(head); }
  return tab;
}

function setting(key) {
  var tab = sheet('הגדרות');
  var rows = tab.getDataRange().getValues();
  for (var i = 0; i < rows.length; i++) if (rows[i][0] === key) return rows[i][1];
  tab.appendRow([key, '']);  // a new setting shows up as an empty row, ready to fill in
  return '';
}

function findRow(tab, col, value) {
  var vals = tab.getRange(1, col, Math.max(tab.getLastRow(), 1), 1).getValues();
  for (var i = 1; i < vals.length; i++) if (String(vals[i][0]) === value) return i + 1;
  return -1;
}

function clean(s) { return String(s == null ? '' : s).replace(/\s+/g, ' ').trim(); }

function out(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

// ---- דוחלן (sleeping-location report)
//
// Everyone marks where they sleep each day; team leads and commanders edit their team; the
// administration sees every team. Home cities and the private detail of "לא נמצא בבסיס" live only
// here, in the private spreadsheet, and go only to the person, their team lead, the commander and
// the administration. Nothing of this is written to the public site.
//
// Who is who: a staff member or team lead by the phone linked to them (name + token, "ראש צוות: כן"
// makes a lead); a commander by the commanders' code and the team; the administration by its code.

var DL_STATUS = ['בבסיס', 'בבית', 'לא נמצא בבסיס', 'אחר'];
var DL_DUTY = ['צוות תורן', 'מ.כונן', 'ק.תורן', 'שמירות'];
var DL_HEAD = ['תאריך', 'שם', 'צוות', 'מצב', 'פירוט', 'תורנות', 'עודכן על ידי', 'מתי'];
var DL_REQ_HEAD = ['מזהה', 'שם', 'צוות', 'תאריך', 'מצב', 'פירוט', 'סטטוס', 'החליט/ה', 'נשלח', 'הוחלט', 'נראה'];
var DL_CITY_HEAD = ['שם', 'צוות', 'עיר', 'עודכן על ידי', 'מתי'];
var DL_CLOSE_HEAD = ['שישי', 'שם', 'צוות', 'נקבע על ידי', 'מתי'];
var DL_SETUP_HEAD = ['צוות', 'ערים מולאו', 'מתי'];

// The דוחלן's people: the staff list, plus each team's commander (the "מפקד" column of the צוותים tab),
// so the commander is in the team's table and report, and anyone listed in that row's "נוספים לדוחלן" column. A commander who is on the staff list with no team
// is put in the team they command; one who already belongs to another team stays there.
// Added to a team's דוחלן by name, as Adam asked (Dec 13). Same as the sheet's "נוספים לדוחלן" column.
var DL_EXTRA = { 'צוות הנדסאים': ['נגרין משה', 'שפילר אדם'] };

function dlStaff_() {
  var staff = staffList();
  var tab = SpreadsheetApp.openById(SHEET_ID).getSheetByName('צוותים');
  if (!tab) return dlExtra_(staff);
  var rows = tab.getDataRange().getValues(), head = rows.shift();
  var n = head.indexOf('שם הצוות'), c = head.indexOf('מפקד'), x = head.indexOf('נוספים לדוחלן');
  if (n < 0) return dlExtra_(staff);
  var join = function (name, team, cmd) {
    var have = staff.filter(function (p) { return p.name === name; })[0];
    if (have) { if (!have.team) { have.team = team; have.cmd = cmd; } return; }
    staff.push({ name: name, team: team, lead: false, cmd: cmd });
  };
  rows.forEach(function (r) {
    var team = clean(r[n]);
    if (!team || !staff.some(function (p) { return p.team === team; })) return;
    if (c >= 0 && clean(r[c])) join(clean(r[c]), team, true);
    // "נוספים לדוחלן": names, separated by commas, who are in this team's דוחלן only (not a team member elsewhere)
    if (x >= 0) String(r[x] || '').split(/[,،\n]+/).map(clean).filter(String).forEach(function (nm) { join(nm, team, false); });
  });
  return dlExtra_(staff);
}

function dlExtra_(staff) {
  Object.keys(DL_EXTRA).forEach(function (team) {
    if (!staff.some(function (p) { return p.team === team; })) return;
    DL_EXTRA[team].forEach(function (name) {
      var have = staff.filter(function (p) { return p.name === name; })[0];
      if (have) { if (!have.team) have.team = team; return; }
      staff.push({ name: name, team: team, lead: false, cmd: false });
    });
  });
  return staff;
}

function dlWho_(req, staff) {
  var code = String(req.code || '').trim();
  var adminCode = String(setting('קוד אנשי מנהלה') || ''), cmdCode = String(setting('קוד מפקדים') || '');
  if (code) {
    if (adminCode && code === adminCode) return { role: 'admin', by: 'אנשי מנהלה' };
    if (cmdCode && code === cmdCode) {
      var team = clean(req.team);
      if (!team || !staff.some(function (p) { return p.team === team; })) return { error: 'unknown team' };
      return { role: 'cmd', team: team, by: 'מפקד ' + team };
    }
    Utilities.sleep(800);
    return { error: 'wrong code' };
  }
  var name = clean(req.name), me = staff.filter(function (p) { return p.name === name; })[0];
  if (!me) return { error: 'unknown name' };
  var linked = ensureSheet('מכשירים', ['שם', 'מפתח מכשיר', 'קושר']).getDataRange().getValues().slice(1)
    .some(function (r) { return String(r[0]) === name && req.token && String(r[1]) === String(req.token); });
  if (!linked) { Utilities.sleep(800); return { error: 'not this phone' }; }
  return { role: me.cmd ? 'cmd' : me.lead ? 'lead' : 'mem', team: me.team, name: name, by: name };
}

// May this person (who) edit that staff member's day without approval?
function dlCanEdit_(who, person) {
  if (who.role === 'admin') return true;
  if (who.role === 'cmd' || who.role === 'lead') return person.team === who.team;
  return false;
}

function dlDate_(s) { return /^\d{4}-\d{2}-\d{2}$/.test(String(s || '')) ? String(s) : ''; }
function dlAddDays_(iso, n) {
  var d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n);
  return Utilities.formatDate(d, 'UTC', 'yyyy-MM-dd');
}
function dlFriday_(iso) {  // the Friday of that date's week (Sunday to Saturday)
  var dow = new Date(iso + 'T12:00:00Z').getUTCDay();
  return dlAddDays_(iso, 5 - dow);
}

function dlRows_(tab) { return tab.getDataRange().getDisplayValues().slice(1); }

function dlUpsert_(tab, date, name, team, s, w, duty, by) {
  var rows = tab.getDataRange().getDisplayValues();
  var row = [["'" + date, name, team, s, w, duty, by, new Date()]];
  for (var i = rows.length - 1; i >= 1; i--) {
    if (rows[i][0] === date && rows[i][1] === name) { tab.getRange(i + 1, 1, 1, 8).setValues(row); return; }
  }
  tab.appendRow(row[0]);
}

function dlCities_() {
  var out = {};
  dlRows_(ensureSheet('ערי מגורים', DL_CITY_HEAD)).forEach(function (r) { if (r[0]) out[r[0]] = r[2]; });
  return out;
}

function dlSetup_() {
  var out = {};
  dlRows_(ensureSheet('דוחלן צוותים', DL_SETUP_HEAD)).forEach(function (r) { if (r[0] && r[1] === 'כן') out[r[0]] = true; });
  return out;
}

function duchlan(req) {
  var staff = dlStaff_(), who = dlWho_(req, staff);
  if (who.error) return { ok: false, error: who.error };
  var a = req.action, by = who.by;
  var person = function (n) { return staff.filter(function (p) { return p.name === n; })[0]; };
  var tab = ensureSheet('דוחלן', DL_HEAD), rq = ensureSheet('דוחלן בקשות', DL_REQ_HEAD);

  if (a === 'dl_get') {
    var from = dlDate_(req.from); if (!from) return { ok: false, error: 'bad date' };
    var to = dlAddDays_(from, 6), setup = dlSetup_(), cities = dlCities_();
    var mine = !!who.name;  // anyone signed in by their own phone: their own requests
    var teamFilter = who.role === 'admin' ? (clean(req.team) || '') : who.team;
    var people = staff.filter(function (p) { return p.team && (!teamFilter || p.team === teamFilter); });
    var full = who.role !== 'mem';  // leads, commanders and the administration see the team and its private details
    if (!full) people = people.filter(function (p) { return p.name === who.name; });
    var names = {}; people.forEach(function (p) { names[p.name] = true; });
    var linked = {};  // who has a phone linked to the system: only they can mark their own days
    if (full) ensureSheet('מכשירים', ['שם', 'מפתח מכשיר', 'קושר']).getDataRange().getValues().slice(1).forEach(function (r) { linked[String(r[0])] = true; });
    var res = { ok: true, role: who.role, team: who.team || '', setup: setup, from: from,
      teams: who.role === 'admin' ? staff.map(function (p) { return p.team; }).filter(function (t, i, l) { return t && l.indexOf(t) === i; }) : [],
      people: people.map(function (p) { return { name: p.name, team: p.team, lead: p.lead, cmd: !!p.cmd, city: cities[p.name] || '', linked: !!linked[p.name] }; }),
      rows: {}, closers: {}, pending: [], decided: [] };
    if (who.role === 'mem' && !setup[who.team]) { res.locked = true; return res; }
    dlRows_(tab).forEach(function (r) {
      if (r[0] < from || r[0] > to || !names[r[1]]) return;
      (res.rows[r[0]] = res.rows[r[0]] || {})[r[1]] = { s: r[3], w: r[4], duty: r[5], by: r[6] };
    });
    var fri = dlFriday_(from);
    dlRows_(ensureSheet('סוגרי שבת', DL_CLOSE_HEAD)).forEach(function (r) {
      if (r[0] === fri && (names[r[1]] || full)) (res.closers[fri] = res.closers[fri] || []).push(r[1]);
    });
    dlRows_(rq).forEach(function (r) {
      var q = { id: r[0], name: r[1], team: r[2], date: r[3], s: r[4], w: r[5], status: r[6], by: r[7] };
      if (r[6] === 'ממתין' && full && names[r[1]]) res.pending.push(q);
      if (mine && r[1] === who.name && r[6] !== 'ממתין' && r[10] !== 'כן') res.decided.push(q);
      if (mine && r[1] === who.name && r[6] === 'ממתין' && r[3] >= from && r[3] <= to) (res.mine_pending = res.mine_pending || []).push(q);
    });
    return res;
  }

  if (a === 'dl_set') {
    var p = person(clean(req.person)), date = dlDate_(req.date), s = clean(req.s), w = clean(req.w).slice(0, 40);
    var duty = DL_DUTY.indexOf(clean(req.duty)) >= 0 ? clean(req.duty) : '';
    if (!p || !date || DL_STATUS.indexOf(s) < 0) return { ok: false, error: 'bad mark' };
    var own = who.name && who.name === p.name, edit = dlCanEdit_(who, p);
    if (!own && !edit) return { ok: false, error: 'not your team' };
    if (who.role === 'mem' && !dlSetup_()[p.team]) return { ok: false, error: 'locked' };
    var cur = dlRows_(tab).filter(function (r) { return r[0] === date && r[1] === p.name; })[0];
    var rrows = rq.getDataRange().getDisplayValues(), now = new Date(), result = 'saved';
    if (edit || !cur || (cur[3] === s && cur[4] === w)) {
      dlUpsert_(tab, date, p.name, p.team, s, w, duty, by);
      // a request still waiting for this day is settled by the edit; the person sees it next time
      for (var i = 1; i < rrows.length; i++) {
        if (rrows[i][1] === p.name && rrows[i][3] === date && rrows[i][6] === 'ממתין') {
          rq.getRange(i + 1, 7, 1, 5).setValues([[own ? 'בוטל' : 'עודכן', own ? '' : by, rrows[i][8], now, own ? 'כן' : '']]);
        }
      }
    } else {
      // a change to a day already marked waits for the team lead or the commander
      for (var j = rrows.length - 1; j >= 1; j--) {
        if (rrows[j][1] === p.name && rrows[j][3] === date && rrows[j][6] === 'ממתין') rq.deleteRow(j + 1);
      }
      rq.appendRow([Utilities.getUuid().slice(0, 12), p.name, p.team, "'" + date, s, w, 'ממתין', '', now, '', '']);
      if (duty !== cur[5]) dlUpsert_(tab, date, p.name, p.team, cur[3], cur[4], duty, by);
      result = 'pending';
    }
    if (duty === 'מ.כונן') dlMakeCloser_(p, date, by);
    return { ok: true, result: result };
  }

  if (a === 'dl_decide') {
    if (who.role === 'mem') return { ok: false, error: 'not allowed' };
    var rows = rq.getDataRange().getDisplayValues();
    for (var k = 1; k < rows.length; k++) {
      if (rows[k][0] !== String(req.id || '') || rows[k][6] !== 'ממתין') continue;
      var pp = person(rows[k][1]);
      if (!pp || !dlCanEdit_(who, pp)) return { ok: false, error: 'not your team' };
      if (req.approve) {
        var old = dlRows_(tab).filter(function (r) { return r[0] === rows[k][3] && r[1] === pp.name; })[0];
        dlUpsert_(tab, rows[k][3], pp.name, pp.team, rows[k][4], rows[k][5], old ? old[5] : '', by);
      }
      rq.getRange(k + 1, 7, 1, 4).setValues([[req.approve ? 'אושר' : 'נדחה', by, rows[k][8], new Date()]]);
      return { ok: true };
    }
    return { ok: false, error: 'no such request' };
  }

  if (a === 'dl_seen') {  // the person saw the popup about their decided requests
    if (!who.name) return { ok: false, error: 'not allowed' };
    var ids = (req.ids || []).map(String), rr = rq.getDataRange().getDisplayValues();
    for (var m = 1; m < rr.length; m++) if (rr[m][1] === who.name && ids.indexOf(rr[m][0]) >= 0) rq.getRange(m + 1, 11).setValue('כן');
    return { ok: true };
  }

  if (a === 'dl_cities') {  // a team lead or commander fills the home cities; that opens the team's דוחלן
    if (who.role === 'mem') return { ok: false, error: 'not allowed' };
    var team = who.role === 'admin' ? clean(req.team) : who.team, list = req.cities || {};
    var ct = ensureSheet('ערי מגורים', DL_CITY_HEAD), crow = ct.getDataRange().getDisplayValues();
    staff.filter(function (x) { return x.team === team && list.hasOwnProperty(x.name); }).forEach(function (x) {
      var city = clean(list[x.name]).slice(0, 30), row = [x.name, x.team, city, by, new Date()], at = -1;
      for (var n = 1; n < crow.length; n++) if (crow[n][0] === x.name) at = n + 1;
      if (at > 0) ct.getRange(at, 1, 1, 5).setValues([row]); else ct.appendRow(row);
    });
    if (req.done) {
      var st = ensureSheet('דוחלן צוותים', DL_SETUP_HEAD), sr = findRow(st, 1, team);
      if (sr > 0) st.getRange(sr, 1, 1, 3).setValues([[team, 'כן', new Date()]]); else st.appendRow([team, 'כן', new Date()]);
    }
    return { ok: true };
  }

  if (a === 'dl_closer') {  // Shabbat closers, set by the team lead, the commander or the administration
    var pc = person(clean(req.person)), fri = dlFriday_(dlDate_(req.date) || '2000-01-07');
    if (!pc || !dlDate_(req.date) || !dlCanEdit_(who, pc)) return { ok: false, error: 'not your team' };
    if (req.on) dlMakeCloser_(pc, fri, by);
    else {
      var cl = ensureSheet('סוגרי שבת', DL_CLOSE_HEAD), cr = cl.getDataRange().getDisplayValues();
      for (var c = cr.length - 1; c >= 1; c--) if (cr[c][0] === fri && cr[c][1] === pc.name) cl.deleteRow(c + 1);
    }
    return { ok: true };
  }
  return { ok: false, error: 'unknown action' };
}

// A Shabbat closer (or מ.כונן, who closes Shabbat too) sleeps on base on Friday and Saturday.
function dlMakeCloser_(p, date, by) {
  var fri = dlFriday_(date), sat = dlAddDays_(fri, 1);
  var cl = ensureSheet('סוגרי שבת', DL_CLOSE_HEAD);
  if (!dlRows_(cl).some(function (r) { return r[0] === fri && r[1] === p.name; })) cl.appendRow(["'" + fri, p.name, p.team, by, new Date()]);
  var tab = ensureSheet('דוחלן', DL_HEAD), rows = dlRows_(tab);
  [fri, sat].forEach(function (d) {
    var cur = rows.filter(function (r) { return r[0] === d && r[1] === p.name; })[0];
    dlUpsert_(tab, d, p.name, p.team, 'בבסיס', '', cur ? cur[5] : '', by);
  });
}

// the notifications run must keep working even if the דוחלן part fails
function dlFeedSafe_() { try { return dlPushFeed_(); } catch (err) { return {}; } }

/** For the notifications run: decided requests the person hasn't seen, and how many wait for each team. */
function dlPushFeed_() {
  var out = { decided: [], waiting: {} };
  dlRows_(ensureSheet('דוחלן בקשות', DL_REQ_HEAD)).forEach(function (r) {
    if (r[6] === 'ממתין') out.waiting[r[2]] = (out.waiting[r[2]] || 0) + 1;
    else if ((r[6] === 'אושר' || r[6] === 'נדחה' || r[6] === 'עודכן') && r[10] !== 'כן') out.decided.push({ id: r[0], name: r[1], date: r[3], status: r[6] });
  });
  return out;
}

/** Run once from the editor (▶ setup) to create the private spreadsheet and approve access. */
function setup() {
  var ss = store();
  Logger.log('הגיליון הפרטי מוכן: ' + ss.getUrl());
}

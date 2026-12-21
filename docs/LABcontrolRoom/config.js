/* Settings for the lab-control app. Edit here after setup. */
window.CONFIG = {
  // Leave empty when the page is served by Google Apps Script (it talks to the script directly).
  // Fill with the Apps Script web-app URL (…/exec) only if the page is hosted elsewhere, e.g. GitHub Pages.
  API_URL: '',
  // The address the QR stickers open. Filled in after the app is deployed.
  PUBLIC_URL: 'https://techni-madrichim.github.io/maarechet-ishit/LABcontrolRoom/',
  // A reminder goes to whoever opened a lab if it is still open this many minutes later (set in the sheet's Settings too).
  REMIND_AFTER_MIN: 120,
  LATE_GRACE_MIN: 10,
  CLASSES: ["ט'1", "ט'2", "ט'3", "ט'4", "י'1", "י'2", "י'3", "י'4", "י\"א1", "י\"א2", "י\"א3", "י\"א4", "י\"ב1", "י\"ב2", "י\"ב3", "י\"ב4"],
  CHECKLIST: [
    'הציוד כובה ונותק מהחשמל',
    'המחשבים והמקרן כובו',
    'הציוד והכלים הוחזרו למקומם',
    'המעבדה נקייה ומסודרת',
    'החלונות, הדלתות והמזגן סגורים'
  ],
  FAULT_CATEGORIES: ['חשמל ותאורה', 'מחשבים ומקרן', 'ציוד מעבדה', 'ריהוט', 'מיזוג', 'ניקיון', 'בטיחות', 'אחר'],
  SEVERITIES: ['קלה', 'בינונית', 'חמורה, מונעת שימוש']
};

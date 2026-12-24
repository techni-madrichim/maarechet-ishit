"""Close reminders for the lab-control app (docs/LABcontrolRoom). Separate from push.py.

Runs from .github/workflows/lab-reminders.yml with the same two secrets as push.py
(PUSH_TOKEN, VAPID_PRIVATE_KEY). It asks the engine for labs still open past their reminder time,
sends a notification to the phones of whoever opened them, and marks each reminder as sent.
It never fails the run: every problem is printed and skipped.
"""

import json
import os
import urllib.request
from pathlib import Path
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parent.parent
CONFIG = json.loads((ROOT / "config.json").read_text(encoding="utf-8"))
APP = CONFIG.get("site_url", "").rstrip("/") + "/LABcontrolRoom/"
NAMES = {"219": "מעבדת רובוטיקה", "218": "מעבדת פניאומטיקה", "221": "מעבדת רחפנים", "220": "מעבדת הידראוליקה",
         "217": "מעבדת מנועים", "206": "מעבדת פיזיקה", "209": "כיתת מחשבים", "207": "כיתת מחשבים",
         "201": "מעבדת המרת אנרגיה", "202": "מעבדת חשמל ובקרה", "203": "מעבדת אלקטרוניקה", "204": "מעבדת אלקטרוניקה",
         "311": "מרחב למידה מתקדמת", "310": "מרחב למידה מתקדמת", "312": "מרחב למידה מתקדמת",
         "205": "מעבדת אלקטרוניקה", "208": "כיתת מחשבים", "210": "כיתת מחשבים"}


def api(payload):
    req = urllib.request.Request(CONFIG["api_url"], data=json.dumps(payload).encode(), method="POST",
                                 headers={"Content-Type": "text/plain"})
    with urllib.request.urlopen(req, timeout=60) as resp:
        return json.loads(resp.read().decode("utf-8"))


def vapid_sub():
    u = urlsplit(CONFIG.get("site_url") or "")
    return f"https://{u.hostname}" if u.hostname else "https://github.com"


def message(d):
    lab = f"{NAMES.get(d['labId'], 'מעבדה')} {d['labId']}"
    if d["kind"] == 1:
        return "תזכורת: דוח סגירת מעבדה", f"{lab} עדיין פתוחה על שמך. אם סיימת, לחיצה פותחת את דוח הסגירה."
    return "תזכורת שנייה: " + lab, "המעבדה עדיין רשומה כפתוחה על שמך. נא למלא דוח סגירה."


def main():
    token, key = os.environ.get("PUSH_TOKEN", ""), os.environ.get("VAPID_PRIVATE_KEY", "")
    if not (token and key and CONFIG.get("api_url")):
        print("lab reminders: not set up, skipping")
        return
    try:
        feed = api({"action": "lab_feed", "token": token})
    except Exception as e:  # noqa: BLE001
        print(f"lab reminders: engine not reachable ({type(e).__name__})")
        return
    if not feed.get("ok"):
        print("lab reminders: engine said " + str(feed.get("error")))
        return
    due = feed.get("due") or []
    print(f"lab reminders: {len(due)} due")
    if not due:
        return
    from pywebpush import WebPushException, webpush
    for d in due:
        title, body = message(d)
        data = json.dumps({"title": title, "body": body, "tag": f"lab-{d['id']}-{d['kind']}",
                           "link": APP + "?lab=" + d["labId"]}, ensure_ascii=False)
        sent = 0
        for sub in d.get("subs") or []:
            try:
                webpush(subscription_info=sub, data=data, vapid_private_key=key,
                        vapid_claims={"sub": vapid_sub()}, ttl=3600)
                sent += 1
            except WebPushException as e:
                code = getattr(e.response, "status_code", None)
                if code in (404, 410):
                    try:
                        api({"action": "lab_dropSub", "token": token, "endpoint": sub.get("endpoint", "")})
                    except Exception:  # noqa: BLE001
                        pass
                else:
                    print(f"lab reminders: one failed ({code})")
            except Exception as e:  # noqa: BLE001
                print(f"lab reminders: one failed ({type(e).__name__})")
        try:
            api({"action": "lab_mark", "token": token, "id": d["id"], "kind": d["kind"]})
        except Exception as e:  # noqa: BLE001
            print(f"lab reminders: could not mark ({type(e).__name__})")
        print(f"lab reminders: lab {d['labId']} reminder {d['kind']} sent to {sent} phone(s)")


if __name__ == "__main__":
    try:
        main()
    except Exception as e:  # noqa: BLE001 - this job must never fail the run
        print(f"lab reminders: stopped ({type(e).__name__}: {e})")

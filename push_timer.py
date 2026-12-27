"""Мэдэгдлийг яг цагт нь явуулах цаг баригч.

GitHub-ийн хуваарь хэдэн цагаар хоцордог тул timed-push.yml цаг тутам асаж, ойртсон
мэдэгдэл байвал энд яг цаг нь болтол хүлээнэ. Явуулсныг "sent-..." artifact-аар тэмдэглэнэ.
"""
import json
import os
import sys
import time
import urllib.request
from datetime import datetime, timedelta, timezone

DALIAN = timezone(timedelta(hours=8))
SITE_CLOSES = datetime(2027, 1, 2, 14, tzinfo=DALIAN)  # сайт хаагдсанаас хойш мэдэгдэл явахгүй
MAX_WAIT = timedelta(hours=5, minutes=30)  # GitHub-ийн нэг ажил 6 цагаас хэтрэхгүй


def events(now):
    """Ойрын мэдэгдлүүд: (түлхүүр, явуулах цаг, хэдий хүртэл хоцорч явуулж болох, агуулга)."""
    today = now.astimezone(DALIAN).replace(hour=0, minute=0, second=0, microsecond=0)
    for offset in (0, 1):
        day = today + timedelta(days=offset)
        if (day.month, day.day) == (1, 1):
            yield (f"newyear-{day:%Y}", day, timedelta(hours=8),
                   {"title": "Танд шинэ жилийн мэндчилгээ ирлээ ✦", "body": "Дарж нээгээрэй 🐱", "tag": "newyear"})
        # Агуулга хоосон бол send_push.py өдрийн зурхайг явуулна
        yield f"morning-{day:%Y-%m-%d}", day + timedelta(hours=8, minutes=30), timedelta(hours=3), {}


def pick(now, was_sent):
    for key, at, grace, message in sorted(events(now), key=lambda e: e[1]):
        if at < SITE_CLOSES and at - MAX_WAIT <= now <= at + grace and not was_sent(key):
            return key, at, message
    return None


def was_sent(key):
    url = f"https://api.github.com/repos/{os.environ['GITHUB_REPOSITORY']}/actions/artifacts?name=sent-{key}"
    req = urllib.request.Request(url, headers={"Authorization": f"Bearer {os.environ['GH_TOKEN']}", "Accept": "application/vnd.github+json"})
    return json.load(urllib.request.urlopen(req, timeout=30))["total_count"] > 0


def output(**values):
    with open(os.environ["GITHUB_OUTPUT"], "a", encoding="utf-8") as f:
        for name, value in values.items():
            f.write(f"{name}={value}\n")


def main():
    if sys.argv[1] == "wait":
        time.sleep(max(0, float(sys.argv[2]) - time.time()))
        print("Цаг боллоо:", datetime.now(DALIAN).isoformat())
        return
    now = datetime.now(timezone.utc)
    test = os.environ.get("TEST_SECONDS")
    if test:
        chosen = "test", now + timedelta(seconds=int(test)), {}
    else:
        chosen = pick(now, was_sent)
    if not chosen:
        print("Ойрын мэдэгдэл алга")
        return
    key, at, message = chosen
    print(f"{key}: {at.astimezone(DALIAN).isoformat()}-д явуулна")
    output(key=key, at=at.timestamp(), **message)


if __name__ == "__main__":
    main()

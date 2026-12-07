#!/usr/bin/env python3
"""Check that external links in pages and trees still resolve.

Usage:
    python3 tools/check_links.py            # check every link
    python3 tools/check_links.py --broken   # print only failures

Makes one HTTP request per unique URL (8 in parallel). No third-party dependencies.
"""
import json
import re
import sys
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
URL_RE = re.compile(r"\]\((https://[^)\s]+)\)")
HEADERS = {"User-Agent": "Mozilla/5.0 (link-check)", "Accept": "text/html,*/*"}


def collect():
    found = {}
    for md in sorted((ROOT / "content").glob("*.md")):
        for url in URL_RE.findall(md.read_text(encoding="utf-8")):
            found.setdefault(url.rstrip(".,"), set()).add(f"content/{md.name}")
    for tj in sorted((ROOT / "trees").glob("*.json")):
        try:
            tree = json.loads(tj.read_text(encoding="utf-8"))
        except Exception:  # noqa: BLE001
            continue

        def walk(obj):
            if isinstance(obj, dict):
                url = obj.get("url")
                if isinstance(url, str) and url.startswith("https://"):
                    found.setdefault(url, set()).add(f"trees/{tj.name}")
                for v in obj.values():
                    walk(v)
            elif isinstance(obj, list):
                for v in obj:
                    walk(v)

        walk(tree)
    return found


def check(url):
    target = url.split("#")[0]
    for method in ("HEAD", "GET"):
        try:
            req = urllib.request.Request(target, headers=HEADERS, method=method)
            with urllib.request.urlopen(req, timeout=25) as resp:
                final = resp.geturl()
                note = ""
                if "learn.microsoft.com" in target and final.rstrip("/") != target.rstrip("/"):
                    note = f"redirects to {final}"
                return url, resp.status, note
        except urllib.error.HTTPError as e:
            if method == "HEAD" and e.code in (403, 405, 429, 500, 503):
                continue
            return url, e.code, ""
        except Exception as e:  # noqa: BLE001
            if method == "HEAD":
                continue
            return url, 0, str(e)[:80]
    return url, 0, "no response"


def main():
    only_broken = "--broken" in sys.argv
    links = collect()
    bad = 0
    with ThreadPoolExecutor(max_workers=8) as pool:
        for url, status, note in pool.map(check, sorted(links)):
            ok = 200 <= status < 400
            if not ok:
                bad += 1
            if not ok or (note and not only_broken) or not only_broken and False:
                where = ", ".join(sorted(links[url]))
                print(f"{'BROKEN' if not ok else 'moved '} {status} {url}\n       in {where}{'  ' + note if note else ''}")
    print(f"{len(links)} unique links checked, {bad} broken")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())

#!/usr/bin/env python3
"""오피스 현황판 빌드 도구.

data/status.json 을 고친 뒤 이 스크립트를 돌리면 data/status.js 가 다시 만들어지고,
공개 페이지에 들어가면 안 되는 민감정보가 없는지 한 번 훑어 준다.

  python3 update_dashboard.py                     # 빌드 + 민감정보 스캔
  python3 update_dashboard.py --check             # 스캔만 (문제 있으면 종료코드 1)
  python3 update_dashboard.py --snapshot 11.30    # 스냅샷 날짜만 갱신
  python3 update_dashboard.py --set-badge dev "가동 중" green
"""
import argparse
import hashlib
import json
import re
import sys
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parent
SRC = ROOT / "data" / "status.json"
OUT = ROOT / "data" / "status.js"

# 공개 저장소(GitHub Pages)에 올리면 안 되는 것들 — 발견 시 빌드를 멈춘다.
PATTERNS = [
    ("이메일 주소", r"[\w.+-]+@[\w-]+\.[\w.-]+"),
    ("휴대전화 번호", r"(?:\+82[-\s]?)?0?1[016789][-\s.]?\d{3,4}[-\s.]?\d{4}"),
    ("주민등록번호", r"\b\d{6}[-\s]?[1-4]\d{6}\b"),
    ("계좌·카드 번호", r"\b\d{3,6}-\d{3,6}-\d{3,7}\b|\b\d{4}[\s]\d{4}[\s]\d{4}[\s]\d{4}\b"),
    ("계정번호(AWS 등 12자리)", r"\b\d{12}\b"),
    ("구체적 금액", r"₩\s?\d[\d,]*|\d{1,3}(?:,\d{3})+\s*원|\d{4,}\s*원"),
]

# data/status.json 밖에 손으로 적어 둔 정적 페이지도 같이 검사한다(2026-12-14 보안점검 반영).
#   예전에는 status.json 만 봐서, assets/agents-room/app.js 에 박힌 메일·AWS 계정번호·금액이
#   공개 페이지로 나가도 --check 가 통과했다.
PAGE_GLOBS = (
    "*.html",
    "assets/**/*.js",
    "assets/**/*.html",
    "chat/**/*.html",
    "chat/**/*.js",
    "storytoob/**/*.html",
    "storytoob/**/*.js",
    "storytoob/**/*.css",
)
SKIP_DIRS = {".git", "node_modules", "vendor", "__pycache__"}


def walk_strings(node, path="root"):
    """(경로, 문자열) 쌍을 모두 꺼낸다."""
    if isinstance(node, dict):
        for k, v in node.items():
            yield from walk_strings(v, f"{path}.{k}")
    elif isinstance(node, list):
        for i, v in enumerate(node):
            yield from walk_strings(v, f"{path}[{i}]")
    elif isinstance(node, str):
        yield path, node


def scan(data):
    hits = []
    for path, text in walk_strings(data):
        for name, pattern in PATTERNS:
            for m in re.finditer(pattern, text):
                hits.append((name, path, m.group(0), text))
    return hits


def page_files() -> list[Path]:
    """공개 페이지로 나가는 정적 파일 목록(중복 제거)."""
    found: dict[str, Path] = {}
    for pattern in PAGE_GLOBS:
        for path in ROOT.glob(pattern):
            if not path.is_file():
                continue
            parts = set(path.relative_to(ROOT).parts[:-1])
            if parts & SKIP_DIRS:
                continue
            found[str(path.relative_to(ROOT))] = path
    return [found[key] for key in sorted(found)]


def scan_pages() -> tuple[int, list[tuple[str, str, int, str]]]:
    """정적 페이지 파일을 줄 단위로 검사한다. (검사한 파일 수, 발견 목록)"""
    files = page_files()
    hits: list[tuple[str, str, int, str]] = []
    for path in files:
        try:
            text = path.read_text(encoding="utf-8")
        except (OSError, UnicodeDecodeError):
            continue
        for lineno, line in enumerate(text.splitlines(), 1):
            for name, pattern in PATTERNS:
                for m in re.finditer(pattern, line):
                    hits.append((name, str(path.relative_to(ROOT)), lineno, m.group(0)))
    return len(files), hits


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--check", action="store_true", help="빌드 없이 민감정보만 검사")
    ap.add_argument("--snapshot", help="스냅샷 날짜 (예: 11.30)")
    ap.add_argument("--set-badge", nargs=3, metavar=("PART_ID", "TEXT", "TONE"),
                    help="파트 배지 변경 (tone: plain|green|gold|red)")
    args = ap.parse_args()

    data = json.loads(SRC.read_text(encoding="utf-8"))

    if args.snapshot:
        data["snapshot"] = args.snapshot
        data["snapshotISO"] = datetime.now().date().isoformat()
        print(f"스냅샷 변경 → {args.snapshot}")

    if args.set_badge:
        pid, text, tone = args.set_badge
        target = [p for p in data["parts"] if p["id"] == pid]
        if not target:
            sys.exit(f"파트를 찾을 수 없어요: {pid} (가능: {', '.join(p['id'] for p in data['parts'])})")
        target[0]["badge"] = {"text": text, "tone": tone}
        print(f"배지 변경 → {pid}: {text} ({tone})")

    hits = scan(data)
    n_files, page_hits = scan_pages()
    if hits or page_hits:
        print("민감정보 의심 항목이 있어요. 공개 페이지에는 넣지 마세요:")
        for name, path, value, _ in hits:
            print(f"  - {name} · {path} · {value}")
        for name, path, lineno, value in page_hits:
            print(f"  - {name} · {path}:{lineno} · {value}")
        sys.exit(1)

    if args.check:
        print(f"민감정보 없음 ✓ (status.json + 페이지 파일 {n_files}개)")
        return

    SRC.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    js = "window.OFFICE_STATUS = " + json.dumps(data, ensure_ascii=False, indent=2) + ";\n"
    OUT.write_text(js, encoding="utf-8")

    # index.html 이 예전 status.js 캐시를 물지 않도록 내용 해시를 붙인다.
    ver = hashlib.sha1(js.encode("utf-8")).hexdigest()[:8]
    html_path = ROOT / "index.html"
    html = html_path.read_text(encoding="utf-8")
    html_new = re.sub(r'src="data/status\.js(?:\?v=[0-9a-f]+)?"', f'src="data/status.js?v={ver}"', html)
    if html_new != html:
        html_path.write_text(html_new, encoding="utf-8")

    n_parts = len(data["parts"])
    n_week = len(data["week"]["items"])
    print(f"빌드 완료 → {OUT.relative_to(ROOT)} (파트 {n_parts} · 주간 항목 {n_week} · 스냅샷 {data['snapshot']} · v={ver})")
    print(f"민감정보 없음 ✓ (페이지 파일 {n_files}개 검사)  ·  커밋 후 푸시하면 페이지에 반영돼요.")


if __name__ == "__main__":
    main()

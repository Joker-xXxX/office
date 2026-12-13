#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
OFFICE CHAT · 집 PC 워커
=========================================
GitHub 이슈(라벨 office-chat)를 5초마다 읽어서, 사용자 발언에 Codex·제미나이(Gemini CLI)가
번갈아 답하는 워커입니다. 서버비 0원 — 이 PC에서만 돕니다.

준비
  1) 이 폴더에 `token.txt` 를 만들고 GitHub 토큰(Personal Access Token) 한 줄만 붙여넣기
     (또는 환경변수 GITHUB_TOKEN / OFFICE_CHAT_TOKEN 사용)
  2) `start_office_worker.bat` 더블클릭

자주 쓰는 옵션
  --check        토큰·저장소·CLI 설치 상태만 점검하고 끝내기
  --once         한 바퀴만 돌고 끝내기
  --dry-run      GitHub에 게시하지 않고 "무엇을 할지"만 출력
  --issue 7      이슈 #7 하나만 보기
  --list         현재 열린 회의(이슈) 목록만 보기
  --no-lock      중복 실행 락을 잡지 않고 실행(디버깅용)
  --help         전체 옵션

상시 실행
  `run_forever_worker.bat` — 워커가 끝나면 5초 뒤 스스로 다시 켭니다.
  `setup_autostart_windows.bat` — PC에 로그인하면 위 파일이 자동으로 뜨게 등록합니다.

중복 실행 방지
  워커는 같은 폴더의 `worker.lock` 파일 락을 잡고 돌아서, 창을 두 번 켜도 하나만 돕니다.
  이미 돌고 있으면 안내를 남기고 종료 코드 3으로 끝납니다(재시작 루프도 3을 보면 멈춤).

표준 라이브러리만 사용합니다(pip 설치 필요 없음).
"""

from __future__ import annotations

import argparse
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time
import unicodedata
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timezone, timedelta

API = "https://api.github.com"
HERE = os.path.dirname(os.path.abspath(__file__))
KST = timezone(timedelta(hours=9))
VERSION = "1.3.0"
IS_WINDOWS = os.name == "nt"

# ---------------------------------------------------------------- 보안 기본값
# 공개 저장소(Joker-xXxX/office)는 GitHub 계정만 있으면 누구나 이슈에 댓글을 쓸 수 있다.
# 그래서 '표식(<!-- oc: -->)이 있으면 회의 발언'이 아니라 **신뢰한 사람의 댓글만** 회의 발언으로 인정한다.
TRUSTED_ASSOC = {"OWNER", "MEMBER", "COLLABORATOR"}
DEFAULT_ALLOWED_USERS = ("Joker-xXxX",)
# max(턴 수)를 사용자가 몇으로 적든 실제 실행 턴은 이 값을 넘지 않는다(공개 댓글로 60턴 태우기 방지)
HARD_MAX_TURNS = 8
# codex 는 샌드박스를 명시하지 않으면 PC 설정에 따라 쓰기까지 열린다 — 항상 읽기 전용으로 고정한다
CODEX_SANDBOX_ARGS = ("--sandbox", "read-only")
CODEX_DANGEROUS_FLAGS = {
    "--dangerously-bypass-approvals-and-sandbox",
    "--dangerously-bypass-approvals",
    "--full-auto",
    "--yolo",
}
# 자식 프로세스(CLI)에 넘길 환경변수 화이트리스트 — GITHUB_TOKEN·BOT_TOKEN 등을 상속하지 않는다
ENV_ALLOW = {
    "PATH", "PATHEXT", "SYSTEMROOT", "SYSTEMDRIVE", "WINDIR", "COMSPEC",
    "TEMP", "TMP", "HOME", "USERPROFILE", "APPDATA", "LOCALAPPDATA",
    "HOMEDRIVE", "HOMEPATH", "PROGRAMDATA", "PROGRAMFILES", "PROGRAMFILES(X86)",
    "COMMONPROGRAMFILES", "COMMONPROGRAMFILES(X86)", "PROGRAMW6432", "ALLUSERSPROFILE",
    "USERNAME", "USERDOMAIN", "PSMODULEPATH",
    "NUMBER_OF_PROCESSORS", "PROCESSOR_ARCHITECTURE", "PROCESSOR_IDENTIFIER",
    "PYTHONUTF8", "PYTHONIOENCODING", "NO_COLOR", "TERM", "LANG", "LC_ALL",
    "SHELL", "USER", "LOGNAME", "PWD", "TZ",
    "XDG_CONFIG_HOME", "XDG_CACHE_HOME", "XDG_DATA_HOME", "CODEX_HOME",
    "OPENAI_API_KEY", "OPENAI_BASE_URL", "OPENAI_ORG_ID", "OPENAI_MODEL",
    "GEMINI_API_KEY", "GOOGLE_API_KEY", "GOOGLE_GENAI_USE_VERTEXAI",
    "GOOGLE_CLOUD_PROJECT", "GOOGLE_CLOUD_LOCATION", "ANTHROPIC_API_KEY",
}
# 게시 직전에 가릴 비밀값 — 답변이 곧바로 공개 이슈에 올라간다
SECRET_PATTERNS = (
    (re.compile(r"\b\d{8,10}:[A-Za-z0-9_-]{30,}\b"), "[가린 봇 토큰]"),
    (re.compile(r"\bgithub_pat_[A-Za-z0-9_]{20,}"), "[가린 토큰]"),
    (re.compile(r"\bgh[pousr]_[A-Za-z0-9]{20,}"), "[가린 토큰]"),
    (re.compile(r"\bAIza[0-9A-Za-z_\-]{20,}"), "[가린 키]"),
    (re.compile(r"\bAQ\.[A-Za-z0-9_\-]{16,}"), "[가린 키]"),
    (re.compile(r"\bsk-(?:ant-)?[A-Za-z0-9_\-]{16,}"), "[가린 키]"),
    (re.compile(r"\beyJ[A-Za-z0-9_\-]{8,}\.[A-Za-z0-9_\-]{8,}\.[A-Za-z0-9_\-]{8,}"), "[가린 토큰]"),
    (re.compile(r"(?i)\bBearer\s+[A-Za-z0-9._\-]{16,}"), "Bearer [가린 토큰]"),
    (re.compile(r"(?i)\b([A-Z0-9_]*(?:TOKEN|SECRET|API_KEY|PASSWORD))\s*[=:]\s*\S{8,}"), r"\1=[가림]"),
    # 집 PC 사용자 폴더 경로 — 계정 이름이 드러난다
    (re.compile(r"[A-Za-z]:\\Users\\[^\\\s\"']+"), r"C:\\Users\\[가림]"),
    (re.compile(r"/home/[^/\s\"']+"), "/home/[가림]"),
    (re.compile(r"/Users/[^/\s\"']+"), "/Users/[가림]"),
)

# 프롬프트 전달
#   Windows 의 .cmd 래퍼(codex.CMD / gemini.cmd)는 여러 줄 인자를 첫 줄에서 잘라 버린다.
#   그래서 프롬프트는 인자가 아니라 표준입력(stdin)으로 통째로 넘기고, 안 되면 UTF-8 임시 파일을 읽히는 방식으로 넘긴다.
GEMINI_STDIN_HINT = "표준입력으로 받은 회의 지시문 전문을 그대로 따라 답하세요."
FILE_PROMPT_TEMPLATE = (
    "아래 파일에 이번 회의 지시문 전문이 있습니다. 그 파일을 읽고 지시대로 한국어로 답하세요: {prompt_file}"
)

# 중복 실행 방지 락
LOCK_FILENAME = "worker.lock"
# 락 파일에 적는 PID 칸 크기(바이트) — 자리수를 고정해 덮어쓰기만 하고 자르지 않는다
PID_FIELD = 12
# 이미 다른 워커가 돌고 있다는 뜻의 종료 코드 — run_forever_worker.bat 는 이 코드를 보면 재시작을 멈춘다
EXIT_ALREADY_RUNNING = 3

MARKER_RE = re.compile(r"<!--\s*oc:\s*(\{.*?\})\s*-->", re.S)
STOP_RE = re.compile(r"\[STOP\]", re.I)
ANSI_RE = re.compile(r"\x1b\[[0-9;]*[A-Za-z]")
# GitHub 이슈에 자동으로 다는 봇 계정(chatgpt-codex-connector[bot] 등) — 표식(<!-- oc: -->)이 없어도 사용자 발언이 아니다
BOT_LOGIN_RE = re.compile(r"\[bot\]$", re.I)
ALLOWED_SPEAKERS = ("USER", "PICKLE", "MUSE", "CODEX", "GEMINI", "SYSTEM", "BOT")
# 자기소개·인사로 시작하는 답(지시문이 전달되지 않았을 때의 전형적 증상)
GREETING_RE = re.compile(
    r"(참여하겠|확인했습니다|알겠습니다|무엇을 도와드릴|말씀해 ?주시면|말씀해 ?주세요|준비가 되었|준비되면|시작하겠습니다|기다리겠습니다)"
)

DEFAULTS = {
    "repo": "Joker-xXxX/office",
    "label": "office-chat",
    "stop_label": "stop",
    "poll_seconds": 5,
    "quiet_seconds": 30,
    "turn_gap_seconds": 2,
    "max_total_turns": 60,
    "history_comments": 12,
    "history_chars": 5200,
    "comment_char_cap": 12000,
    "user_text_chars": 1600,
    # 이 로그인(또는 author_association OWNER/MEMBER/COLLABORATOR)의 댓글만 회의 발언으로 인정한다
    "allowed_users": list(DEFAULT_ALLOWED_USERS),
    "persona": {
        "CODEX": (
            "개발·구현 담당. 코드 구조, 버그 원인, 실제로 돌아가는 구현안, 테스트 방법을 다룬다. "
            "추측과 사실을 구분해서 쓰고, 실행 가능한 명령이나 파일 경로를 함께 적는다."
        ),
        "GEMINI": (
            "기획·마케팅·리서치 담당. 시장/경쟁/타깃/메시지/채널 관점에서 판단하고, "
            "숫자와 근거를 붙이며, 무료·저비용 대안을 먼저 제안한다."
        ),
    },
    "agents": {
        "CODEX": {
            "enabled": True,
            # `-` 는 "프롬프트를 표준입력에서 읽어라"는 뜻(codex exec 공식 동작). 여러 줄이 잘리지 않는다.
            "cmd": ["codex", "exec", "--sandbox", "read-only", "--skip-git-repo-check", "-"],
            "fallbacks": [
                ["exec", "--sandbox", "read-only", "--skip-git-repo-check", "{file_prompt}"],
                ["exec", "--sandbox", "read-only", "{file_prompt}"],
            ],
            "timeout": 300,
            "cwd": "work",
        },
        "GEMINI": {
            "enabled": True,
            # 제미나이는 표준입력을 --prompt 앞에 붙여 주므로, 짧은 한 줄만 -p 로 주고 본문은 stdin 으로 보낸다.
            "cmd": ["gemini", "-p", GEMINI_STDIN_HINT],
            "fallbacks": [
                ["--prompt", GEMINI_STDIN_HINT],
                ["-p", "{file_prompt}"],
            ],
            "timeout": 240,
            "cwd": "work",
        },
    },
}


# ---------------------------------------------------------------- 유틸
def now_kst() -> datetime:
    return datetime.now(KST)


def say(msg: str, quiet: bool = False) -> None:
    stamp = now_kst().strftime("%H:%M:%S")
    line = f"[{stamp}] {msg}"
    print(line, flush=True)
    if quiet:
        return
    try:
        path = os.path.join(HERE, "worker.log")
        if os.path.exists(path) and os.path.getsize(path) > 2 * 1024 * 1024:
            os.replace(path, path + ".1")
        with open(path, "a", encoding="utf-8") as fh:
            fh.write(line + "\n")
    except Exception:
        pass


def clean(text: str) -> str:
    text = ANSI_RE.sub("", text or "")
    text = unicodedata.normalize("NFC", text)
    text = text.replace("\r\n", "\n")
    text = re.sub(r"\n{3,}", "\n\n", text)
    return text.strip()


def mask(token: str) -> str:
    if not token:
        return "(없음)"
    return token[:4] + "…" + token[-4:] + f" ({len(token)}자)"


def mask_secrets(text: str) -> str:
    """게시 직전 비밀값·집 PC 경로를 가린다 — 답변은 곧바로 공개 이슈에 올라간다."""
    out = text or ""
    for pattern, repl in SECRET_PATTERNS:
        out = pattern.sub(repl, out)
    return out


def normalize_logins(values) -> set[str]:
    """config.allowed_users(문자열/배열)를 소문자 로그인 집합으로."""
    if values is None:
        values = DEFAULT_ALLOWED_USERS
    if isinstance(values, str):
        values = [values]
    out = set()
    for value in values if isinstance(values, (list, tuple, set)) else []:
        name = str(value or "").strip().lstrip("@").lower()
        if name:
            out.add(name)
    return out


def allowed_users(cfg: dict | None) -> set[str]:
    return normalize_logins((cfg or {}).get("allowed_users") if cfg else DEFAULT_ALLOWED_USERS)


def load_config(path: str | None) -> dict:
    cfg = json.loads(json.dumps(DEFAULTS))  # deep copy
    candidates = [path] if path else [os.path.join(HERE, "config.json")]
    for cand in candidates:
        if cand and os.path.exists(cand):
            try:
                with open(cand, "r", encoding="utf-8") as fh:
                    user = json.load(fh)
                deep_merge(cfg, user)
                say(f"config: {cand}")
            except Exception as exc:
                say(f"config 읽기 실패({cand}): {exc} — 기본값 사용")
    return cfg


def deep_merge(base: dict, extra: dict) -> dict:
    for key, val in extra.items():
        if isinstance(val, dict) and isinstance(base.get(key), dict):
            deep_merge(base[key], val)
        else:
            base[key] = val
    return base


def resolve_token(args) -> str:
    token = (args.token or "").strip()
    if token:
        return token
    for env in ("GITHUB_TOKEN", "OFFICE_CHAT_TOKEN", "GH_TOKEN"):
        val = (os.environ.get(env) or "").strip()
        if val:
            return val
    home = os.path.expanduser("~")
    for path in (
        os.path.join(HERE, "token.txt"),
        os.path.join(home, ".office_chat_token"),
        os.path.join(HERE, ".office_chat_token"),
    ):
        if os.path.exists(path):
            try:
                with open(path, "r", encoding="utf-8-sig") as fh:
                    for line in fh:
                        line = line.strip()
                        if line and not line.startswith("#"):
                            return line
            except Exception:
                pass
    return ""


# ---------------------------------------------------------------- 중복 실행 방지 락
#  워커가 두 개 동시에 돌면 같은 사용자 발언에 두 번 답할 수 있어서, 파일 락 하나로 하나만 통과시킨다.
#    · Windows: msvcrt.locking(LK_NBLCK) / Linux·macOS: fcntl.flock(LOCK_EX | LOCK_NB)
#    · 락을 잡은 프로세스가 죽으면 OS 가 자동으로 풀어 준다(남은 락 파일은 다음 프로세스가 덮어씀)
#    · 이미 잡혀 있으면 안내 후 종료 코드 3 — run_forever_worker.bat 는 3 을 보면 재시작하지 않는다
if os.name == "nt":  # pragma: no cover - Windows 전용 분기
    import msvcrt
else:
    import fcntl


class AlreadyRunning(RuntimeError):
    """다른 프로세스가 이미 락을 잡고 있다."""

    def __init__(self, pid: int | None, path: str):
        self.pid = pid
        self.path = path
        super().__init__(f"이미 실행 중 (PID {pid or '?'})")


def lock_path() -> str:
    """락 파일 경로 — 워커와 같은 폴더의 worker.lock."""
    return os.path.join(HERE, LOCK_FILENAME)


def _lock_open(path: str) -> int:
    return os.open(path, os.O_RDWR | os.O_CREAT, 0o644)


def _lock_prepare(fd: int) -> None:
    """0바이트 파일에서 msvcrt.locking 이 실패하는 경우가 있어 PID 칸만큼 자리를 만들어 둔다."""
    try:
        if os.fstat(fd).st_size >= PID_FIELD:
            return
        os.lseek(fd, 0, os.SEEK_SET)
        os.write(fd, b" " * (PID_FIELD - 1) + b"\n")
    except OSError:
        pass


def _lock_take(fd: int) -> None:
    """비차단 락 — 이미 잡혀 있으면 OSError."""
    if os.name == "nt":  # pragma: no cover - Windows 전용 분기
        os.lseek(fd, 0, os.SEEK_SET)
        msvcrt.locking(fd, msvcrt.LK_NBLCK, 1)
    else:
        fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)


def _lock_drop(fd: int) -> None:
    if os.name == "nt":  # pragma: no cover - Windows 전용 분기
        os.lseek(fd, 0, os.SEEK_SET)
        msvcrt.locking(fd, msvcrt.LK_UNLCK, 1)
    else:
        fcntl.flock(fd, fcntl.LOCK_UN)


def _lock_pid(fd: int) -> int | None:
    """락 파일에 적힌 PID(안내 문구용). Windows 는 잡힌 구간을 못 읽어 None 일 수 있다."""
    try:
        os.lseek(fd, 0, os.SEEK_SET)
        raw = os.read(fd, PID_FIELD)
        value = int(raw.decode("ascii", "ignore").strip() or "0")
        return value or None
    except (OSError, ValueError):
        return None


def _lock_write_pid(fd: int) -> None:
    try:
        os.lseek(fd, 0, os.SEEK_SET)
        os.write(fd, f"{os.getpid():>{PID_FIELD - 1}}\n".encode("ascii"))
    except OSError:
        pass


class InstanceLock:
    """잡아 둔 락 — release() 하거나 프로세스가 끝나면 풀린다."""

    def __init__(self, path: str, fd: int):
        self.path = path
        self.pid = os.getpid()
        self._fd: int | None = fd

    def release(self) -> None:
        fd, self._fd = self._fd, None
        if fd is None:
            return
        try:
            _lock_drop(fd)
        except OSError:
            pass
        try:
            os.close(fd)
        except OSError:
            pass

    def __enter__(self) -> "InstanceLock":
        return self

    def __exit__(self, *_exc) -> None:
        self.release()

    def __del__(self):  # pragma: no cover - 인터프리터 종료 경로
        try:
            self.release()
        except Exception:
            pass


def acquire_lock(path: str | None = None) -> InstanceLock:
    """락을 잡는다. 다른 프로세스가 잡고 있으면 AlreadyRunning."""
    target = path or lock_path()
    fd = _lock_open(target)
    _lock_prepare(fd)
    try:
        _lock_take(fd)
    except OSError as exc:
        pid = _lock_pid(fd)
        try:
            os.close(fd)
        except OSError:
            pass
        raise AlreadyRunning(pid, target) from exc
    _lock_write_pid(fd)
    return InstanceLock(target, fd)


def lock_status(path: str | None = None) -> tuple[bool, int | None]:
    """점검용 — 락이 잡혀 있는지만 확인하고 바로 놓는다. (실행 중 여부, PID)

    파일이 없으면 비어 있는 것으로 본다(점검 중에 락 파일을 새로 만들지 않는다).
    """
    target = path or lock_path()
    if not os.path.exists(target):
        return False, None
    try:
        fd = _lock_open(target)
    except OSError:
        return False, None
    _lock_prepare(fd)
    try:
        _lock_take(fd)
    except OSError:
        pid = _lock_pid(fd)
        try:
            os.close(fd)
        except OSError:
            pass
        return True, pid
    try:
        _lock_drop(fd)
    except OSError:
        pass
    try:
        os.close(fd)
    except OSError:
        pass
    return False, None


# ---------------------------------------------------------------- GitHub
class GitHub:
    def __init__(self, token: str, repo: str, label: str = "office-chat"):
        self.token = token
        self.repo = repo
        self.label = label
        self.etags: dict[str, str] = {}
        self.cache: dict[str, object] = {}
        self.rate = None

    def _request(self, method: str, path: str, body=None, etag_key: str | None = None):
        url = API + path
        headers = {
            "Accept": "application/vnd.github+json",
            "X-GitHub-Api-Version": "2022-11-28",
            "User-Agent": "office-chat-worker/" + VERSION,
        }
        if self.token:
            headers["Authorization"] = f"Bearer {self.token}"
        if etag_key and etag_key in self.etags:
            headers["If-None-Match"] = self.etags[etag_key]
        data = None
        if body is not None:
            data = json.dumps(body).encode("utf-8")
            headers["Content-Type"] = "application/json"

        req = urllib.request.Request(url, data=data, headers=headers, method=method)
        try:
            with urllib.request.urlopen(req, timeout=40) as res:
                self._read_rate(res.headers)
                raw = res.read().decode("utf-8", "replace")
                parsed = json.loads(raw) if raw.strip() else None
                if etag_key:
                    tag = res.headers.get("ETag")
                    if tag:
                        self.etags[etag_key] = tag
                        self.cache[etag_key] = parsed
                return 200, parsed
        except urllib.error.HTTPError as err:
            self._read_rate(err.headers)
            if err.code == 304:
                return 304, self.cache.get(etag_key)
            detail = ""
            try:
                payload = json.loads(err.read().decode("utf-8", "replace"))
                detail = payload.get("message", "") or ""
            except Exception:
                pass
            if err.code in (401, 403) and "rate limit" in detail.lower():
                raise RateLimited(detail)
            raise ApiError(err.code, detail or f"HTTP {err.code}")
        except urllib.error.URLError as err:
            raise NetworkError(str(err.reason))

    def _read_rate(self, headers) -> None:
        if not headers:
            return
        rem = headers.get("X-RateLimit-Remaining")
        reset = headers.get("X-RateLimit-Reset")
        if rem is not None:
            self.rate = {
                "remaining": int(rem),
                "reset": int(reset) if reset else 0,
            }

    # -- 편의 -------------------------------------------------------
    def get(self, path, etag_key=None):
        return self._request("GET", path, None, etag_key)

    def post(self, path, body):
        return self._request("POST", path, body)

    def patch(self, path, body):
        return self._request("PATCH", path, body)

    def delete(self, path):
        return self._request("DELETE", path)

    def issues(self, state="open"):
        q = urllib.parse.urlencode(
            {"state": state, "labels": self.label, "per_page": 30, "sort": "updated", "direction": "desc"}
        )
        path = f"/repos/{self.repo}/issues?{q}"
        return self.get(path, etag_key=f"issues:{state}")

    def comments(self, number: int):
        # GitHub 이슈 댓글은 항상 오래된 순으로 온다(sort/direction 미지원). 최대 5페이지까지 이어 받는다.
        out = []
        page = 1
        while page <= 5:
            path = f"/repos/{self.repo}/issues/{number}/comments?per_page=100&page={page}"
            status, data = self.get(path, etag_key=f"comments:{number}:{page}")
            data = data or []
            out.extend(data)
            if len(data) < 100:
                break
            page += 1
        return 200, out


class ApiError(Exception):
    def __init__(self, status: int, message: str):
        super().__init__(f"GitHub {status}: {message}")
        self.status = status
        self.message = message


class RateLimited(Exception):
    pass


class NetworkError(Exception):
    pass


class AgentError(Exception):
    pass


# ---------------------------------------------------------------- 파싱
def is_bot_author(c: dict) -> bool:
    """사람이 쓴 댓글이 아니라 GitHub 봇 계정이 단 댓글인지.

    `chatgpt-codex-connector[bot]`, `github-actions[bot]` 처럼 로그인이 [bot] 으로 끝나거나
    user.type 이 Bot 이면 봇으로 본다. 이런 댓글에는 우리 표식(<!-- oc: -->)이 없어서
    예전에는 사용자 발언으로 읽혔고, 턴 계산이 0 으로 되감기는 원인이었다.
    """
    user = c.get("user") or {}
    login = str(user.get("login") or "")
    if BOT_LOGIN_RE.search(login):
        return True
    return str(user.get("type") or "").strip().lower() == "bot"


def trusted_author(c: dict, allowed: set[str] | None = None) -> bool:
    """GitHub 이 준 author_association 이 OWNER/MEMBER/COLLABORATOR 이거나, config 의 허용 로그인이면 신뢰한다.

    공개 저장소에서는 누구나 댓글을 쓸 수 있으므로, 댓글 본문에 손으로 적은 표식만으로는
    회의 발언이 될 수 없다. 작성자를 확인하지 못한 댓글은 BOT(회의와 무관)으로 본다.
    """
    allowed = normalize_logins(DEFAULT_ALLOWED_USERS) if allowed is None else allowed
    assoc = str(c.get("author_association") or "").strip().upper()
    if assoc in TRUSTED_ASSOC:
        return True
    login = str((c.get("user") or {}).get("login") or "").strip().lstrip("@").lower()
    return bool(login) and login in allowed


def parse_comment(c: dict, allowed: set[str] | None = None) -> dict:
    body = c.get("body") or ""
    meta = {}
    match = MARKER_RE.search(body)
    if match:
        try:
            meta = json.loads(match.group(1))
        except Exception:
            meta = {}
        speaker = str(meta.get("s") or "USER").upper()
        if speaker not in ALLOWED_SPEAKERS:
            speaker = "USER"
    else:
        # 표식이 없는 댓글: 봇 계정이면 BOT(회의와 무관), 사람이면 USER
        speaker = "BOT" if is_bot_author(c) else "USER"
    # 작성자를 확인하지 못한 댓글(외부인·표식 위조)은 회의 발언이 아니다.
    if speaker != "BOT" and not trusted_author(c, allowed):
        speaker = "BOT"
        meta = {}
    targets = meta.get("to") or []
    if isinstance(targets, str):
        targets = [targets]
    targets = [str(t).upper() for t in targets]
    text = MARKER_RE.sub("", body).strip()
    return {
        "id": c.get("id"),
        "speaker": speaker,
        "author": ((c.get("user") or {}).get("login") or "?"),
        "created": c.get("created_at") or "",
        "body": body,
        "text": text,
        "targets": targets,
        "max": int(meta.get("max") or 0),
        "url": c.get("html_url") or "",
    }


def label_names(issue: dict) -> set:
    return {str(l.get("name", "")).lower() for l in (issue.get("labels") or [])}


def meeting_comments(comments: list, allowed: set[str] | None = None) -> list:
    """회의에 참여하는 발언만 고른다 — 외부 봇 댓글·외부인 댓글(BOT)은 빼고 사용자·AI 발언만 남긴다."""
    parsed = []
    for c in comments or []:
        item = parse_comment(c, allowed)
        if item["speaker"] == "BOT":
            continue
        parsed.append(item)
    return parsed


# ---------------------------------------------------------------- 판단
def decide(issue: dict, comments: list, cfg: dict) -> dict | None:
    """지금 답할 차례인지 판단한다. 답할 게 없으면 None."""
    agents_cfg = cfg["agents"]
    enabled = [name for name, spec in agents_cfg.items() if spec.get("enabled", True)]

    parsed = meeting_comments(comments, allowed_users(cfg))
    if not parsed:
        return None

    # 마지막 사용자 발언 찾기
    last_user = None
    for idx in range(len(parsed) - 1, -1, -1):
        if parsed[idx]["speaker"] == "USER":
            last_user = idx
            break
    if last_user is None:
        return None

    user_msg = parsed[last_user]
    if STOP_RE.search(user_msg["body"]):
        return None
    if user_msg["max"] <= 0:
        return None

    after = [p for p in parsed[last_user + 1:] if p["speaker"] in ("CODEX", "GEMINI", "PICKLE", "MUSE")]
    ai_after = [p for p in after if p["speaker"] in enabled]

    # 턴 상한: 사용자가 적은 max · config max_total_turns · 하드 상한(8) 중 가장 작은 값
    try:
        cfg_cap = int(cfg.get("max_total_turns") or HARD_MAX_TURNS)
    except (TypeError, ValueError):
        cfg_cap = HARD_MAX_TURNS
    cap = min(int(user_msg["max"]), cfg_cap, HARD_MAX_TURNS)
    if cap <= 0 or len(ai_after) >= cap:
        return None

    targets = [t for t in (user_msg["targets"] or ["CODEX"]) if t in enabled]
    if not targets:
        return None
    if len(targets) == 1 and len(ai_after) >= 1:
        # 한 명만 지목되면 한 번만 답한다(혼잣말 방지)
        return None

    counts = {name: 0 for name in targets}
    for p in ai_after:
        if p["speaker"] in counts:
            counts[p["speaker"]] += 1
    best = min(targets, key=lambda n: (counts[n], targets.index(n)))

    # 같은 턴이 이미 있으면 중복 게시 금지
    return {
        "agent": best,
        "turn": len(ai_after) + 1,
        "cap": cap,
        "user_text": user_msg["text"],
        "history": parsed[max(0, last_user - cfg["history_comments"]):],
        "last_comment_id": parsed[-1]["id"],
    }


def strip_chrome(body: str) -> str:
    """댓글에 붙는 화면용 장식(→ 대상 표시, `**CODEX** · 1턴`, <sub>푸터</sub>)을 떼어 낸다."""
    body = re.sub(r"^\*\*→[^\n]*\*\*\n*", "", body or "")
    body = re.sub(r"^\*\*[A-Z]+\*\* · [^\n]*\n*", "", body)
    body = re.sub(r"<sub>[\s\S]*?</sub>", "", body)
    body = re.sub(r"^\[STOP\][^\n]*\n*", "[STOP] ", body)
    return body.strip()


def build_prompt(issue: dict, plan: dict, cfg: dict) -> str:
    agent = plan["agent"]
    persona = cfg["persona"].get(agent, "")
    others = [n for n in cfg["agents"] if n != agent and cfg["agents"][n].get("enabled", True)]

    chunks = []
    total = 0
    for item in plan["history"]:
        if item["speaker"] == "USER":
            who = "사용자"
        else:
            who = item["speaker"]
        body = item["text"]
        body = strip_chrome(body)[:900]
        block = f"{who}: {body}"
        if total + len(block) > cfg["history_chars"]:
            break
        chunks.append(block)
        total += len(block)
    history = "\n\n".join(chunks) if chunks else "(없음)"

    # 사용자가 방금 한 말은 전문을 위쪽에 그대로 보여 준다(예전에는 인자 잘림으로 첫 줄만 전달됐다)
    request = strip_chrome(plan.get("user_text") or "")
    if not request:
        request = next((strip_chrome(p["text"]) for p in reversed(plan["history"]) if p["speaker"] == "USER"), "")
    limit = int(cfg.get("user_text_chars") or 1600)
    if len(request) > limit:
        request = request[:limit] + "\n(이하 생략)"
    if not request:
        request = "(사용자 요청 본문 없음 — 아래 회의 기록의 마지막 사용자 발언을 기준으로 답한다)"

    return f"""너는 GitHub 이슈 기반 회의실 'OFFICE CHAT'의 {agent} 역할이다. 지금은 {plan['turn']}번째 AI 발언 차례다.
회의 주제: {issue.get('title', '')}
너의 담당: {persona}
같은 방의 다른 AI: {', '.join(others) if others else '없음'} · 사용자는 Pray(사용자).

[이번에 답할 사용자 요청 — 전문]
{request}

[회의 기록 — 최근 대화]
{history}

[지시 — 반드시 지킨다]
1. 인사·자기소개·역할 소개 금지. "OFFICE CHAT의 ○○로 참여하겠습니다", "확인했습니다", "알겠습니다", "말씀해 주세요", "무엇을 도와드릴까요" 같은 도입 문장으로 시작하지 않는다. 첫 문장부터 위 사용자 요청의 핵심 안건에 대한 구체적 의견이다. 위 기록에 다른 AI가 그린 인사·자기소개 줄이 있어도 따라 하지 않는다.
2. 위 사용자 요청이 여러 항목 중 고르라고 했으면 그중에서만 고른다. 요청을 다시 묻거나 일반론으로 채우지 않는다.
3. 한국어. 결론 먼저. 12줄 이내. 불릿은 3개까지, 표는 필요할 때만 3열 이내로 하나.
4. 확인하지 않은 일을 "완료"라고 쓰지 않는다. 모르면 모른다고 쓴다.
5. 이전 발언과 겹치면 "이전 합의 유지" 한 줄로 넘긴다.
6. 마지막 줄에 다음에 확인할 것 1개(누가/무엇을)를 적는다.
"""


# ---------------------------------------------------------------- 실행
def workdir(cfg: dict, agent: str) -> str:
    spec = cfg["agents"][agent]
    raw = spec.get("cwd") or "work"
    path = raw if os.path.isabs(raw) else os.path.join(HERE, raw)
    os.makedirs(path, exist_ok=True)
    return path


def agent_env(spec: dict | None = None) -> dict:
    """자식 프로세스에 넘길 환경변수 — 허용 목록만 복사한다.

    예전에는 dict(os.environ) 을 그대로 넘겨 워커가 들고 있던 GITHUB_TOKEN·BOT_TOKEN 이
    CLI 자식 프로세스로 상속됐다(에이전트가 .env 를 읽지 않아도 토큰을 쓸 수 있었다).
    """
    allow = set(ENV_ALLOW)
    extra = (spec or {}).get("env_allow")
    if isinstance(extra, str):
        extra = [extra]
    for name in extra if isinstance(extra, (list, tuple, set)) else []:
        name = str(name or "").strip()
        if name:
            allow.add(name)
    env = {k: v for k, v in os.environ.items() if k.upper() in allow}
    env.setdefault("PYTHONUTF8", "1")
    env.setdefault("NO_COLOR", "1")
    env.setdefault("TERM", "dumb")
    return env


def harden_agent_args(exe_name: str, argv: list) -> list:
    """CLI 인자를 안전한 쪽으로 고정한다(설정 파일이 낡았어도 적용된다).

    · codex : `--sandbox read-only` 를 반드시 넣고, 샌드박스를 끄는 위험한 플래그는 뺀다
    · gemini: `--yolo` 를 뺀다(비대화형 -p 는 기본적으로 셸·편집 도구를 빼 준다)
    """
    name = os.path.basename(str(exe_name or "")).lower()
    out = [str(a) for a in argv]
    cleaned: list = []
    skip_next = False
    for arg in out:
        if skip_next:
            skip_next = False
            continue
        low = arg.strip().lower()
        if low in CODEX_DANGEROUS_FLAGS:
            continue
        if low in ("-s", "--sandbox"):          # 기존 값은 버리고 아래에서 read-only 로 다시 넣는다
            skip_next = True
            continue
        if low.startswith("--sandbox=") or low.startswith("--approval-mode=yolo"):
            continue
        cleaned.append(arg)
    if "codex" not in name:
        return cleaned
    if any(a.strip().lower() == "--sandbox" for a in cleaned):
        return cleaned
    for idx, arg in enumerate(cleaned):
        if arg.strip().lower() in ("exec", "e"):
            return cleaned[:idx + 1] + list(CODEX_SANDBOX_ARGS) + cleaned[idx + 1:]
    return list(CODEX_SANDBOX_ARGS) + cleaned


def locate(name: str) -> str | None:
    return shutil.which(name)


def build_invocation(args, prompt: str, prompt_file: str, file_template: str, is_windows: bool | None = None):
    """시도할 인자 목록을 실제 실행 인자로 바꾸고, 표준입력으로 넘길 본문을 함께 돌려 준다.

    placeholders:
      {prompt}      프롬프트 원문을 그대로 인자에 넣기 (한 줄일 때만)
      {prompt_file} 프롬프트를 담은 UTF-8 임시 파일의 경로
      {file_prompt} "그 파일을 읽고 답하라" 한 줄 지시 + 파일 경로
    세 자리표시자가 모두 없으면 프롬프트 본문을 표준입력(stdin)으로 넘긴다.

    Windows 의 .cmd 래퍼는 여러 줄 인자를 첫 줄에서 잘라 버리기 때문에, 여러 줄 프롬프트는
    인자로 넣지 않고 파일 지시 한 줄로 바꿔 넘긴다(이게 끊김의 근본 해결).
    """
    win = IS_WINDOWS if is_windows is None else bool(is_windows)
    joined = [str(a) for a in args]
    has_file = any(("{prompt_file}" in a) or ("{file_prompt}" in a) for a in joined)
    has_inline = any("{prompt}" in a for a in joined)
    file_line = file_template.replace("{prompt_file}", prompt_file or "")
    multiline = "\n" in prompt.strip()

    argv: list[str] = []
    for arg in joined:
        if "{file_prompt}" in arg:
            arg = arg.replace("{file_prompt}", file_line)
        if "{prompt_file}" in arg:
            arg = arg.replace("{prompt_file}", prompt_file or "")
        if "{prompt}" in arg:
            arg = arg.replace("{prompt}", (file_line if (win and multiline) else prompt))
        argv.append(arg)

    stdin_text = None if (has_file or has_inline) else prompt
    return argv, stdin_text


def looks_like_greeting(text: str) -> bool:
    """답이 회의 내용이 아니라 인사·자기소개로 시작하는지(프롬프트가 잘못 전달됐을 때의 증상)."""
    lines = (text or "").strip().splitlines()
    first = lines[0].strip() if lines else ""
    if not first or len(first) > 200:
        return False
    return bool(GREETING_RE.search(first))


def _write_prompt_file(cwd: str, agent: str, prompt: str) -> str:
    """프롬프트를 UTF-8 파일로 쓴다(CLI 가 읽을 수 있게 작업 폴더 안에). 실패하면 시스템 임시폴더로."""
    name = f"prompt-{agent.lower()}-{os.getpid()}-{int(time.time() * 1000)}.md"
    for folder in (cwd, tempfile.gettempdir()):
        path = os.path.join(folder, name)
        try:
            with open(path, "w", encoding="utf-8", newline="") as fh:
                fh.write(prompt)
            return path
        except OSError:
            continue
    return ""


def run_agent(agent: str, prompt: str, cfg: dict) -> str:
    spec = cfg["agents"][agent]
    base_cmd = list(spec.get("cmd") or [])
    if not base_cmd:
        raise AgentError(f"{agent}: cmd 설정이 비어 있습니다")
    exe_name = base_cmd[0]
    exe = spec.get("path") or locate(exe_name)
    if not exe:
        raise AgentError(
            f"{agent}: '{exe_name}' 명령을 찾지 못했습니다. PATH 확인 또는 config.json의 agents.{agent}.path 지정"
        )

    attempts = [base_cmd[1:]] + [list(x) for x in (spec.get("fallbacks") or [])]
    timeout = int(spec.get("timeout") or 240)
    cwd = workdir(cfg, agent)
    env = agent_env(spec)
    file_template = str(spec.get("file_prompt") or FILE_PROMPT_TEMPLATE)
    short_retry = int(spec.get("short_answer_chars", 60) or 0)
    prompt_file = _write_prompt_file(cwd, agent, prompt)

    last_err = ""
    try:
        for idx, args in enumerate(attempts):
            argv, stdin_text = build_invocation(args, prompt, prompt_file, file_template)
            cmd = [exe] + harden_agent_args(exe_name, [str(a) for a in argv])
            kwargs = dict(
                cwd=cwd,
                env=env,
                stdout=subprocess.PIPE,
                stderr=subprocess.PIPE,
                text=True,
                encoding="utf-8",
                errors="replace",
                timeout=timeout,
            )
            if stdin_text is None:
                kwargs["stdin"] = subprocess.DEVNULL
            else:
                kwargs["input"] = stdin_text
            try:
                proc = subprocess.run(cmd, **kwargs)
            except subprocess.TimeoutExpired:
                raise AgentError(f"{agent}: {timeout}초 안에 응답이 없어 중단했습니다")
            except OSError as exc:
                raise AgentError(f"{agent}: 실행 실패 — {exc}")

            out = clean(proc.stdout)
            err = clean(proc.stderr)
            if proc.returncode == 0 and out:
                # 지시문이 긴데 인사·자기소개로 시작하거나 너무 짧으면 다른 전달 방식으로 한 번 더
                suspicious = looks_like_greeting(out) or (short_retry and len(out) < short_retry)
                if suspicious and len(prompt) > 120 and idx < len(attempts) - 1:
                    last_err = f"{agent}: 인사·짧은 답변({len(out)}자) — {out[:80]}"
                    say(f"  ↻ {agent} 인사만 한 답변이라 다른 전달 방식으로 재시도", quiet=True)
                    continue
                return out
            if proc.returncode == 0 and not out:
                last_err = f"{agent}: 출력이 비어 있습니다. stderr={err[:200]}"
            else:
                last_err = f"{agent}: exit={proc.returncode} {err[-300:] or out[-300:]}"

            retryable = any(
                word in (err + out).lower()
                for word in (
                    "unexpected argument",
                    "unexpected value",
                    "unrecognized",
                    "unknown",
                    "invalid option",
                    "invalid value",
                    "usage:",
                    "no prompt provided",
                )
            )
            if idx < len(attempts) - 1 and retryable:
                say(f"  ↻ {agent} 옵션 거부 → 다른 형식으로 재시도", quiet=True)
                continue
            break
    finally:
        if prompt_file:
            try:
                os.remove(prompt_file)
            except OSError:
                pass
    raise AgentError(last_err or f"{agent}: 알 수 없는 실패")


def post_reply(gh: GitHub, number: int, agent: str, turn: int, text: str, cfg: dict) -> str:
    text = mask_secrets(text[: cfg["comment_char_cap"]])
    marker = json.dumps({"s": agent, "t": turn}, separators=(",", ":"))
    body = f"<!-- oc:{marker} -->\n**{agent}** · {turn}턴\n\n{text}\n\n<sub>🤖 office-worker · {now_kst():%m-%d %H:%M} KST</sub>"
    gh.post(f"/repos/{gh.repo}/issues/{number}/comments", {"body": body})
    return body


# ---------------------------------------------------------------- 상태 출력
def delivery_label(spec: dict) -> str:
    """점검 표시용 — 프롬프트를 어떤 방식으로 넘기는지 한 줄로."""
    args = [str(a) for a in (spec.get("cmd") or [])]
    if any(("{prompt_file}" in a) or ("{file_prompt}" in a) for a in args):
        return "파일(UTF-8 임시파일) — 여러 줄 안전"
    if any("{prompt}" in a for a in args):
        return "인자(구형 설정) — 여러 줄이면 자동으로 파일 전달로 바꿈"
    return "stdin(표준입력) — 여러 줄 안전"


def show_check(gh: GitHub, token: str, cfg: dict) -> int:
    print("=" * 58)
    print(f"OFFICE CHAT 워커 점검 · v{VERSION}")
    print("=" * 58)
    print(f"저장소      : {cfg['repo']}")
    print(f"라벨        : {cfg['label']}")
    print(f"토큰        : {mask(token)}")
    print(f"파이썬      : {sys.version.split()[0]} ({sys.executable})")
    users = ", ".join(sorted(allowed_users(cfg))) or "(없음 — 저장소 관리자만)"
    print(f"회의 발언   : {users} · 또는 저장소 OWNER/MEMBER/COLLABORATOR")
    print(f"최대 턴 수  : {min(int(cfg.get('max_total_turns') or 8), HARD_MAX_TURNS)} (하드 상한 {HARD_MAX_TURNS})")
    busy, pid = lock_status()
    lock_note = f"실행 중 (PID {pid})" if busy else "없음 (새로 켜도 됨)"
    print(f"중복 실행 락: {lock_note} · {lock_path()}")
    for agent, spec in cfg["agents"].items():
        exe = locate(spec["cmd"][0]) if spec.get("cmd") else None
        state = exe if exe else "❌ 못 찾음"
        print(f"{agent:<6} CLI : {state} (timeout {spec.get('timeout')}s)")
        print(f"{'':<6} 전달 : {delivery_label(spec)}")
        if "codex" in str((spec.get("cmd") or [""])[0]).lower():
            print(f"{'':<6} 안전 : --sandbox read-only 고정 · 환경변수 화이트리스트")

    ok = True
    if not token:
        print("❌ 토큰 없음 — token.txt 를 만들거나 GITHUB_TOKEN 환경변수를 지정하세요.")
        ok = False
    try:
        status, data = gh.get(f"/repos/{cfg['repo']}")
        print(f"✅ 저장소 연결 OK · issues={data.get('has_issues')} · private={data.get('private')}")
        if not data.get("has_issues"):
            print("❌ 저장소 Issues 가 꺼져 있습니다.")
            ok = False
    except Exception as exc:
        print(f"❌ 저장소 접근 실패: {exc}")
        ok = False

    try:
        status, issues = gh.issues()
        print(f"✅ 열린 회의 {len(issues or [])}개 (라벨 {cfg['label']})")
        for it in (issues or [])[:5]:
            print(f"   #{it['number']} {it['title'][:40]} · 댓글 {it.get('comments', 0)}")
    except Exception as exc:
        print(f"⚠ 회의 목록 실패: {exc}")

    if gh.rate:
        print(f"API 잔여   : {gh.rate['remaining']}")
    print("-" * 58)
    print("점검 결과:", "통과 ✅" if ok else "문제 있음 ❌")
    return 0 if ok else 1


def show_list(gh: GitHub, cfg: dict) -> int:
    status, issues = gh.issues("open")
    issues = [i for i in (issues or []) if "pull_request" not in i]
    if not issues:
        print("열린 회의 없음")
        return 0
    for it in issues:
        print(f"#{it['number']:<4} {it['title'][:50]}")
        print(f"      댓글 {it.get('comments', 0)} · 업데이트 {it.get('updated_at', '')}")
    return 0


# ---------------------------------------------------------------- 메인 루프
def process_issue(gh: GitHub, issue: dict, cfg: dict, dry: bool, posted: dict) -> bool:
    number = issue["number"]
    status, comments = gh.comments(number)
    comments = comments or []
    # 이슈 본문도 첫 발언으로 취급(웹에서 직접 회의를 열었을 때도 동작)
    if issue.get("body") and MARKER_RE.search(issue.get("body") or ""):
        comments = [{
            "id": "issue-body-" + str(number),
            "body": issue.get("body"),
            "user": issue.get("user") or {},
            "author_association": issue.get("author_association"),
            "created_at": issue.get("created_at") or "",
            "html_url": issue.get("html_url") or "",
        }] + list(comments)

    labels = label_names(issue)
    stop_label = str(cfg.get("stop_label") or "stop").lower()

    plan = decide(issue, comments, cfg)
    if not plan:
        return False

    if STOP_RE.search(plan["user_text"]):
        return False

    # 여러 워커가 동시에 돌 때 중복 게시 방지
    key = f"{number}:{plan['last_comment_id']}:{plan['agent']}"
    if key in posted:
        return False

    say(f"#{number} → {plan['agent']} {plan['turn']}턴 준비 (주제: {issue.get('title', '')[:30]})")

    if labels and stop_label in labels:
        say(f"  · '{stop_label}' 라벨이 있지만 새 사용자 발언이 있어 계속합니다(라벨 정리)")
        if not dry:
            try:
                gh.delete(f"/repos/{gh.repo}/issues/{number}/labels/{urllib.parse.quote(stop_label)}")
            except Exception:
                pass

    prompt = build_prompt(issue, plan, cfg)
    if dry:
        print("-" * 58)
        print(f"[dry-run] #{number} {plan['agent']} {plan['turn']}/{plan['cap']}턴")
        print(f"prompt {len(prompt)}자 / 명령: {cfg['agents'][plan['agent']]['cmd']}")
        print(prompt[:1400])
        print("-" * 58)
        posted[key] = time.time()
        return False

    started = time.time()
    try:
        answer = run_agent(plan["agent"], prompt, cfg)
    except AgentError as exc:
        say(f"  ✗ {exc}")
        try:
            body = (
                f"<!-- oc:{json.dumps({'s': plan['agent'], 't': plan['turn']}, separators=(',', ':'))} -->\n"
                f"**{plan['agent']}** · 오류\n\n자동 응답 실패: `{mask_secrets(str(exc))[:300]}`\n\n"
                f"<sub>🤖 office-worker · {now_kst():%m-%d %H:%M}</sub>"
            )
            gh.post(f"/repos/{gh.repo}/issues/{number}/comments", {"body": body})
        except Exception:
            pass
        posted[key] = time.time()
        return False

    # 게시 직전 재확인: 그 사이 새 (사람) 댓글이 붙었으면 중복이므로 건너뛴다.
    # 외부 봇 댓글은 회의 발언이 아니므로 이 판단에서도 빼고 본다.
    try:
        _, latest = gh.comments(number)
        fresh = meeting_comments(latest, allowed_users(cfg))
        if fresh and fresh[-1]["id"] != plan["last_comment_id"]:
            say("  · 그 사이 새 댓글이 있어 이번 턴은 건너뜁니다")
            posted[key] = time.time()
            return False
    except Exception:
        pass

    post_reply(gh, number, plan["agent"], plan["turn"], answer, cfg)
    posted[key] = time.time()
    took = int(time.time() - started)
    say(f"  ✓ #{number} {plan['agent']} 답변 게시 ({took}초, {len(answer)}자)")
    return True


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(
        prog="office_worker.py",
        description="OFFICE CHAT 집 PC 워커 — GitHub 이슈에서 Codex·제미나이가 회의에 답합니다.",
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog="예) python office_worker.py --check\n    python office_worker.py --once --dry-run",
    )
    parser.add_argument("--repo", help="owner/repo (기본 Joker-xXxX/office)")
    parser.add_argument("--label", help="회의 이슈 라벨 (기본 office-chat)")
    parser.add_argument("--token", help="GitHub 토큰 (기본: token.txt / 환경변수)")
    parser.add_argument("--config", help="config.json 경로")
    parser.add_argument("--issue", type=int, help="이 번호 이슈만 처리")
    parser.add_argument("--once", action="store_true", help="한 바퀴만 돌고 종료")
    parser.add_argument("--dry-run", action="store_true", help="게시 없이 계획만 출력")
    parser.add_argument("--check", action="store_true", help="토큰·저장소·CLI 점검")
    parser.add_argument("--list", action="store_true", help="열린 회의 목록")
    parser.add_argument("--quiet", action="store_true", help="대기 로그 줄이기")
    parser.add_argument(
        "--no-lock",
        action="store_true",
        dest="no_lock",
        help="중복 실행 락을 잡지 않고 실행 (디버깅용 — 워커가 두 개 돌 수 있음)",
    )
    parser.add_argument("--version", action="version", version=f"office_worker {VERSION}")
    args = parser.parse_args(argv)

    cfg = load_config(args.config)
    if args.repo:
        cfg["repo"] = args.repo
    if args.label:
        cfg["label"] = args.label

    token = resolve_token(args)
    gh = GitHub(token, cfg["repo"], cfg["label"])

    if args.check:
        return show_check(gh, token, cfg)
    if args.list:
        return show_list(gh, cfg)

    # ↑ 점검·목록은 읽기만 하므로 락 없이도 돌 수 있게 둔다. 아래부터는 실제로 도는 모드다.
    lock = None
    if not args.no_lock:
        try:
            lock = acquire_lock()
        except AlreadyRunning as exc:
            say(f"❌ 이미 워커가 실행 중입니다 (PID {exc.pid or '?'}) · 락 파일 {exc.path}")
            say("   같은 댓글에 두 번 답하지 않도록 새 워커는 켜지 않고 끝냅니다.")
            say("   이미 떠 있는 워커 창을 쓰시고, 정말 강제로 켜려면 --no-lock 을 붙이세요.")
            return EXIT_ALREADY_RUNNING
        except OSError as exc:
            # 락 파일을 만들 수 없는 폴더(권한 등) — 워커 자체는 돌 수 있으니 안내만 하고 진행한다
            say(f"⚠ 락 파일을 만들지 못했습니다({exc}). 중복 실행 방지 없이 계속합니다.")

    say("=" * 58)
    say(f"OFFICE CHAT 워커 v{VERSION} 시작 · {cfg['repo']} · 라벨 {cfg['label']}")
    say(f"토큰 {mask(token)} · 폴링 {cfg['poll_seconds']}s"
        + (" · DRY-RUN" if args.dry_run else ""))
    say("=" * 58)
    if not token:
        if args.dry_run:
            say("⚠ 토큰 없이 DRY-RUN — 읽기만 합니다(비인증 한도 60회/시간)")
        else:
            say("❌ 토큰이 없습니다. 이 폴더에 token.txt(토큰 한 줄)를 만들거나 GITHUB_TOKEN 환경변수를 지정하세요.")
            if lock is not None:
                lock.release()
            return 2

    posted: dict[str, float] = {}
    rounds = 0
    idle_streak = 0
    try:
        while True:
            rounds += 1
            try:
                status, issues = gh.issues("open")
                if status == 304:
                    issues = gh.cache.get("issues:open") or []
                issues = [i for i in (issues or []) if "pull_request" not in i]
                if args.issue:
                    issues = [i for i in issues if i["number"] == args.issue]
                    if not issues:
                        say(f"#{args.issue} 는 열린 회의가 아닙니다(닫혔거나 라벨 없음)")
                        if args.once:
                            return 1

                did = False
                for issue in issues:
                    if process_issue(gh, issue, cfg, args.dry_run, posted):
                        did = True
                        time.sleep(int(cfg["turn_gap_seconds"]))
                idle_streak = 0 if did else idle_streak + 1
                if did and not args.quiet:
                    say(f"이번 바퀴 처리 완료 · 열린 회의 {len(issues)}개")
            except RateLimited:
                say("⏳ GitHub 호출 한도에 걸렸습니다. 60초 쉬고 다시 시도합니다.")
                time.sleep(60)
                continue
            except NetworkError as exc:
                say(f"⚠ 네트워크 오류: {exc} — 10초 후 재시도")
                time.sleep(10)
                continue
            except ApiError as exc:
                if exc.status in (401, 403):
                    say(f"❌ 권한 문제: {exc}. 토큰 권한(Issues: Read and write)을 확인하세요.")
                    time.sleep(30)
                    continue
                say(f"⚠ API 오류: {exc}")
                time.sleep(10)
                continue
            except KeyboardInterrupt:
                raise

            if args.once:
                say("--once 완료")
                return 0

            wait = int(cfg["poll_seconds"] if idle_streak < 6 else cfg["quiet_seconds"])
            time.sleep(wait)
            if not args.quiet and rounds % 60 == 0:
                say(f"· 살아 있음 (라운드 {rounds}, 대기 {wait}s)")
    except KeyboardInterrupt:
        say("종료합니다 (Ctrl+C)")
        return 0
    finally:
        if lock is not None:
            lock.release()


if __name__ == "__main__":
    try:
        sys.exit(main())
    except KeyboardInterrupt:
        sys.exit(0)

#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""OFFICE CHAT 워커 회귀 테스트 (표준 라이브러리만 사용).

실행:
    python -m unittest discover -s chat/worker/tests -v
    (또는 chat/worker 폴더에서) python -m unittest discover -s tests -v

확인하는 것
  1) 여러 줄 프롬프트가 Windows .cmd 래퍼에서 잘리지 않고 stdin(또는 UTF-8 파일)로 통째로 전달된다
  2) 자기소개·인사 금지 + 사용자 요청 전문이 프롬프트에 들어간다
  3) 표식 없는 봇 계정 댓글([bot])이 사용자 발언으로 오인되지 않는다
  4) 기존 decide() 동작(턴 교대·1회 제한·STOP·턴 소진)이 그대로다
"""
from __future__ import annotations

import json
import os
import shutil
import sys
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
WORKER_DIR = os.path.dirname(HERE)
sys.path.insert(0, WORKER_DIR)

import office_worker as W  # noqa: E402

MULTILINE_PROMPT = (
    "너는 GitHub 이슈 기반 회의실 'OFFICE CHAT'의 CODEX 역할이다.\n"
    "회의 주제: 해린봇 성장 · 홍보\n"
    "\n"
    "[이번에 답할 사용자 요청 — 전문]\n"
    "2차 안건으로 넘어가자. 인사 말고 위 5개 중 2개만 골라서 파일·함수 기준으로 짚어줘.\n"
    "\n"
    "마지막 줄: 다음 확인할 것 (집 PC codex 로그)"
)

READER_SCRIPT = "import sys;d=sys.stdin.read();print('LEN=%d' % len(d));print(d)"

FALLBACK_SCRIPT = (
    "import sys\n"
    "args = sys.argv[1:]\n"
    "if '-' in args:\n"
    "    print(\"error: unexpected argument '-' found\", file=sys.stderr)\n"
    "    sys.exit(2)\n"
    "joined = ' '.join(args)\n"
    "path = joined.rsplit(': ', 1)[-1].strip()\n"
    "print(open(path, encoding='utf-8').read())\n"
)

# stdin 으로 오면 인사만 하고 끝나는 가짜 CLI(실제 증상 재현) — 파일로 넘기면 제대로 답한다
GREETER_SCRIPT = (
    "import sys\n"
    "args = sys.argv[1:]\n"
    "if '-' in args:\n"
    "    sys.stdin.read()\n"
    "    print('네, OFFICE CHAT의 CODEX로 참여하겠습니다. GitHub 이슈를 기반으로 기술 검토, 구현, 코드 리뷰를 담당하겠습니다.')\n"
    "    sys.exit(0)\n"
    "joined = ' '.join(args)\n"
    "path = joined.rsplit(': ', 1)[-1].strip()\n"
    "print(open(path, encoding='utf-8').read())\n"
)


def user_comment(body="본문", max_turns=4, to=("CODEX", "GEMINI"), cid=1):
    meta = {"s": "USER", "max": max_turns}
    if to:
        meta["to"] = list(to)
    return {"id": cid, "body": f"<!-- oc:{json.dumps(meta, ensure_ascii=False)} -->\n{body}",
            "user": {"login": "Joker-xXxX", "type": "User"}, "created_at": "2026-12-14T03:00:00Z"}


def ai_comment(speaker="CODEX", turn=1, body="답변", cid=2):
    meta = {"s": speaker, "t": turn}
    return {"id": cid, "body": f"<!-- oc:{json.dumps(meta)} -->\n**{speaker}** · {turn}턴\n\n{body}",
            "user": {"login": "Joker-xXxX", "type": "User"}, "created_at": "2026-12-14T03:01:00Z"}


def bot_comment(body="Here is my review of the pull request.", cid=99):
    return {"id": cid, "body": body,
            "user": {"login": "chatgpt-codex-connector[bot]", "type": "Bot"},
            "created_at": "2026-12-14T03:02:00Z"}


def cfg_for(agent_cmd: dict) -> dict:
    cfg = json.loads(json.dumps(W.DEFAULTS))
    cfg["agents"] = {"CODEX": agent_cmd}
    return cfg


class DeliveryTest(unittest.TestCase):
    """프롬프트 전달 형식 — Windows 줄바꿈 잘림 재발 방지."""

    def test_stdin_mode_when_no_placeholder(self):
        args = ["exec", "--skip-git-repo-check", "-"]
        argv, stdin_text = W.build_invocation(args, MULTILINE_PROMPT, "/tmp/p.md", W.FILE_PROMPT_TEMPLATE,
                                              is_windows=True)
        self.assertEqual(argv, args)
        self.assertEqual(stdin_text, MULTILINE_PROMPT)

    def test_windows_never_passes_multiline_as_argument(self):
        args = ["exec", "--skip-git-repo-check", "{prompt}"]
        argv, stdin_text = W.build_invocation(args, MULTILINE_PROMPT, "C:\\w\\prompt-codex-1.md",
                                              W.FILE_PROMPT_TEMPLATE, is_windows=True)
        self.assertIsNone(stdin_text)
        for a in argv:
            self.assertNotIn("\n", a, "여러 줄 인자는 .cmd 래퍼에서 잘린다")
        self.assertIn("C:\\w\\prompt-codex-1.md", argv[-1])
        self.assertIn("그 파일을 읽고", argv[-1])

    def test_posix_inline_keeps_full_prompt(self):
        args = ["exec", "{prompt}"]
        argv, stdin_text = W.build_invocation(args, MULTILINE_PROMPT, "/tmp/p.md", W.FILE_PROMPT_TEMPLATE,
                                              is_windows=False)
        self.assertIsNone(stdin_text)
        self.assertEqual(argv[1], MULTILINE_PROMPT)

    def test_file_prompt_placeholder(self):
        args = ["-p", "{file_prompt}"]
        argv, stdin_text = W.build_invocation(args, MULTILINE_PROMPT, "/tmp/p.md", W.FILE_PROMPT_TEMPLATE,
                                              is_windows=True)
        self.assertIsNone(stdin_text)
        self.assertIn("/tmp/p.md", argv[1])
        self.assertNotIn("{prompt_file}", argv[1])


class RunAgentTest(unittest.TestCase):
    """실제 서브프로세스로 stdin / 파일 전달을 끝까지 확인한다."""

    def setUp(self):
        self.tmp = tempfile.mkdtemp(prefix="office-worker-test-")

    def tearDown(self):
        shutil.rmtree(self.tmp, ignore_errors=True)

    def _spec(self, args, fallbacks=None):
        spec = {
            "enabled": True,
            "path": sys.executable,
            "cmd": ["fake-cli"] + args,
            "fallbacks": fallbacks or [],
            "timeout": 60,
            "cwd": self.tmp,
        }
        return spec

    def test_multiline_prompt_arrives_whole_via_stdin(self):
        cfg = cfg_for(self._spec(["-c", READER_SCRIPT, "-"]))
        out = W.run_agent("CODEX", MULTILINE_PROMPT, cfg)
        self.assertIn(f"LEN={len(MULTILINE_PROMPT)}", out)
        self.assertIn("파일·함수 기준으로 짚어줘", out)
        self.assertIn("다음 확인할 것 (집 PC codex 로그)", out)
        self.assertEqual([f for f in os.listdir(self.tmp) if f.startswith("prompt-")], [],
                         "임시 프롬프트 파일은 끝나면 지운다")

    def test_falls_back_to_utf8_file_when_cli_rejects_stdin(self):
        cfg = cfg_for(self._spec(["-c", FALLBACK_SCRIPT, "exec", "-"],
                                 fallbacks=[["-c", FALLBACK_SCRIPT, "exec", "{file_prompt}"]]))
        out = W.run_agent("CODEX", MULTILINE_PROMPT, cfg)
        self.assertIn("파일·함수 기준으로 짚어줘", out)
        self.assertIn("마지막 줄: 다음 확인할 것", out)
        self.assertEqual([f for f in os.listdir(self.tmp) if f.startswith("prompt-")], [])

    def test_greeting_only_answer_retries_with_file(self):
        # 실제 증상(인사만 하고 끝) 재현 → 인사로 시작하는 답변이면 파일 전달로 다시 시도한다
        cfg = cfg_for(self._spec(["-c", GREETER_SCRIPT, "exec", "-"],
                                 fallbacks=[["-c", GREETER_SCRIPT, "exec", "{file_prompt}"]]))
        out = W.run_agent("CODEX", MULTILINE_PROMPT, cfg)
        self.assertNotIn("참여하겠습니다", out)
        self.assertIn("파일·함수 기준으로 짚어줘", out)

    def test_greeting_detection(self):
        self.assertTrue(W.looks_like_greeting(
            "네, **OFFICE CHAT의 CODEX**로 참여하겠습니다. GitHub 이슈를 기반으로 기술 검토, 구현을 담당하겠습니다."))
        self.assertTrue(W.looks_like_greeting("확인했습니다. GitHub 이슈 기반 회의실 'OFFICE CHAT'의 GEMINI로서 논의에 참여하겠습니다."))
        self.assertFalse(W.looks_like_greeting(
            "1번 안건: 초대 리워드 — 친구 초대 시 양쪽에 프리미엄 이모지 7일. 근거: 기존 결제자의 초대 전환율이 가장 높다."))
        self.assertFalse(W.looks_like_greeting("이전 합의 유지. 다음 확인: worker.log 마지막 20줄"))
        self.assertFalse(W.looks_like_greeting(""))

    def test_legacy_prompt_config_is_not_truncated_on_windows(self):
        # 집 PC에 남아 있을 수 있는 옛 config({"cmd": [..., "{prompt}"]})도 안전해야 한다
        spec = self._spec(["exec", "{prompt}"])
        cfg = cfg_for(spec)
        old = W.IS_WINDOWS
        try:
            W.IS_WINDOWS = True
            captured = {}

            def fake_run(cmd, **kwargs):
                captured["cmd"] = cmd
                captured["input"] = kwargs.get("input")
                raise W.AgentError("여기까지만 확인")  # 실행 없이 인자만 본다
            # build_invocation 단계에서 이미 여러 줄 인자가 사라졌는지 확인
            argv, stdin_text = W.build_invocation(spec["cmd"][1:], MULTILINE_PROMPT,
                                                  os.path.join(self.tmp, "p.md"), W.FILE_PROMPT_TEMPLATE)
            self.assertTrue(all("\n" not in a for a in argv))
        finally:
            W.IS_WINDOWS = old


class BotCommentTest(unittest.TestCase):
    """표식 없는 봇 댓글은 회의 발언이 아니다."""

    def setUp(self):
        self.cfg = json.loads(json.dumps(W.DEFAULTS))
        self.issue = {"title": "해린봇 성장 · 홍보"}

    def test_bot_comment_does_not_reset_turn(self):
        comments = [
            user_comment(cid=1),
            ai_comment("CODEX", 1, cid=2),
            ai_comment("GEMINI", 1, cid=3),
            bot_comment(cid=4),
        ]
        plan = W.decide(self.issue, comments, self.cfg)
        self.assertIsNotNone(plan)
        self.assertEqual(plan["turn"], 3, "봇 댓글로 턴이 1로 되감기면 안 된다")
        self.assertEqual(plan["agent"], "CODEX")

    def test_bot_comment_alone_is_ignored(self):
        self.assertIsNone(W.decide(self.issue, [bot_comment()], self.cfg))

    def test_bot_stop_comment_does_not_stop_meeting(self):
        comments = [user_comment(cid=1), bot_comment("[STOP] 요청을 처리했습니다.", cid=2)]
        plan = W.decide(self.issue, comments, self.cfg)
        self.assertIsNotNone(plan)
        self.assertEqual(plan["turn"], 1)

    def test_bot_comment_not_in_history(self):
        comments = [user_comment(cid=1), bot_comment("자동 리뷰 문구", cid=2)]
        plan = W.decide(self.issue, comments, self.cfg)
        texts = " ".join(p["text"] for p in plan["history"])
        self.assertNotIn("자동 리뷰 문구", texts)
        self.assertNotIn("BOT", [p["speaker"] for p in plan["history"]])

    def test_bot_comment_after_run_does_not_cancel_post(self):
        # 게시 직전 재확인에서 봇 댓글을 '새 발언'으로 보지 않는다
        fresh = W.meeting_comments([user_comment(cid=1), ai_comment("CODEX", 1, cid=2), bot_comment(cid=3)])
        self.assertEqual(fresh[-1]["id"], 2)

    def test_unmarked_human_comment_is_user_but_needs_max(self):
        # 기존 동작 유지: 표식 없는 사람 댓글은 USER 로 읽지만, max(턴 수)가 없으면 답하지 않는다
        human = {"id": 5, "body": "웹에서 직접 쓴 새 지시", "user": {"login": "Joker-xXxX", "type": "User"},
                 "created_at": "2026-12-14T04:00:00Z"}
        self.assertEqual(W.parse_comment(human)["speaker"], "USER")
        comments = [user_comment(cid=1), ai_comment("CODEX", 1, cid=2), human]
        self.assertIsNone(W.decide(self.issue, comments, self.cfg))

    def test_human_comment_with_marker_restarts_turn(self):
        comments = [user_comment(cid=1), ai_comment("CODEX", 1, cid=2), user_comment(body="새 지시", cid=5)]
        plan = W.decide(self.issue, comments, self.cfg)
        self.assertEqual(plan["turn"], 1)
        self.assertEqual(plan["user_text"], "새 지시")


class DecideRegressionTest(unittest.TestCase):
    """기존 동작이 그대로인지(회귀) 확인."""

    def setUp(self):
        self.cfg = json.loads(json.dumps(W.DEFAULTS))
        self.issue = {"title": "① 첫 회의"}

    def test_alternates_until_cap(self):
        comments = [user_comment(cid=1)]
        speakers = []
        for turn in range(1, 5):
            plan = W.decide(self.issue, comments, self.cfg)
            self.assertIsNotNone(plan, f"{turn}턴이 나와야 한다")
            self.assertEqual(plan["turn"], turn)
            speakers.append(plan["agent"])
            comments.append(ai_comment(plan["agent"], turn, cid=100 + turn))
        self.assertEqual(speakers, ["CODEX", "GEMINI", "CODEX", "GEMINI"])
        self.assertIsNone(W.decide(self.issue, comments, self.cfg), "턴을 다 쓰면 멈춘다")

    def test_single_target_answers_once(self):
        comments = [user_comment(to=("CODEX",), cid=1), ai_comment("CODEX", 1, cid=2)]
        self.assertIsNone(W.decide(self.issue, comments, self.cfg))

    def test_stop_comment(self):
        comments = [user_comment(body="[STOP] 그만", cid=1)]
        self.assertIsNone(W.decide(self.issue, comments, self.cfg))

    def test_disabled_agent_is_skipped(self):
        self.cfg["agents"]["GEMINI"]["enabled"] = False
        plan = W.decide(self.issue, [user_comment(cid=1)], self.cfg)
        self.assertEqual(plan["agent"], "CODEX")
        # 지목은 둘이었지만 켜진 AI 가 하나뿐이면 기존 규칙대로 한 번만 답한다
        comments = [user_comment(cid=1), ai_comment("CODEX", 1, cid=2)]
        self.assertIsNone(W.decide(self.issue, comments, self.cfg))

    def test_no_max_means_no_reply(self):
        comments = [user_comment(max_turns=0, cid=1)]
        self.assertIsNone(W.decide(self.issue, comments, self.cfg))


class PromptContentTest(unittest.TestCase):
    def setUp(self):
        self.cfg = json.loads(json.dumps(W.DEFAULTS))
        self.issue = {"title": "해린봇 성장 · 홍보"}

    def test_prompt_bans_greeting_and_carries_full_request(self):
        request = "2차 안건으로 넘어가자.\n인사 말고 아래 5개 중 2개만 골라서 파일·함수 기준으로 짚어줘."
        comments = [user_comment(body=request, cid=1)]
        plan = W.decide(self.issue, comments, self.cfg)
        prompt = W.build_prompt(self.issue, plan, self.cfg)
        self.assertIn("인사·자기소개·역할 소개 금지", prompt)
        self.assertIn("참여하겠습니다", prompt)  # 금지 예시로 명시
        self.assertIn("[이번에 답할 사용자 요청 — 전문]", prompt)
        self.assertIn(request, prompt)
        self.assertIn("첫 문장부터", prompt)

    def test_prompt_marks_agent_and_turn(self):
        plan = W.decide(self.issue, [user_comment(cid=1)], self.cfg)
        prompt = W.build_prompt(self.issue, plan, self.cfg)
        self.assertIn("GEMINI" if plan["agent"] == "GEMINI" else plan["agent"], prompt)
        self.assertIn(f"{plan['turn']}번째 AI 발언 차례", prompt)


if __name__ == "__main__":
    unittest.main(verbosity=2)

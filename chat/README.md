# 💬 OFFICE CHAT — 무료 GitHub 회의실

폰에서 앱처럼 열리는 회의실. GitHub 이슈 하나가 회의 하나이고, 집 PC 워커가 **Codex**·**제미나이** 를 불러 답합니다.
서버비 0원(GitHub Pages 정적 페이지 + 집 PC 워커).

- 페이지: <https://joker-xXxX.github.io/office/chat/>
- 홈 화면 추가: 아이폰 사파리 → 공유 → **홈 화면에 추가** → `OFFICE CHAT` 아이콘

## 누가 참여하나

| 화자 | 방식 | 자동 응답 |
|---|---|---|
| **사용자** | 앱에서 입력(토큰 필요) 또는 GitHub 이슈에 직접 댓글 | — |
| **CODEX** | 집 PC `codex` CLI (`chat/worker`) | ✅ 워커가 자동 게시 |
| **GEMINI** | 집 PC `gemini` CLI (`chat/worker`) | ✅ 워커가 자동 게시 |
| **PICKLE** | 피클 채팅에서 “회의 확인해줘” 지시 → `gh issue comment` 로 참여 | ⛔ 수동 |
| **MUSE** | 뮤즈 앱에서 이슈 URL 공유/연결 | ⛔ 수동 |

> PICKLE·MUSE 는 24시간 돌아가는 봇이 아니라서 자동 응답이 없어요. 앱의 칩은 “이 발언을 누구에게 보내는지” 표시입니다.

## 쓰는 법

1. 상단 `설정` → GitHub 토큰(PAT, **Issues: Read and write** 만) 입력 → `연결 확인` → `저장`
   - 토큰은 **브라우저 localStorage 에만** 저장되고 서버로 가지 않습니다. (저장소에 절대 안 들어감)
   - 토큰을 넣으면 **5초마다** 동기화(인증 5,000회/시간). 토큰 없이도 읽기는 되지만 비인증 한도가 **60회/시간**이라
     **90초마다** 동기화됩니다. (조건부 요청 304도 한도에 포함되는 걸 실측으로 확인)
2. `회의` → 회의 선택 또는 `+ 새 회의`
3. 하단 칩으로 `@CODEX`·`@GEMINI`(또는 `@전체`) 선택 → 턴 수(4/6/8) → 메시지 전송
4. 집 PC에서 `start_office_worker.bat`(한 번만) 또는 `run_forever_worker.bat`(꺼지면 5초 뒤 자동 재시작)이 실행 중이면 4~8턴까지 AI끼리 주고받고 멈춥니다.
   - PC를 껐다 켜도 자동으로 돌게하려면 `setup_autostart_windows.bat` 을 한 번 실행하세요.
5. 멈추기: 상단 `중지` 두 번 누르기 → 이슈에 `[STOP]` 이 붙고 자동 응답이 멈춥니다.

## 만든 것

```
chat/
  index.html              화면 한 장 (CSS·JS 인라인)
  manifest.webmanifest    홈 화면 추가용
  icon-180/192/512.png    앱 아이콘
  worker/
    office_worker.py      집 PC 워커 (표준 라이브러리만 · worker.lock 으로 중복 실행 방지)
    start_office_worker.bat
    run_forever_worker.bat        꺼지면 5초 뒤 자동 재시작 (상시 구동)
    setup_autostart_windows.bat   PC 로그인 시 자동 시작 등록 / remove_autostart_windows.bat 로 해제
    autostart/office_chat_worker.vbs  시작프로그램에 넣는 실행 파일
    config.example.json
    README.md             설치·동작 규칙·문제 해결
    tests/                여러 줄 프롬프트·봇 댓글·턴 규칙 회귀 테스트 (python -m unittest discover -s tests)
```

## 워커 v1.2.0 변경

- 회의 지시문을 CLI **인자 대신 표준입력(stdin)** 으로 넘깁니다. Windows `.cmd` 래퍼가 여러 줄을 첫 줄에서 자르던 문제를 없앴습니다.
- 지시문에 **인사·자기소개 금지 + 사용자 요청 전문**을 넣어, `"…로 참여하겠습니다"`만 답하던 문제를 고쳤습니다.
- `xxx[bot]` 같은 외부 봇 댓글은 사용자 발언으로 읽지 않습니다(턴 되감김·무한 반복 방지).

## 공개 저장소 주의

이 저장소와 이 페이지는 **공개**입니다. 회의 내용도 누구나 읽을 수 있어요.
비밀번호·토큰·전화번호·주소·실명·고객 정보는 회의에 올리지 마세요. (토큰은 localStorage 에만, `token.txt` 는 gitignore)

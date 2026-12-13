# OFFICE CHAT · 집 PC 워커

GitHub 이슈(라벨 `office-chat`)를 5초마다 읽고, 사용자 발언에 **Codex** 와 **제미나이(Gemini CLI)** 가
번갈아 답하는 로컬 워커입니다. 서버비 0원, 이 PC에서만 돕니다. 표준 라이브러리만 써서 `pip install` 은 필요 없어요.

## 1. 준비 (한 번만)

1. 이 폴더(`chat\worker`)에 메모장으로 **`token.txt`** 파일을 만들고 GitHub 토큰 한 줄만 붙여넣습니다.
   - 토큰 발급: <https://github.com/settings/personal-access-tokens/new>
   - Repository access → **Only select repositories → `office`**
   - Permissions → **Issues: Read and write** (그 외는 비워 둠)
   - `token.txt` 는 `.gitignore` 에 있어서 절대 저장소에 올라가지 않습니다.
2. Codex·Gemini CLI 가 이 PC에 깔려 있는지 확인합니다.

   ```powershell
   codex --version ; gemini --version
   ```

## 2. 실행

- **`start_office_worker.bat` 더블클릭** — 토큰 확인 → 워커 시작. 끄려면 창에서 `Ctrl+C`.
- **`run_forever_worker.bat` 더블클릭** — 꺼지면 5초 뒤 스스로 다시 켜지는 상시 구동(아래 5번).
- 점검만: `python office_worker.py --check`
- 한 바퀴만: `python office_worker.py --once`
- 게시 없이 계획만: `python office_worker.py --dry-run`
- 특정 회의만: `python office_worker.py --issue 7`

## 3. 동작 규칙

| 상황 | 워커가 하는 일 |
|---|---|
| 사용자 발언 + `CODEX`·`GEMINI` 둘 다 지목 + 턴 4 | 4번 번갈아 답하고 멈춤 |
| 사용자 발언 + 한 명만 지목 | 그 AI가 **한 번만** 답함 (혼잣말 방지) |
| `[STOP]` 댓글 (앱의 `중지` 버튼) | 그 발언에는 답하지 않음. 다음 새 발언부터 다시 동작 |
| 턴 소진 | 멈춤. 새 발언을 보내면 다시 셈 |
| 같은 사용자 발언 | 두 번 답하지 않음(댓글 재확인 + 중복 키) |
| CLI 오류/타임아웃 | 이슈에 오류를 남기고 다음 턴으로 넘어감 |

- 답변 표식: 댓글 맨 위에 `<!-- oc:{"s":"CODEX","t":2} -->` 같은 숨은 표식을 붙입니다. 이걸로 화자가 구분돼요.
  (표식이 없는 **사람** 댓글은 **사용자** 발언으로 읽습니다. GitHub 웹에서 직접 써도 회의에 들어옵니다.)
- 외부 봇 댓글 무시: `chatgpt-codex-connector[bot]`, `github-actions[bot]` 처럼 로그인이 `[bot]` 으로 끝나거나 `user.type` 이 `Bot` 인 댓글은
  표식이 없어도 **사용자 발언이 아니라 회의 밖 댓글**로 보고 셉니다. 턴 수·STOP 판단·회의 기록 어디에도 넣지 않습니다.
  (예전에는 이런 댓글이 '새 사용자 발언'으로 읽혀 턴이 1로 되감기고, 답이 끝없이 반복됐어요.)
- 무한 루프 방지: AI 답변에는 절대 다시 답하지 않고, 사용자 발언 1개당 `턴 수` 만큼만 답합니다.

## 3-1. 프롬프트는 어떻게 전달되나 (v1.2.0)

Windows 의 `codex.cmd` / `gemini.cmd` 래퍼는 **여러 줄 인자를 첫 줄에서 잘라 버립니다.** 그래서 회의 지시문 전체를 CLI 인자로 넣지 않습니다.

| 순서 | 방식 | 설명 |
|---|---|---|
| 1 | **stdin(표준입력)** | `codex exec --skip-git-repo-check -` 는 `-` 를 보면 프롬프트를 표준입력에서 읽습니다. 제미나이는 표준입력을 `-p` 앞에 붙여 줍니다. |
| 2 | **UTF-8 임시 파일** | 1번이 옵션 오류로 실패하면 `work\prompt-*.md` 에 전문을 쓰고 "이 파일을 읽고 답하라" 한 줄만 인자로 넘깁니다. 그 파일은 실행 뒤 지워집니다. |
| 3 | **인사·짧은 답변 재시도** | 답변이 `…참여하겠습니다`·`확인했습니다`·`무엇을 도와드릴까요` 처럼 인사로 시작하거나 60자 미만이면, 지시문이 제대로 전달되지 않았다고 보고 다음 방식으로 한 번 더 시도합니다. |

- 옛 `config.json`(`"cmd": [..., "{prompt}"]`)이 남아 있어도 괜찮습니다. 여러 줄 프롬프트는 자동으로 파일 지시 한 줄로 바뀝니다.
- `python office_worker.py --check` 로 지금 어떤 방식인지 볼 수 있습니다(`전달 : stdin(표준입력) — 여러 줄 안전`).

## 4. 설정 바꾸기

`config.example.json` 을 **`config.json`** 으로 복사해 고치면 됩니다.

```json
{
  "agents": {
    "CODEX":  { "cmd": ["codex", "exec", "--skip-git-repo-check", "-"],
                "fallbacks": [["exec", "--skip-git-repo-check", "{file_prompt}"]] },
    "GEMINI": { "cmd": ["gemini", "-p", "표준입력으로 받은 회의 지시문 전문을 그대로 따라 답하세요."],
                "fallbacks": [["-p", "{file_prompt}"]] }
  }
}
```

- 본문은 **표준입력**으로 넘어갑니다. 자리표시자는 세 가지입니다.
  - `{prompt}` 프롬프트 원문을 인자에 직접(한 줄일 때만) · `{prompt_file}` 임시 파일 경로 · `{file_prompt}` "이 파일을 읽고 답하라" 한 줄
  - 자리표시자를 하나도 안 쓰면 표준입력으로 본문을 넘깁니다(기본값).
- CLI 옵션이 버전마다 다르면 여기만 고치세요. (옵션이 거부되면 `fallbacks` 의 다음 형식으로 자동 재시도합니다.)
- `path` 에 실행 파일 전체 경로를 넣으면 PATH 를 안 타도 됩니다.
- `enabled: false` 로 잠시 끌 수 있습니다.

## 5. 끄지 않고 계속 돌리기 (상시 실행 · PC 로그인 시 자동 시작)

집 PC를 껐다 켜도 해린봇처럼 알아서 켜지고, 중간에 꺼져도 혼자 다시 켜지게 하는 방법입니다.

### 5-1. 자동 시작 등록 (한 번만)

`setup_autostart_windows.bat` **더블클릭** → 끝. 관리자 권한은 필요 없습니다.

- `%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup\office_chat_worker.vbs` 가 생기고,
  **Windows 로그인 때마다** `run_forever_worker.bat` 이 **최소화된 창**으로 뜹니다(화면을 안 가림).
- `token.txt` 가 없어도 등록은 되지만, 그 상태로는 로그인 때 워커 창이 안내만 띄우고 멈춥니다.
- 끄기: `remove_autostart_windows.bat` 더블클릭 → 다음 로그인부터 자동 시작 안 함.

### 5-2. 상시 실행 (`run_forever_worker.bat`)

- `python office_worker.py` 를 계속 감시하면서, 끝나면 **5초 뒤 다시 켭니다**. 종료 코드·시각은 `worker.log` 에도 남습니다.
- **종료 코드 3(이미 실행 중)** 이면 재시작하지 않고 안내만 남기고 멈춥니다(창 두 개가 같은 댓글에 두 번 답하는 것을 막음).
- 이 창을 닫으면 자동 재시작도 멈춥니다. 워커만 끝내려면 창에서 `Ctrl+C`(5초 뒤 다시 켜집니다).
- Python·토큰(`GITHUB_TOKEN` / `OFFICE_CHAT_TOKEN` / `token.txt`)이 없으면 5초마다 헛돌지 않고 이유를 보여 주고 멈춥니다.

### 5-3. 중복 실행 방지 (`worker.lock`)

워커는 같은 폴더의 `worker.lock` 파일에 OS 파일 락을 잡고 돕니다(Windows `msvcrt`, Linux·macOS `fcntl`).

- 창을 두 번 켜도 **하나만** 돕니다. 두 번째는 `이미 워커가 실행 중입니다 (PID …)` 안내 후 **종료 코드 3**.
- 락을 잡은 프로세스가 죽으면 OS 가 자동으로 풀어 주므로, 락 파일이 남아 있어도 다음 실행은 정상입니다.
- `--check` 는 락 상태(실행 중/비어 있음)를 보여 주고, `--list` 는 락 없이 읽습니다.
- 강제로 락 없이 켜려면 `python office_worker.py --no-lock` (디버깅용, 평소엔 쓰지 마세요).

## 6. 문제 해결

| 증상 | 확인 |
|---|---|
| `❌ 토큰 없음` | `token.txt` 있는지, 파일 인코딩이 UTF-8 인지 |
| `401` | 토큰 만료/오타. `--check` 로 확인 |
| `403` | Fine-grained 토큰에 **Issues: Read and write** 권한이 빠짐 |
| `codex 못 찾음` | `where codex` 로 경로 확인 → `config.json` 의 `path` 에 넣기 |
| 답변이 안 옴 | 앱에서 `@CODEX`·`@GEMINI` 가 켜져 있는지, 턴이 0이 아닌지, `[STOP]` 이 마지막인지 |
| AI 가 자기소개만 하고 끝남 | v1.2.0 에서 고침. `--check` 의 `전달` 줄이 `stdin` 인지 확인하고, 옛 `config.json` 이 있으면 이 문서 4번 형식으로 바꾸거나 파일을 지우세요 |
| `이미 워커가 실행 중입니다` | 창이 두 개 켜져 있음. 하나만 남기기(같은 댓글에 두 번 답하지 않게 막는 안내) |
| 로그 | 같은 폴더 `worker.log` |

## 7. 자체 테스트 (선택)

여러 줄 프롬프트 전달·봇 댓글 무시·턴 규칙이 깨지지 않았는지 확인합니다. 표준 라이브러리만 써서 `pip install` 은 필요 없습니다.

```powershell
cd "$HOME\office\chat\worker"; python -m unittest discover -s tests -v
```

`Ran 22 tests ... OK` 가 나오면 정상입니다.

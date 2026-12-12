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
  (표식이 없는 댓글은 **사용자** 발언으로 읽습니다. GitHub 웹에서 직접 써도 회의에 들어옵니다.)
- 무한 루프 방지: AI 답변에는 절대 다시 답하지 않고, 사용자 발언 1개당 `턴 수` 만큼만 답합니다.

## 4. 설정 바꾸기

`config.example.json` 을 **`config.json`** 으로 복사해 고치면 됩니다.

```json
{
  "agents": {
    "CODEX":  { "cmd": ["codex", "exec", "--skip-git-repo-check", "{prompt}"], "timeout": 300 },
    "GEMINI": { "cmd": ["gemini", "-p", "{prompt}"], "timeout": 240 }
  }
}
```

- `cmd` 의 `{prompt}` 자리에 회의 기록이 들어갑니다. CLI 옵션이 버전마다 다르면 여기만 고치세요.
  (옵션이 거부되면 `fallbacks` 의 다음 형식으로 자동 재시도합니다.)
- `path` 에 실행 파일 전체 경로를 넣으면 PATH 를 안 타도 됩니다.
- `enabled: false` 로 잠시 끌 수 있습니다.

## 5. 문제 해결

| 증상 | 확인 |
|---|---|
| `❌ 토큰 없음` | `token.txt` 있는지, 파일 인코딩이 UTF-8 인지 |
| `401` | 토큰 만료/오타. `--check` 로 확인 |
| `403` | Fine-grained 토큰에 **Issues: Read and write** 권한이 빠짐 |
| `codex 못 찾음` | `where codex` 로 경로 확인 → `config.json` 의 `path` 에 넣기 |
| 답변이 안 옴 | 앱에서 `@CODEX`·`@GEMINI` 가 켜져 있는지, 턴이 0이 아닌지, `[STOP]` 이 마지막인지 |
| 로그 | 같은 폴더 `worker.log` |

# Agents Room · AI Office

네 단계 에이전트(기획 · 리서치 · 검토 · 최종 정리)가 일하는 **작업방**, **칸반 보드**, **7층 AI 오피스**를
한 화면에 담은 통합 웹앱입니다. 서버 없이 정적 파일만으로 돌아가고, 바꾼 내용은 브라우저
`localStorage`에 남아 새로고침해도 그대로입니다.

- 페이지: <https://joker-xxxx.github.io/office/>
- 이전 Pray Office 현황판(그대로 열립니다): <https://joker-xxxx.github.io/office/pray-office.html>
- 이전 버전 백업: `index.prev-2026-12-13.html`

## 화면

| 화면 | 하는 일 |
| --- | --- |
| 작업방 (`Agents Room`) | Dots(기획) → Muse(리서치) → Grok Bot(검토) → Pickle(최종 정리) 파이프라인, 팀 대화 · 결과물 · 활동 기록, 오른쪽 작업 관리 패널(요청 확인·답변 등록, 복사, 수신함, 작업 중단) |
| 칸반 보드 | 할일 · 진행 중 · 검토 · 완료 4열, 카드 드래그 이동, 우선순위(긴급·높음·보통·낮음), 외부 요청만 토글, 업무 검색, 새 카드 |
| AI 오피스 | 1F~7F 층 선택, 아이소메트릭 3D 방(야경/주간), 최근 처리한 일 · 실행 예정 보드, 안건 체크리스트 |
| Inbox · 승인함 · 모든 작업방 · 에이전트 | 에이전트가 올린 요청 확인, 승인하면 카드가 완료로 이동, 작업방 목록, 에이전트 소개 |
| 채널 (# 업무 · # 자유대화) | 간단한 메시지 스레드 |

### 조작

- `⌘N` / `Ctrl+N` 새 작업방, `⌘K` / `Ctrl+K` 칸반 검색
- 대화 입력창에서 `Enter` 전송, `Shift+Enter` 줄바꿈, `@` 로 담당 에이전트 지정
- 카드 클릭 → 작업방이 연결돼 있으면 작업방으로 이동, 아니면 카드 수정
- 모바일: 상단 메뉴(드로어), 하단 탭(작업방 · 칸반 · 오피스 · 승인함 · 더보기)

## 파일

```
index.html                    통합 앱 (앱 셸)
assets/agents-room/app.css    스타일 (다크 크롬 + 오피스 라이트 테마, 반응형)
assets/agents-room/app.js     상태·화면·이벤트 (localStorage 저장)
assets/agents-room/scene.js   AI 오피스 아이소메트릭 SVG 렌더러
pray-office.html              이전 Pray Office 현황판 (data/status.js 사용)
chat/ storytoob/              기존 하위 페이지 (그대로)
```

## 피클 미니앱

같은 번들을 `work/mini-apps/agents-room/`에 두고 피클 미니앱으로도 등록했습니다.

- 미니앱 id: `e2766f96-7397-4e4a-98ff-42ba0c30320d`
- 미니앱 페이지는 상대 경로(`app.css`, `scene.js`, `app.js`)를 쓰는 같은 앱입니다.
- 페이지를 고칠 때는 `work/office/assets/agents-room/`을 고친 뒤 세 파일을 미니앱 폴더로 복사하고
  `mini-app update`로 올립니다.

## 로컬에서 보기

```bash
cd work/office
python3 -m http.server 8765
# http://127.0.0.1:8765/
```

(앱은 `file://`로 열어도 대부분 동작하지만, 브라우저에 따라 스크립트 로딩이 막힐 수 있어
간단한 정적 서버로 확인하는 것을 권장합니다.)

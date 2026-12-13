# Agents Room · AI Office

실제로 돌아가는 담당(줴줴이야 · 해린봇 · 쿠마몬봇 · 크몽·정산 워커)의 **작업방**, **칸반 보드**,
**7층 AI 오피스**를 한 화면에 담은 통합 웹앱입니다. 화면의 안건·카드·층은 지금 진행 중인 일
(해린봇 69a7327, 제티 구인, 생활비·작업비 시트, 크몽 감시, Storytoob, AWS)입니다.
정적 페이지는 마지막 배포 시점 값(정적 스냅샷)을 보여 주고, 피클 미니앱에는 구글 시트를 읽는
백엔드(`app.py`)가 붙어 있어 열 때마다 `실시간 연동` 값으로 바뀝니다. 바꾼 내용은 브라우저
`localStorage`에 남습니다.

- 페이지: <https://joker-xxxx.github.io/office/>
- 이전 Pray Office 현황판(그대로 열립니다): <https://joker-xxxx.github.io/office/pray-office.html>
- 이전 버전 백업: `index.prev-2026-12-13.html`

## 화면

| 화면 | 하는 일 |
| --- | --- |
| 작업방 (`Agents Room`) | 담당 에이전트(줴줴이야·해린봇·쿠마몬봇·크몽·정산 워커), 팀 대화 · 결과물 · 활동 기록, 오른쪽 작업 관리 패널(담당 변경, 이어서 처리 요청, 요청문 복사, 수신함, 작업 중단) |
| 칸반 보드 | 할일 · 진행 중 · 검토 · 완료 4열, 카드 드래그 이동, 우선순위(긴급·높음·보통·낮음), 외부 요청만 토글, 업무 검색, 새 카드 |
| AI 오피스 | 1F~7F 층 선택, 아이소메트릭 3D 방(야경/주간), 최근 처리한 일 · 실행 예정 보드, 안건 체크리스트 |
| Inbox · 승인함 · 모든 작업방 · 에이전트 | 에이전트가 올린 확인 요청, 확인하면 카드가 완료로 이동, 작업방 목록, 에이전트 소개 |
| 채널 (# 업무 · # 자유대화) | 간단한 메시지 스레드 |

### 조작

- `⌘N` / `Ctrl+N` 새 작업방, `⌘K` / `Ctrl+K` 칸반 검색
- 대화 입력창에서 `Enter` 로 메모 저장(앱에 저장 + `prompt:` 링크로 줴줴이야에게 전달), `Shift+Enter` 줄바꿈, `@` 로 담당 지정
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
- 미니앱 페이지는 상대 경로(`app.css`, `scene.js`, `app.js`)를 쓰는 같은 앱이고,
  `app.py`가 `GET api/load`·`GET api/refresh`로 구글 시트를 읽습니다.
  - `생활비 정산!G1:H24` · `월세·관리비!A1:G24` · `작업 내역!A1:I60` (생활비 정산 및 작업비)
  - `지원자 명단!A1:D60` (당근 지원자 관리명단) — 이름·연락처는 내려보내지 않고 총원·지역 인원만 셉니다.
  - 시트를 못 읽으면 마지막 캐시로 답하고 화면에 `캐시 값` 배지를 답니다.
- 페이지를 고칠 때는 `work/mini-apps/agents-room/`을 먼저 고치고 `work/office/assets/agents-room/`으로
  복사한 뒤 `mini-app update`로 올립니다.

## 로컬에서 보기

```bash
cd work/office
python3 -m http.server 8765
# http://127.0.0.1:8765/
```

(앱은 `file://`로 열어도 대부분 동작하지만, 브라우저에 따라 스크립트 로딩이 막힐 수 있어
간단한 정적 서버로 확인하는 것을 권장합니다.)

## 공개 페이지에 개인정보 올리기 전 (2026-12-14 보안점검 반영)

이 저장소는 공개(GitHub Pages)입니다. `data/status.json` 은 물론 **정적 페이지 파일**
(`index.html`, `assets/agents-room/app.js`, `chat/index.html`, `storytoob/js/*` 등)에
메일 주소·계정번호·금액을 손으로 적으면 그대로 인터넷에 나갑니다.

커밋 전에 한 번 돌려 주세요:

```bash
python3 update_dashboard.py --check     # 민감정보 없음 ✓ 이어야 커밋
```

스캔은 `status.json` + 페이지 파일 16개를 이메일·휴대전화·주민번호·계좌/카드·12자리 계정번호·구체적 금액으로 검사합니다.

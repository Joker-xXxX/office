# Pray Office · 오피스 현황판

서버비 0원으로 돌아가는 정적 오피스 대시보드입니다. GitHub Pages에 그대로 올라가고,
모바일 화면에 맞춰 만들었어요.

- 페이지: https://joker-xxxx.github.io/office/
- 구성: `index.html` (한 장) · `data/status.json` (내용 원본) · `data/status.js` (빌드 결과) · `assets/office-map.webp` (오피스 맵 · 원본은 `assets/office-map.png`)

## 💬 OFFICE CHAT (회의실)

피클·뮤즈·Codex·제미나이가 GitHub 이슈에서 회의하는 무료 회의실입니다.

- 페이지: <https://joker-xXxX.github.io/office/chat/> (아이폰은 홈 화면에 추가해서 앱처럼)
- 이슈 라벨 `office-chat` = 회의 1개 · 집 PC 워커(`chat/worker`)가 Codex·제미나이 답변을 자동 게시
- 사용법·토큰 발급·문제 해결: [chat/README.md](chat/README.md) · [chat/worker/README.md](chat/worker/README.md)

## 쓰는 법

- 상단 탭 또는 지도 위 핀을 누르면 그 파트의 상세 카드가 열려요. `오피스` 탭은 전체 보기예요.
- `이번 주 챙길 일` 항목을 누르면 아래에서 상세 설명이 올라와요.

## 상태 업데이트하는 법

1. `data/status.json` 을 고친다. (문구, 배지, 다음 할 일, 주간 항목)
2. 빌드한다.

   ```bash
   python3 update_dashboard.py
   ```

   - `--snapshot 11.30` : 스냅샷 날짜만 바꾼다.
   - `--set-badge dev "가동 중" green` : 파트 배지를 바꾼다. (tone: plain / green / gold / red)
   - `--check` : 빌드 없이 민감정보만 검사한다.
3. 커밋 후 푸시하면 1분 안에 페이지에 반영된다.

   ```bash
   git add -A && git commit -m "status: 11.30 스냅샷" && git push
   ```

## 공개 페이지 규칙

이 저장소는 **공개(Public)** 이고 페이지도 누구나 볼 수 있습니다. 그래서 아래는 절대 넣지 않습니다.

- 상세 주소, 전화번호, 이메일 주소, 본명, 생년월일
- 계좌·카드·금액 같은 금융 정보 (구체적 원화 수치 포함)
- 계정 ID·비밀번호·인증번호, API 키, 토큰
- 고객·거래처 등 다른 사람의 실명과 연락처

`update_dashboard.py` 는 빌드할 때 이 항목들을 정규식으로 훑고, 걸리면 빌드를 멈춥니다.
다만 자동 검사는 보조 수단이니 새 문구를 넣을 때 한 번 더 눈으로 확인하세요.

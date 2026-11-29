# Paint Rush UI 디자인 — 2026-11-28

사용자가 마지막으로 제공한 Modern & Clean GUI 이미지를 우선 기준으로 삼는다. 청록·올리브·골드·버건디가 섞이는 배경, 얇은 아이보리 이중 윤곽, 반투명한 정보 면, 간결한 선 아이콘을 사용한다. 기존 시작 일러스트와 골목 그래피티는 유지한다.

## 색상과 글자

- 배경: 청록 #154855, 올리브 #6e9a70, 골드 #c29b5f, 버건디 #8e4d53.
- 정보 면: #1c3439d9, 강조 면 #152b33ed. 아이보리 #fffdf2와 보조 글자 #d3ded8.
- 주 행동: 밝은 아이보리 면 + 짙은 청록 글자. 오류: #ff9b9f.
- 기존 Rajdhani와 한국어 시스템 글꼴 유지. 랭크·플레이어 4색은 의미가 있으므로 별도 유지.

## 화면과 동작

기존 콘티의 화면 구조를 유지한다. 덱은 상세/6장 슬롯/카드 목록 3열, 작은 화면에서는 세로 흐름이다. 슬롯을 선택하고 목록 카드를 누르면 해당 슬롯이 교체된다. 방향키로 슬롯 선택 가능. 변경 시만 저장 가능하고, 저장 중 중복 요청과 편집을 막는다. 성공/실패와 재시도 상태를 표시한다. 저장 API 및 덱 규칙은 기존 것을 사용한다.

인게임은 타이머/게임판/코스트·다음 카드/3장 손패/점령률을 유지한다. 카드 부채꼴과 선택 들림, 매칭 카운트다운, 결과 행 등장, 버튼 클릭과 수치 변경에 피드백을 준다. 페이지 전체가 계속 요동치는 효과는 추가하지 않는다. 정보 등장 350~450ms, 클릭 260ms, 수치 변화 330ms. OS 모션 줄이기에서는 CSS 모션과 피드백을 정지하고 숨긴 탭의 피드백도 중단한다.

## 구현 및 확인

src/styles/modern-ui.css가 기존 스타일 다음에 적용된다. UiFeedback.tsx는 화면 피드백만 담당하며 게임 상태를 바꾸지 않는다. CardFace.tsx는 덱의 종류/코스트/아이콘/이름을 표시한다. 미구현 메뉴를 추가하지 않는다.

검수 진입점 design-preview.html은 모의 데이터만 사용한다. design-screenshots/review-modern.mjs로 파일 기반 독립 미리보기를 생성하고 Chrome에서 9화면×5해상도, 이미지 누락·가로 넘침·실행 오류, 덱 편집/저장/실패/키보드, 모션 줄이기를 확인했다. 실제 DB 다중 접속 경기 결과와 구분한다. 제품 진입점은 dev.html이다.

## 2026-11-28 lobby and navigation refinement

ScreenTransition now captures an inert DOM presentation snapshot before the previous page unmounts. It does not remount an outgoing React tree, repeat page fetches or keep live gameplay subscriptions alive for a visual transition. Independent translate/opacity animations preserve established transforms. Wall/ground/props/HUD/buttons use weights .15/.3/.4/.8–1/1.1–1.4/1.5–1.9. Foreground exits in about 247–315ms and the wall in 545ms; entrance uses a 580ms easing with a small depth delay. Effects are cancelled after completion, navigation interruption, hidden tabs and reduced motion. Canvas capture is best-effort; actual live-match exit remains to be checked during the next in-game session.

Lobby wall-v2 has a smaller physical mural centered on the wall, with more spray cans, crates, buckets, a bent sign and barricade. Existing five source layers are preserved, with the floor layers reduced in depth and corner props scaled down. UI is larger and grouped into play, collection/account, rank, records/help/settings. The default UI scale is 110%; settings offers 100/110/120%, persists locally and changes fonts/control sizes without zooming the game map.

Functional pages: profile nickname and preferred character PATCH, real 4-player statistics and paginated match history; saved SFX volume/mute/preview, fullscreen, reduced motion, UI sizing and reset; existing deck/ranking/character flow. No BGM control without a BGM asset. Shop is now a real server-backed card collection, not an inert menu.

## 2026-11-28 인게임 v2

콘티의 중앙 타이머/전장, 좌측 코스트·다음 카드, 중앙 부채꼴 손패, 우측 점령률을 유지. battle-v2.css가 기존 파일 다음에 적용된다. 청록/아이보리/골드 계열, 전장은 중립 종이색·유리/벽 구분, 네 팀 색은 정보 표시로 사용. 캐릭터 의상은 팀 색과 독립이다.

기본 자동 추적: 시간 기반 이징. Tab hold 전체 맵→release 복귀, 버튼은 전체 보기 토글. M/버튼으로 미니맵 on/off·선호 저장. 마우스 드래그·휠·미니맵 클릭 카메라 이동은 제거. OS/앱 모션 감소를 따른다.

64px×16프레임×4종 및 상태 연결. 원본/아틀라스/검수 페이지는 public/art/sprites/. Chickxel 후처리는 아직 미실행. 상세한 26개 개선·실제/모의 검증 구분·남은 한계는 INGAME_REDESIGN_REPORT.md.

## 2026-11-28 전투 강조 후속

battle-juice.css를 battle-v2 다음에 추가. 시야 확대(가로목표23×15/세로14×19; 맵경계배율하한), 공격/피격 하트2.6초, 궁극기1.6초 물감파동/방울/색테두리/이름배너. HP 요약을 하단2열로 이동해 좌표·목적지 중첩 해결. HUD확대와 골드선택 강조. 모션감소는 정적이고 짧은 효과. 상태와 판정은 서버값 그대로, 연출은 범위판정표시가 아님.

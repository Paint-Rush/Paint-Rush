# Paint Rush 프로젝트 메모리

## 2026-11-28: Modern & Clean 전 화면 UI/UX 1차 적용

실제 작업 `.analysis/latest/Frontend`, 디자인 브랜치 codex/design-first-pass, HEAD6dbac02 확인. 사용자의 마지막 참고 이미지가 우선: 청록 #154855·올리브 #6e9a70·골드 #c29b5f·버건디 #8e4d53 혼합 배경, 반투명 짙은 청록 면, 얇은 아이보리 이중 테두리. 기존 시작 원화/골목5레이어/게임판·API·규칙 보존. `src/styles/modern-ui.css`를 main/design-preview에서 기존 CSS 다음에 불러 전체 시작·인증·로비·캐릭터·대기·인게임·덱·랭킹·결과에 적용. 새 기능 없는 버튼 복구하지 않음. `Frontend/DESIGN_UI.md` 기준 기록.

덱 `DeckPage.tsx`: 콘티의 상세/6장 슬롯/카드목록 3열, 모바일 세로배치; 슬롯선택→카드교체, 실제 카드종류 필터, 합계코스트, 방향키 슬롯이동·radio 접근성, 변경시에만 저장·저장중중복방지·오류재시도. 기존 loadCards/loadDeck/saveDeck 사용. CardFace.tsx는 코드 기반 종류·코스트·선아이콘·이름. 미리보기 저장만 전용localStorage 사용하며 실제 제품은 기존API 유지.

UiFeedback.tsx: 클릭 밝기 피드백, 코스트/점령률/재화 등 실제 텍스트 변경 시 강조, 게임상태변경 없음. 패널·캐릭터·덱상세·손패등장, 카드선택/hover 들림, 카운트다운 매초 remount, 결과행 순차등장. OS reduced-motion에서 CSS/WAAPI 중단; hidden-tab 피드백 중단·unmount정리. 결과화면은 고정1920좌표 대신 반응형grid, 모바일세로스크롤. 회원가입 짧은화면 잘림 수정(세로스크롤로 처음/마지막조작 모두 접근). 기존 손패 아트 보존.

검증: 최종 npm run build(tsc포함) 통과, npm test187/187 통과. Chrome 파일기반 모의데이터 9화면×5크기(1600x900,390x844,844x390,320x640,2560x1080) 가로넘침·이미지누락·pageerror0. 덱방향키/교체/필터/저장후reload/오류후재시도 및 reduced-motion 확인. 클릭WAAPI·수치변경 강조·손패hover들림 실제 확인, 모션줄이기 변경후 active0. 화면캡처 Frontend/design-screenshots/modern-{screen}-{desktop,mobile}.png. 재현 스크립트 review-modern.mjs와 review-events.mjs는 모의데이터전용; 실제DB다중경기검증 아님.

기존5175서버 꺼져있어 원클릭EXE --no-browser로 재실행 exit0. 실HTTP http://127.0.0.1:5175/dev.html 및 /src/styles/modern-ui.css 200확인. 루트구코드미수정, 현재작업 커밋/푸시/공개배포 없음. 기존 다른 작업자의 Backend·게임로직 수정은 그대로 보존.



## 2026-11-28: 골목 메인 메뉴 5레이어 및 화면 가득 채우기

사용자 요청2개 동시완료: ① 사람 없는 게임 전 골목 메인메뉴 콘티 적용 ② 화면 폭 기준으로 모든 해상도에서 빈 여백 없이 렌더. `.analysis/latest/Frontend` 작업. 신규 실제 PNG5개 public/art/lobby-alley/{wall,objects-left,objects-right,floor-base,floor-detail}.png. wall 불투명, 나머지4개 RGBA. 모두 image_gen 제작·벽 스티커 밀도1차 추가보강; 5개 각각 프롬프트 layers.json, 원본 콘티 public/storyboard/lobby-alley-2026-11-28.png 보존. 벽에 직접 그린 Paint Rush 그래피티, 태그·스티커·웅덩이·드럼통·상자. 캐릭터/사람 없음.

LobbyPage의 기존 추상 잉크6개를 5레이어 골목으로 교체. UI는 왼쪽 GAME/DECK, 위 계정·재화·설정/로그아웃, 오른쪽하단 랭킹의 콘티 구성. 실제 콜백/API·SFX 저장 유지, 미구현 SHOP/PROFILE/BGM은 복구하지 않음. 새 스티커형 UI 및 모바일/낮은 가로화면 배치로 lobby.css 재작성. 별도 이미지 애니메이션이나 물리모션을 이번 메뉴에 추가하지 않았음(5레이어는 실제분리 PNG).

StartPage/start.css의 이전 contain/min 폭 제한 및 흐린 확장 배경 제거. max(100vw,177.577svh) 커버 캔버스로 폭을 우선 채우고 높이 부족시 확장. 로고/유체프레임은 그림 캔버스 밖 뷰포트 좌표로 분리해 조작이 잘리지 않게 함. 로비도 max(100vw,177.778svh), 하단 정렬 공유캔버스. 극단적인 화면비에서는 원화 비율을 지키며 가장자리를 크롭하므로 전체 원화가 언제나 모두 보인다는 뜻은 아님. html/body/#root 최소 전체크기 적용.

검증: npm run build(tsc 포함) 통과·npm test187/187 통과. Chrome에서1600x900/2875x1500/2560x1080/390x844/320x640/844x390/640x360의 로비 배경 전면커버·버튼 잘림0·pageerror0, 6개 시작화면 커버/넘침없음 확인. fixture UI 콜백 game/deck/rank/logout, 설정SFX30 저장 확인. 시각 검수/스크린샷은 mock 계정 fixture이며 실제 DB 경기 검증 아님. 이미지 Frontend/design-screenshots/lobby-alley-{1600,390}.png. 임시검수 HTML lobby-alley-review.html은 모의데이터 전용이고 제품진입점은 dev.html. 활성서버5175에서 소스 반영, dist/index.html 재생성. 루트 구Frontend 미수정, 커밋/푸시/배포 없음.


## 2026-11-28: 원클릭 Windows 실행 파일

사용자가 서버를 실행 파일 하나로 켜고 부족한 프로그램/패키지를 자동 준비하도록 요청. 루트 `Paint-Rush-Start.exe`(Windows x64 .NET Framework GUI, 약27KB) 생성. `launcher/Launcher.cs` + 내장 `launcher/bootstrap.ps1`, 재빌드 `launcher/build.ps1`, 사용/출처/한계 `launcher/README.md`. EXE는 프로젝트 폴더에 둬야 하며 게임 소스까지 포함한 독립 배포본은 아니다. 실제 대상 `.analysis/latest` 고정, 루트 구코드 실행/덮어쓰기 안 함.

기능: Python/Node 탐색, 부족 시 공식 Python3.13/Node24 LTS 설치·준비(노드 SHA256, Python 게시자서명 확인), 필요시 Microsoft VC++ 런타임 확인, Python 패키지 누락/requirements 변경 시 Backend/.venv 갱신, 프론트 모듈 누락/package-lock 변경 시 npm ci. PostgreSQL 설치본/공식EDB portable fallback, 기존 Backend/.env 우선, 없으면 기존 55432 paint_rush_dev 우선. 최초 새PC는 별도DB; 기존DB삭제·메이저업그레이드·Git pull 없음. 숨김 백그라운드 시작·API/페이지 health wait·포트충돌회피·중복실행 방지(C#mutex+PS file lock)·사이트 자동 열기. Vite config는 PAINT_RUSH_API_TARGET과 PAINT_RUSH_LAUNCHER 지원; HTTP/WS 프록시를 선택된 API포트로 연결. 사용자 코드/수정 커밋하지 않음.

현재 런타임: `%LOCALAPPDATA%/PaintRush/projects/5EF2DBF537AD/`에 config.json/상태/로그. config.json에는 개발 접속정보/JWT키가 있으므로 출력·공유 금지. tools/Python313 및 Backend/.venv를 실제 준비함. 기존 55432 개발 DB와 기존 API8000 재사용. 새 프론트 PID28812, HTTP `http://127.0.0.1:5175/dev.html` 정상; 이전5174는 응답 지연이 있어 건드리지 않고 새 포트 사용. 현재 서버 기동 여부는 다음 세션에서 다시 확인할 것.

검증: 최종 EXE 직접 기본실행 exit0·브라우저 열기, --no-browser exit0, 재실행 시 frontend PID 그대로, 사이트HTTP200·캐릭터4, 로그인 잘못된 자격증명 요청401(실제 로그인API 경로 동작, 성공로그인/계정생성 검증 아님), WS /ws/game handshake 연결 성공. 공식 Node24 LTS 목록·PythonWindows 설치링크18개·PG18ZIP링크2개 파싱 확인. 프론트 빌드 통과, 테스트187/187; 기존 고정포트 문자열개수 검사2개를 실제 Vite 기본/8011 override HTTP/WS proxy 검사로 갱신. 설치돼 있지 않은 Node/PG·VC UAC·새PC 전체환경은 완전 재현 미검증. WindowsPowerShell 종료코드/PSModulePath/UTF8 문제는 실제 EXE 시험 중 수정. EXE SHA256 FEB080513EE0FE4C803BE1DCA82E2DBE7D2C7D48EE7122FC65AFBA52613863BB. 커밋·푸시·공개배포 없음.


## 2026-11-28: 전 화면 불필요 UI 정리

사용자가 배경 움직임 버튼을 예로 들어 전 프로젝트의 불필요 문구·무의미 기능 제거를 직접 요청. `.analysis/latest/Frontend`에 적용: StartPage 수동 motion toggle/state/스타일 제거(자동 모션과 OS reduced-motion/hidden-tab 정지는 유지); LiquidPaintFrame 수동 paused prop 제거. LobbyPage의 실제 미구현 SHOP/PROFILE 메뉴·notice 상태/타이머·연결되지 않은 BGM slider 제거. 실제 저장되는 SFX slider 유지하고 설정을 열 때 해당 입력에 포커스. 설정은 열려 있을 때만 렌더. onDeck/onRanking 미제공 시 무반응 버튼 숨김; 실제 App은 두 콜백을 제공하므로 덱·랭킹 메뉴 유지.

AuthPage 중복 브랜드·계정 유도 질문 삭제(로그인/회원가입 전환 유지), CharacterSelect의 개발 설명 축약, Matchmaking의 내부 방ID·중복 연결상태·서버 준비 설명 삭제(대기인원·카운트다운·에러·취소·재접속 유지), ResultPage 중복 경기종료 kicker 제거/집계 문구 축약. BattleScene의 '서버 플레이'와 상시 조작 장문 제거, 카메라 안내는 줌 표시 tooltip으로 이동. 카드/궁극기 범위·실제 게임 상태·오류·랭킹 기준·보상·덱 저장 등 실기능 정보 보존. 삭제 전용 CSS 정리.

검증: npm run build(tsc 포함) 경고 없이 통과; npm test 187/187 통과(사라진 문구를 요구하던 기존 UI assertion만 현 의미에 맞게 갱신). Chrome에서 실제 standalone 시작 START 한개·모션 계속·로그인 전환, 디자인 fixture 로비/캐릭터/대기/준비/인게임/결과 화면 및 효과음25 저장, 390x844 넘침없음·reduced-motion·pageerror0 확인. 디자인 fixture는 모의 데이터이며 실제 DB 다중경기 검증은 아님. Screenshot Frontend/design-screenshots/ui-cleanup-{start,lobby,character,waiting,ready,game,result}.png. dist/index.html 재빌드, 루트 구코드 미수정, 커밋/푸시/배포 없음.


## 2026-11-28: 콘티 기반 유체형 물감 테두리 재작업

`Frontend/src/pages/LiquidPaintFrame.tsx` 신규. 기존 4색 얇은 띠/SVG CSS path 왕복을 제거하고, 사용자 원본 콘티의 청록·연두 윤곽·겹친 물감자국을 기준으로 곡선형 프레임 구현. 모서리 풀과 얇은 중간 막, 국소 진행파를 cubic Bezier로 연결해 매 프레임 곡면 갱신. 방울은 바깥 물감과 목이 합쳐졌다 늘어나 분리되는 goo filter, 상단 드립은 아래로 길어짐. 합쳐진 전체 표면에만 연두 윤곽 적용해 코너의 선 교차 제거. 반투명 underwash 유지. 실제 유체해석 솔버가 아닌 스타일화된 점성 모션임.

30fps cap, elapsed time 보존 pause, reduced-motion 정지, hidden-tab 정지·rAF/리스너 정리 적용. 배경5/캐릭터4·로고/START 유지. npm run build(tsc 포함) 통과; Chrome 실화면에서 contour 및 time 변화·pause 정지·reduced-motion 정지·390x844 가로넘침 없음·START 인증전환·pageerror0 확인. 이미지 `Frontend/design-screenshots/start-fluid-storyboard-{desktop,mobile}.png`. dist/index.html 재생성. 원본 이미지/게임 로직 변경 없음, 커밋·푸시·배포 없음.


## 2026-11-28: 모션 강화·배경 5레이어·액체 프레임

사용자 후속 피드백에 따라 배경을 하늘/도시/바닥/상단 렌즈 물감/하단 렌즈 물감 5개로 재구성. 가중치 .08/.30/.70/1.25/2.00으로 차등 강화. 캐릭터4 레이어 유지, 시간 드리프트 약2.5~3.6배 강화, 밝기 .95~1.07·색상각 -4~5도·24초 황혼 필터, 빛 변화18초. 이미지 없는 가장자리 문제 대응: 캐릭터크기 약10~12% 확대(옐로 .86, 그린/레드1.10, 블루1.12), 배경 overscan1.07 및 세로/가로 여백의 흐린 확장 배경 적용. SVG로 4색 물감 테두리 추가: 상하 path morph·좌우 swell·드립 신축, 작은 displacement 질감. 장식 SVG 프레임은 배경5개의 개수에 포함하지 않음. 테두리도 pause/reduced-motion/hidden-tab 처리. 데이터 기록 public/art/start-layers/layers.json 갱신.

검증: npm run build(tsc 포함) 통과; Chrome에서 배경5+캐릭터4·가중치별 포인터 이동 차이(가까운 레이어 약28px, 먼 하늘 약1px)·액체 path 변화·모든 테두리 모션 일시정지·reduced-motion 애니메이션0·390x844 넘침없음·START 인증전환·pageerror0 확인. 스크린샷 Frontend/design-screenshots/start-liquid-frame-{desktop,mobile}.png. 원본이미지/게임 규칙 보존, dist/index.html 재생성. 커밋/푸시/배포 없음.


## 2026-11-28: 메인 화면 7+4 레이어 모션 적용

`.analysis/latest/Frontend`의 StartPage에 배경 7렌더 레이어(하늘/도시/바닥/렌즈 물감4색) + 캐릭터4독립 RGBA 레이어를 적용. 새 에셋은 public/art/start-layers의 background.png, red/blue/green/yellow.png 및 프롬프트·가중치 기록 layers.json. 배경3개는 복원 배경을 CSS 마스크로 분리하고, 렌즈4개는 원화 코너 마스크 재사용이므로 7장의 재생성 배경 PNG가 아님. 캐릭터를 움직여도 잔상이 남지 않도록 image_gen으로 빈 도시/바닥을 복원. 원화와 픽셀 단위 동일 분리는 아니며 소품/질감 일부 변화 가능; 원본은 그대로 보존. 옐로 추출 크기는 .78 보정. 그린 흰 배경 잔여물 추출본은 폐기·재생성.

각 레이어의 가중치(.12~1), 13~31초 배경 드리프트, 6.3~8.1초 캐릭터 미세 상하/회전, 48초 색조/32초 황혼빛 변화, 관성 포인터 시차 적용. 로고·START는 고정. 캐릭터는 2.5D 레이어 움직임이며 관절 리깅/전투 프레임 애니메이션은 아니다. pause 버튼, reduced-motion 원화 대체, 이미지 로딩/실패 fallback, hidden-tab 일시정지, 포인터 정지 시 rAF 종료/리스너 정리 구현.

검증: 현재 작업 빌드(tsc 포함) 통과. Chrome standalone 실제 렌더에서 7+4개 확인, 이미지13개 정상, 시간에 따른 캐릭터 transform 변화, 포인터에 따른 가중치별 서로 다른 이동행렬, 전체 CSS animation pause, reduced-motion 원화, 에셋 누락 fallback, 세로390x844 가로넘침 없음, Enter 인증전환 및 pageerror0 확인. screenshots: Frontend/design-screenshots/start-motion-{desktop,pointer,mobile}.png. 선택적 영상 녹화는 ffmpeg 미설치로 생성하지 못했으며 영상 파일은 없다. dist/index.html은 재빌드됨. 루트 오래된 Frontend와 게임 로직은 수정하지 않음. 커밋/푸시/배포하지 않음.


## 2026-11-28: 메인 화면 최종 제공 에셋 적용

사용자 제공 `C:/Users/snowm/Desktop/자구그림/로고.png`와 `메인화면 일러스트.png`를 `.analysis/latest/Frontend/public/art/paint-rush-logo-v2.png`, `main-screen-v4.png`로 원본 복사했다. 로고는 사용자가 선택한 2차안이며 실험적 3차안이 아니다. `StartPage.tsx`와 `start.css`를 중앙 독립 투명 로고·배경 일러스트·하단 노란 START 버튼의 콘티 구성으로 교체했다. 시작 효과음과 onStart→인증 전환은 유지. 세로 화면은 원화 비율을 보존해 상하 여백을 허용한다. 루트의 오래된 Frontend는 수정하지 않았다. `npm run build`(tsc 포함) 통과. Chrome headless로 실제 standalone 빌드의 1600×900/390×844 렌더·이미지 로드·가로 넘침 없음·pageerror 없음, START 클릭/Tab+Enter 인증 화면 전환 확인. 스크린샷: `Frontend/design-screenshots/start-2026-11-28-{desktop,mobile,focus}.png`. 현재 Vite 개발 서버 127.0.0.1:5174를 시작했으며, 자동화 Chrome의 loopback 접근은 환경 정책으로 차단돼 실제 시각 검증은 dist/index.html을 file://로 열어 수행했다. 이전 사용자 변경은 보존했고 커밋·푸시·배포하지 않았다. 새 이미지 제작 내역과 프롬프트는 루트 design-drafts에 있다.

## 최신 추가 기록: UI 다크 잉크 재설계 - 랭킹·배틀 HUD 포함 전 화면 완료 (2026-11-26)

사용자가 "둘 다 진행"(랭킹 페이지 + 배틀 HUD)을 확인해 이전 턴에서 보류했던 나머지 2개 화면도 다크 잉크 테마로 마무리했다. `RankingPage`(`rank.css`)는 `.rank-badge`/`.rank-summary`/`.rank-table`/`.rank-history`/`.ranking-page` 공유 블록의 `--ink`/`--paper` 토큰을 `var(--ink-text)`/`var(--ink-panel)`로 교체해 한 번에 전환했고, 티어 색상(브론즈~챌린저)은 다크 배경 대비를 위해 약간 밝게 조정했다. 결과 화면의 `.match-rank`/`.match-reward` 패널도 같은 방식으로 이미 전환됨(전 기록 참고). **버그 발견 및 수정**: `art-direction.css`에 남아있던 구버전 `.rank-page`/`.ranking-page` 크림톤 배경 규칙이 삭제 전까지 실제로 화면에 적용되고 있었다 — 처음에는 "나중에 import된 페이지 CSS가 이긴다"고 가정했으나, `main.tsx`가 `import App from './App'`를 CSS import보다 먼저 적어서 App이 끌어오는 모든 페이지별 CSS(App→pages→해당 .css)가 실제로는 `art-direction.css`보다 먼저 평가된다는 것을 라이브 브라우저 확인으로 발견함. 즉 동일 셀렉터 동률이면 art-direction.css가 이긴다 — 이후 화면은 "import 순서에 의존하지 말고 구버전 규칙을 직접 지운다" 원칙으로 수정. 로비 랭크 위젯도 `rank.css`에 남아있던 구버전 `.lobby-rank`/`.lobby-rank-open`(크림톤) 전체 정의가 죽은 코드로 남아있어 제거했고, 박스모델 리셋(`width:auto` 등) 공유 셀렉터는 유지했다.

배틀 HUD(`src/game/battle.css` 기반 레이아웃 + `art-direction.css` 색상 오버라이드)도 다크 글래스로 전환했다: 타이머·플레이어 정보·HP·카메라 힌트·미니맵·코스트바·핸드카드·궁극기 버튼·커버리지바·녹아웃/스턴/폭탄 배너·사망·연결끊김 오버레이 전부 `var(--ink-panel)` 반투명 유리 + `backdrop-filter: blur()` + `var(--ink-edge)` 테두리로 통일. 단, **실제 게임판(`.battle-map`)의 캔버스 배경은 흰색 그대로 유지** — 채색 타일의 대비/가독성이 게임플레이에 직결되므로 CLAUDE.md의 "게임 가독성을 일반적 안티패턴 제거보다 우선한다" 원칙에 따라 의도적으로 건드리지 않았고, 미니맵 SVG의 플레이어 점·뷰포트 사각형의 흰색 stroke(`BattleScene.tsx` 인라인)도 타일 색상과 무관하게 항상 보이기 위한 것이라 판단해 그대로 둠. 카드 사용가능=초록, 궁극기 준비완료=노랑/골드 글로우 색상 의미는 기존 크림 버전의 의미 체계를 유지한 채 다크 팔레트로만 치환. 실제 2계정 매칭(tester_green·tester_red, 4인 큐 확인됨)으로 매칭 완료 2x2 그리드 화면과 실제 배틀 HUD를 라이브로 확인, 콘솔 에러 없음. `npx tsc --noEmit`·`npm test`(187/187)·`npm run build` 통과. 이로써 Start/Auth/Lobby/CharacterSelect/Matchmaking/Result/Ranking/BattleHUD 전 화면의 다크 잉크 UI 재설계가 완료됨. 커밋·푸시는 하지 않음.

## 이전 기록: UI 다크 잉크 재설계 1차 (2026-11-25)

사용자가 기존 크림색 그래피티 콘티풍 UI를 전면 거부하고 (`아니 콘티 느낌으로 만들어 달라니까;; codex 가 만든 일러스트 안에 있는 캐릭터는 심지어 우리게임 캐릭터도 아니잖아`) 이터널 리턴·붕괴·원신·젠존제 등 모던 서브컬쳐 게임 UI 방향으로 재설계, 불필요한 텍스트/장식 제거, 빈 공간은 직접 생성한 스플래툰풍 물감 스플래시 이미지로 채울 것을 요청했다. `.analysis/latest/Frontend`에서 Start/Auth/Lobby/CharacterSelect/Matchmaking/Result 6개 화면을 다크 글래스(`--ink-void`,`--ink-panel`,`--ink-edge` 등 `art-direction.css` 토큰) + Rajdhani/Inter 폰트 + 색상별 액센트(캐릭터 4색)로 전면 재작성했다. 잉크 스플래시는 PIL로 직접 생성한 `public/art/ink/splat-*.png`, `dot-*.png`(겹친 원 블롭 + 테이퍼드 폴리곤 드립, 외부 소스 없음). CharacterSelect는 스토리보드 좌표 고정 레이아웃을 버리고 플렉스 기반으로 완전히 새로 작성(캐릭터 전환 시 액센트 색 실시간 전환). Matchmaking/Result는 테스트가 정확한 class/속성 문자열을 regex로 검사하므로 TSX 구조·클래스명·텍스트는 그대로 두고 CSS만 재작성(배경 storyboard 이미지는 `visibility:hidden`으로 숨기고 다크 그라디언트로 대체), 장식용 `<svg>`/`<i>` 조형물(스크리블·드립·우승자 좌우 장식선)만 제거하고 `result-ink`/`match-ink` div로 교체했다. `rank.css`의 `.match-rank`/`.match-reward`(결과 화면에 뜨는 랭크·보상 패널)도 크림 테마가 남아 있어 함께 다크로 전환; RankingPage 본체(`.ranking-page` 등)는 아직 미착수. 전역 `button { display:block; width:200px; margin:48px auto 0 }` 오버라이드 때문에 새 커스텀 버튼마다 `width:auto; margin:0; display:...` 명시가 또 필요했던 패턴이 재발(기존 교훈과 동일). `npx tsc --noEmit`·`npm test`(187/187)·`npm run build` 모두 통과, 실제 2계정 로그인→캐릭터 선택→매칭→배틀 진입까지 브라우저로 라이브 검증(콘솔 에러 없음); Result 화면은 esbuild로 정적 렌더링한 프리뷰 HTML로 시각 검증(실제 경기 종료까지 플레이하지 않음). 배틀 HUD(`battle-scene` 등)는 사용자가 명시적으로 불평하지 않아 기존 크림 톤 그대로 유지, 재설계 여부는 미정.

## 최신 추가 기록: Codex·Claude 디자인 품질 스킬 설치 (2026-11-25)

사용자가 GitHub와 논문을 조사해 AI slop 디자인을 줄이는 스킬을 두 AI가 이 프로젝트에서 쓰게 적용하도록 요청했다. 루트 및 `.analysis/latest` 각각의 `.agents/skills`(Codex), `.claude/skills`(Claude Code)에 impeccable 4.10.0, Anthropic frontend-design, 프로젝트 자체 paint-rush-design-quality를 설치했다. 공통 기준은 `DESIGN_QUALITY.md`, 출처·정확한 커밋·설치 해시는 `DESIGN_SKILLS_INSTALL.json`, 논문/한계는 품질 스킬의 `references/evidence.md`에 있다. AGENTS.md·CLAUDE.md에서 연결했다. upstream 라이선스·notice·Windows launcher를 보존했고 이 턴에서 launcher/다운로드 엔진을 실행하지 않았다. 3개 Codex entrypoint의 skill validator와 총12개 설치·링크·동일 사본·license 검증 통과. 이는 스킬 설정 완료이며 실제 화면 수정·품질 향상 실험 완료가 아니다. Claude 웹 계정/Cowork에는 별도 설치하지 않았다. 기존 디자인 소스 ZIP은 11월23일 자료이므로 이번 설정은 포함하지 않는다.

## 최신 추가 기록: 디자인 1차 적용 (2026-11-23)

사용자는 최신 main 기준으로 **디자인만 수정**하고 콘티 기반 일러스트를 적용한 뒤 다른 AI에게 인계할 MD를 요청했다. `.analysis/latest/Frontend`에 디자인 변경이 적용됐다. 이 폴더는 이제 단순 무수정 분석 사본이 아니라 1차 디자인 작업 사본이다. 루트의 옛 Frontend는 그대로다. 상세 작업·경로·이미지 프롬프트·검증·남은 작업은 루트 `DESIGN_HANDOFF.md`를 먼저 읽는다. 생성 에셋 6개는 작업 사본 `public/art/`, 프론트 테스트 185개·빌드 통과, 8개 디자인 검수 화면의 누락 이미지·브라우저 pageerror 없음. 실제 DB 경기·배포 검증은 별도다. 사용자에게 기능 변경·배포 완료로 설명하지 않는다.

갱신: 2026-11-23 / 사용자 김대호(기획자·팀장)의 요청으로 저장.
목적: 최종 작업 시작 전의 프로젝트 상태·최신 결정·검증 결과를 다음 작업에서도 이어서 사용한다. 이 파일은 영구적인 제품 내장 메모리 보장이 아닌 저장소 기반의 지속 기록이다.

## 1. 반드시 먼저 알아야 할 버전 차이

- 루트 작업 폴더: `C:/Users/snowm/Desktop/Paint-Rush`, main `8c7057b`. 추적 코드 수정 없음. 이전 분석에 사용한 오래된 코드다.
- 2026-11-23 GitHub 브랜치 목록 확인 및 최신 main 복제: `9fddf3ca8deda5958a96a06963f2719b67935345` (PR #46 timer-recovery).
- 분석용 최신 소스: `.analysis/latest`. 별도의 shallow clone이다. 기존 루트 브랜치/사용자 파일은 업데이트하거나 병합하지 않았다.
- 원격 저장소: https://github.com/Paint-Rush/Paint-Rush
- 분석은 최신 main 기준이다. 나중에 원격 HEAD가 바뀌면 다시 대조한다. 브랜치별 모든 미병합 변경을 검증한 것은 아니다.
- 루트의 오래된 소스를 기준으로 공격/부활/랭킹 등을 다시 만들면 중복 개발이 된다.

## 2. 사용자 의도와 일정

- 사용자: 김대호 / SNUWMAN. 기획, 밸런스, 일러스트·캐릭터·카드·로비 배경, 서버 배포 준비가 주요 역할이다.
- 기존 9일 계획은 사용자가 11월 16일 시작~24일 완료로 바꿨다. 공식 제출일은 12월 1일이다. 상단 15~23일, 하단 기능 동결 21일은 오래된 문구다.
- 현재 요청은 최종 구현 전에 프로젝트와 데이터를 재분석하고 기억하는 것이다. 이 턴에서 제품 기능 구현이나 배포를 시작하지 않았다.
- 이전 계획을 그대로 재실행하지 않는다. 최신 코드와 11월 20일 회의 내용에 따라 완료 항목을 제외하고 남은 작업을 잡는다.

## 3. 근거 자료와 우선순위

1. 사용자의 현재 직접 지시.
2. 최신 코드로 확인한 실제 동작·새로 실행한 검증 결과.
3. 사용자가 제공한 11월 15일 추가 개발 보고, 11월 20일 회의록(21일 게시).
4. 루트 `제목 없음.txt`의 밸런스 기획안. 코드와 다른 부분은 아래에 표시했다.
5. 원 기획서와 과거 Discord 기록·옛 일정은 배경 및 변경 이력.

원 기획서: https://docs.google.com/document/d/1hFCD6ywqP5f4-nMrweocpz60g9xgGN0f/edit
앞선 턴에서 읽은 평가 필수 조건: 직접 구현 자료구조·알고리즘 3종 이상(탐색 1종 포함), 맵 3종 또는 절차적 생성, 5분 이상 플레이, 시작→플레이→결과→다시 하기, 전원 코드 기여, 출처·AI 활용 기록. 원 기획서 온라인 재조회는 이번 턴에 하지 않았다.

Discord 내보내기: `자료구조 게임프로젝트__1559078628292038716`. 11월 15일 당시 574개 메시지, 채널/스레드 19개, 이미지 48개, 발표 PPTX/PDF 19장. 과거 턴에서 대화 전체와 첨부 콘티·캐릭터 후보·발표 본문 확인. 15일 밤 이후 내용은 내보내기에 없으므로 이번 사용자 제공 메시지를 추가 근거로 사용한다. 음성 대화 내용이나 삭제된 메시지를 읽었다고 주장하지 않는다.

## 4. 최신 회의로 바뀐 역할·우선순위

11월 20일 회의 기준:
- 최우선: 인게임 완성 및 프론트 디자인. 백엔드는 거의 완성됐다는 팀 보고.
- 길명원: 랭킹 개발 완료 보고, 인게임 UI 및 디자인(Chickxel 활용), Dockerfile 준비.
- 김범서: 현 작업 후 디자인·서포팅. BFS/DFS/다익스트라와 컬러리서 최단 경로 작업이 회의에서 제안됨. 실제 담당 확정·구현 여부는 코드 확인과 구분한다.
- 김대호: 밸런스 기획 완료 보고, 컬러리스/컬러리서 카드 개발, 일러스트·캐릭터·카드·로비 배경, 서버와 웹앱 서버 세팅.
- 상점 방향은 카드 판매. 옛 계획의 꾸미기 상품 1종 가정을 최신 결정으로 취급하지 않는다.
- 서버/정적 웹/웹앱 서버의 의미와 배포 대상은 아직 구체 명세가 부족하다. 실제 인프라·접속 권한·도메인은 확인되지 않았다.
- 개인정보·가족 사정은 개발 상태 메모리에 보관하지 않는다.

## 5. 최신 코드 아키텍처

- Frontend: React 19 + TypeScript + PixiJS 8, Vite 개발 프록시. 서비스 모듈과 하나의 GameSocket 상태를 App에서 공유.
- Backend: FastAPI + WebSocket, SQLAlchemy + PostgreSQL. 실시간 룸·위치·점령 상태는 프로세스 메모리, 계정/결과/랭크/보상은 DB.
- 인증 JWT. DB 환경변수와 비밀키는 `.env`; 값이나 자격증명을 메모리에 복사하지 않는다.
- `main.py`가 auth/deck/level/profile/rank/ranking/match/wallet/WebSocket 라우터를 등록.
- 화면: Start→Auth→Lobby→CharacterSelect→Matchmaking/Ready→Game→Result→Lobby. RankingPage 별도 존재.
- `websocket.py`: 인증, 큐, 상태 복원, 카드/궁극기 검증·적용·동기화, 결과 저장·개별 보상 전달, 연결 예외와 타이머 복구 담당.
- 테스트는 전용 PostgreSQL `paint_rush_test`만 허용. DB 테스트는 테이블 초기화가 있으므로 운영 DB에 실행하지 않는다.
- 현재 10개 DB 모델: User, UserProfile, UserLevel, UserDeck, Match, MatchPlayerResult, UserRank, RankHistory, UserWallet, MatchReward.

## 6. 구현이 확인된 게임 기능

### 경기·매칭·맵
- 20×20, HP 3, 초기 코스트 6/최대 10. 준비 10초, 경기 300초, 240초부터 데스매치. 회복 0.86초→0.45초.
- 룸 인원은 2 또는 4. 4명 대기 시 즉시 매칭, 2명 이상 상태로 10초 대기 후 2명 매칭. 3명 룸 생성이 아니다.
- default/crossroads/glass_garden 세 맵을 검증 후 무작위 선택. test.json은 별도 테스트 맵. NORMAL/GLASS/BLOCKED. 맵 에디터 존재.
- 재접속 시 룸·손패·타일·HP·부활 상태·결과 복원. 종료 후 결과 저장, 퇴장·새 경기 흐름 존재.
- 타이머 실패 재시도·중단 상태 ABORTED, WebSocket 전송 실패 격리 코드 추가됨.

### 카드·공격·생존
- 카드 종류 4종(덱 슬롯 6개와 구분): move_dash(2), move_jump(3), attack_slash(3), attack_bomb(5).
- 두 이동 카드 모두 현재 1칸 BFS 경로. 이동 경로를 채색. 방어 카드 없음.
- Slash: 상하좌우 인접 NORMAL 타일을 자기 색으로 칠하고 범위 내 상대에게 피해.
- Bomb: 맨해튼 거리 3 이내 중심의 3×3 범위. 상대 소유 NORMAL 타일을 중립화한다. 자기 타일은 보존. 단순히 자기 색으로 칠하는 폭탄이 아니다.
- 두 공격의 플레이어 피해는 현재 1. HP 0이면 기절, 킬/데스 집계, 10초 후 최초 스폰에서 HP 회복·부활. 기절 중 카드/궁극기 사용 금지.
- `attacks.py`, `game_engine.py`, `websocket.py`에 실제 적용 코드 존재. 옛 '이벤트만 있음' 진단은 폐기.
- 덱 GET/PUT·검증·영속 저장·매칭 반영·LinkedQueue 순환 구현. 프론트 덱 편집 화면과 저장 호출은 이번 소스 검색에서 확인하지 못함.

### 캐릭터·궁극기·입력
- 테스트 캐릭터 2개만 정의. 일러스트 매핑은 빈 객체. 최종 4색 캐릭터가 구현됐다고 보면 안 된다.
- ultimate_01: 자기 중심 3×3 NORMAL 채색.
- ultimate_02: 거리 3 이내 중심 3×3에서 상대 점령 타일 획득. 미점령 타일 제외.
- 경기당 최대 1회, 사용 제한·범위·프론트 미리보기·실제 타일 갱신 존재. 현재 궁극기 처리에는 플레이어 피해 호출이 없다.
- 입력 1/2/3 카드 선택, Space 또는 좌클릭 사용, Q 궁극기 선택, R 내 위치 복귀. Escape/우클릭/재클릭은 선택 취소. Space 복귀라는 옛 제안은 폐기.
- 카메라 확대·드래그·복귀·미니맵 존재. 약 15×15 기본 시야·지속 추적 및 최종 콘티 일치는 실화면 검증 필요.

### 결과·정렬·랭크·보상
- 결과 우선순위: 현재 점령→누적 채색→킬 내림차순, 카드 수→사용 코스트→매칭 순서 오름차순.
- 직접 구현 quick_sort가 `calculate_results`에 실제 연결됨. 이미 완료된 모듈을 다시 작성할 필요 없음.
- 전체 RP 랭킹은 DB 정렬/윈도 함수로 처리. 경기 결과 퀵정렬과 동일 구현이라고 설명하지 않는다.
- 4인 경기만 RP 적용: 1~4등 +30/+10/-10/-30, 0 미만 방지. 2인은 비랭크.
- 브론즈~다이아 각 3단계/100RP, 마스터 1500RP, 챌린저 1800RP 이상+상위100 조건.
- 경험치·골드 보상 및 저장: 4인 100/80/60/40, 2인 50/40. 경험치도 같은 수치. 결과 저장 트랜잭션에 연결됨. 재지급 방지 구조와 보상 이력 존재.
- 레벨 요구 누적 경험치 50×L×(L−1). 로비 골드·경험치·랭크, 결과 보상·RP 위젯과 랭킹 화면 존재.
- 전적 조회·개인 통계 API 추가. 프론트 PROFILE 메뉴는 여전히 개발 예정 안내.

## 7. 남은 기능·기획 차이

- 인게임 최종 UI·일러스트·32×32 픽셀 캐릭터·카드 이미지·로비 배경 적용이 핵심.
- NPC 컬러리서/컬러리스, 그 카드 및 행동 로직, DFS/다익스트라는 최신 main에서 미확인. 현재 탐색 모듈은 BFS와 LinkedQueue, 정렬은 quick_sort.
- 상점 카드판매·소유 카드·구매/장착/덱 연계는 미확인. SHOP 준비 중. 지갑이 있다고 상점 완료는 아니다.
- 이모티콘·실제 사운드·음량 영속 저장 미확인. SETTING은 슬라이더 값만 존재.
- Dockerfile/Compose는 최신 main 파일 목록에 없음. Nginx 예시는 /api/만 전달하고 /users,/cards,/characters,/rankings,/ws 등 실제 경로 전달이 빠져 있다. 개발 Vite 프록시와 운영 Nginx를 혼동하지 않는다.
- 다중 worker/프로세스 확장 시 룸·큐 메모리 공유 문제를 고려해야 한다. 현재 배포를 확인한 것은 아님.

### `제목 없음.txt`와 코드의 불일치
- 기획안: Red 반지름3 원 채색 / Yellow 낙하2초+착지후3초 폭탄(앞 문장 '3초후'와 혼재) / Green 방패 65초 스턴 / Blue 8방향 5칸 채색. 코드에는 테스트 궁극기 2종뿐.
- Green 65초는 오타 여부 확인 필요. 임의로 6.5초로 바꾸지 않는다.
- 기획안 체력: 무피격10초 후 2초마다1 회복, 물감 오버레이로 표시. 현재 자동 회복 코드 미확인, UI는 HP 하트.
- 기획안 약공1/강공2/궁극기3 피해 vs 현재 공격 모두1·궁극기 피해 없음. Yellow 개별 명세2와 일반 궁극기3도 충돌.
- 기획안 승리 기본100000+킬×5000+타일비율×2000, 패배 킬×3000+타일비율×1000 vs 현재 등수별100/80/60/40 등. 비율이 0~1인지 0~100인지 확인 필요. 경험치 공식을 재화와 동일시하지 않는다.
- 기획안 Esc 메뉴/종료 확인 vs 현재 Esc 선택 취소. 행동 우선순위와 진행 경기 퇴장 정책을 정해야 한다.
- 점령률 UI는 전체400칸 분모. 과거 제안인 채색 가능 타일 분모는 확정 사양으로 취급하지 않는다.

## 8. 이번 검증 결과

- 최신 분석 사본에서 Frontend npm test: 185 passed, 0 failed.
- 최신 Backend 큐·카드·룸·맵·quick_sort 선택 테스트: 81 passed.
- 전체 Backend pytest는 전용 DB 연결 준비 단계에서 OperationalError로 중단. 임시 분석용 TEST_DATABASE_URL을 사용했으며 실제 DB 연동 결과로 해석하면 안 된다.
- 이전 82/74 테스트 수치는 옛 버전 결과이므로 최신 보고에 재사용하지 않는다.
- 이번에 브라우저 실제 2/4인 5분 플레이·운영 배포·실제 DB 결과 저장을 검증하지 않았다.
- 최신 프론트 `npm run build` 통과: TypeScript 빌드 및 esbuild 번들 생성 완료. 생성물은 분석 사본의 index.html/dist에만 기록됨.

## 9. 최종 작업 순서와 완료 기준

1. 작업 시작 시 원격과 로컬 버전 맞추기. 현재 분석 clone을 참고하되 사용자 루트 작업을 무단 덮어쓰지 않는다.
2. 밸런스안과 최신 코드 차이를 규칙표로 확정: 카드 종류·4색 캐릭터·피해/회복·보상·NPC·상점/카드소유·입력.
3. 인게임 UI/에셋 적용을 우선 진행. 길명원 UI, 김대호 아트/컬러리서 카드/배포, 김범서 지원·탐색 작업은 최신 회의 기준으로 조율.
4. 카드판매 상점과 덱 편집, NPC 등 미확인 기능을 실제 요구 범위에 맞게 작업. 이미 구현된 랭킹·공격·부활은 검수 중심.
5. 전용 DB와 마이그레이션/기존 계정 보정 도구, Nginx 모든 경로+WS, Docker·배포 환경 확인.
6. 서로 다른 클라이언트에서 2인·4인 경기→결산→보상→재접속→재매칭 확인. 맵3종·기절·궁극기·중복 보상·잘못된 입력·동점·단절 검수.
7. 최종 README·출처/AI활용·개발일지·1~2분 영상·5분 발표+3분 시연 마감. 테스트 통과만으로 전체 완성 선언하지 않는다.

## 10. 범위와 한계

이번 결과는 최신 main의 주요 실행 경로·설정·데이터·테스트와 제공된 기획자료의 대조 분석이다. 모든 외부 링크/삭제 메시지/미병합 브랜치/운영 DB/외부 인프라/생성 이미지의 라이선스까지 검증했다는 의미가 아니다. 분석 snapshot은 제품 코드 변경이 아니며, 최신 코드 테스트를 위해 별도 사본에 의존성을 설치했다.

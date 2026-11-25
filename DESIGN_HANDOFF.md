# Paint Rush 디자인 1차 작업 세션 인계

## 2026-11-25 추가 인계: 디자인 스킬

GitHub 원문과 연구를 검토해 루트/디자인 작업 사본 양쪽에 Codex `.agents/skills`와 Claude Code `.claude/skills`를 설치했다. `paint-rush-design-quality`가 공통 `DESIGN_QUALITY.md`를 읽고 `impeccable`(critique/audit/polish) 또는 `frontend-design`으로 연결한다. 고정 source SHA와 설치 목록은 루트 `DESIGN_SKILLS_INSTALL.json`. 연구 한계와 출처는 품질 스킬 `references/evidence.md`에 있다. 원본 license와 Windows launcher를 포함하며 엔진은 이번 턴에 실행하지 않았다. 화면 변경 없이 설정만 적용했다. 기존 소스 ZIP에는 이 추가 설치가 들어 있지 않으므로 인계 시 프로젝트의 최신 스킬 폴더/AGENTS.md/CLAUDE.md/공통 기준도 함께 전달한다.

작성일: 2026-11-23 / 다음 AI는 이 문서와 PROJECT_MEMORY.md를 먼저 읽는다.

## 1. 사용자 요청과 작업 범위

김대호(기획자)는 최신 버전 기준으로 디자인 작업을 먼저 진행하고, 기존 콘티·디자인이 있는 화면에 일러스트와 UI를 만들어 적용한 뒤 다른 AI에게 세션을 인계할 MD를 요청했다. 이번 작업은 프론트 표현만 변경했다. 서버 판정·캐릭터 능력·보상·매칭 정책은 변경하지 않았다. 새로 만든 일러스트는 현재 테스트 캐릭터의 시각 표현이며 최종 4색 능력 확정을 의미하지 않는다.

## 2. 가장 중요한 경로와 버전

- 원격: https://github.com/Paint-Rush/Paint-Rush
- 기준 커밋: `9fddf3ca8deda5958a96a06963f2719b67935345` (2026-11-23 15:03:33 KST, PR #46 timer-recovery).
- **이번 실제 수정 경로:** `C:/Users/snowm/Desktop/Paint-Rush/.analysis/latest/Frontend`.
- 루트 `C:/Users/snowm/Desktop/Paint-Rush/Frontend`는 옛 `8c7057b` 코드로 남아 있다. 루트에서 실행하면 이번 디자인이 나오지 않는다.
- 최신 코드 별도 clone에서 구현했다. main 병합·커밋·원격 push·실서비스 배포는 하지 않았다.
- 전체 결과 패키지: 루트 `Paint-Rush_디자인1차_소스.zip`. node_modules, Git 내부 데이터, 환경 비밀값은 제외한다.
- 이전 프로젝트 분석: 루트 `PROJECT_MEMORY.md`, 지속 안내: 루트 `AGENTS.md`.

## 3. 디자인 방향과 참고

원본 `Frontend/public/storyboard/`의 start/lobby/character-select/matching/match-found PNG와 결과 화면 콘티를 기준으로 했다. 원본 콘티는 보존했다.

방향: 크림색 종이·콘크리트, 진한 네이비 테두리, 코발트·코랄·라임·노랑 물감, 애니메이션풍 도시 페인터, 그래피티 로고, 카드 형태 UI. 배경에 고정된 계정 수치·버튼·상태를 그리지 않고 기존 HTML UI가 계속 실시간 정보를 표시하도록 했다.

## 4. 제작 에셋

모두 built-in image_gen으로 생성한 PNG이며 프로젝트의 `Frontend/public/art/`에 복사했다. 원본 생성 결과는 Codex generated_images에도 남아 있다. CLI/API fallback을 사용하지 않았다.

| 파일 | 용도 | 생성 원본 |
|---|---|---|
| title-v1.png | 시작·인증 화면. 중앙 PAINT RUSH 로고, 4색 페인터, 물감 도시 | exec-fbbba13d-2838-4091-8437-bcb25f2628b4.png |
| lobby-v1.png | 로비 중앙 그래피티·콘크리트·드럼통·상자·등 | exec-c0a42839-b609-4b00-9e38-f4e72c191d74.png |
| city-v1.png | 대기·매칭 완료 도시 배경 | exec-b7137524-9fc4-4017-a3e1-6898b062767c.png |
| painter-blue-v1.png | character_01 선택·매칭·결과 일러스트 | exec-496a1ace-77aa-4a61-9408-91d8e4c5e592.png |
| painter-red-v1.png | character_02 선택·매칭·결과 일러스트 | exec-63e554a7-12f2-4612-9d90-491c535132d5.png |
| cards-v1.png | 2×2 카드 아트 atlas: 좌상 Dash, 우상 Jump, 좌하 Slash, 우하 Bomb | exec-fd94a1f5-a943-4811-9335-976e08a4974d.png |

원본 생성 폴더: `C:/Users/snowm/.codex/generated_images/01a1de67-35d3-7343-a98d-4ccbccf702e7`.
프롬프트와 참고 이미지 역할: `Frontend/public/art/ART_PROVENANCE.md`. 카드 atlas는 CSS background-position으로 사용하며 원본 이미지를 잘라 재저장하지 않았다. 캐릭터 투명 출력은 생성 도구에 요청했고 원본 alpha를 보존했다.

## 5. 적용 내용

- 시작: 손그림 배경을 완성 일러스트로 교체. START는 실제 클릭 가능한 노랑 HTML 버튼.
- 인증: 새 title 배경, 대비 조정, 크림 패널. 인증 로직 유지.
- 로비: 완성 배경과 굵은 메뉴 버튼, 정보·설정 패널 통일. 미구현 SHOP/PROFILE/사운드 안내는 기능이 생긴 것처럼 바꾸지 않았다.
- 캐릭터 선택: 손그림 메모·스케치를 화면에서 숨기고 중앙 전신 일러스트, 좌측 정보, 우측 궁극기, 하단 캐릭터 카드·확정 버튼을 재구성. 원래 서버 목록·선택 로직 유지. 모바일 전용 배치 추가.
- 매칭: 같은 도시 배경으로 대기/준비 통일. 실제 참가자만 전신 일러스트·이름 패널 표시. 카운트는 기존 서버 시간.
- 결과: 순위별 아바타와 우승자 영역에 실제 캐릭터 일러스트 적용, 크림·코발트 결과 UI. 서버 순위·보상 위젯 유지.
- 인게임: 4종 카드 아트, 타이머·맵 프레임·체력·툴팁·궁극기 스타일. 기존 막대 사람을 서버 색상별 코드 기반 픽셀 페인터로 교체. 픽셀 패턴은 `GameCanvas.tsx`의 16×16 배열을 Pixi Graphics로 그리는 방식이며 애니메이션 sprite sheet는 아니다.
- 랭킹: 공통 배경 톤만 맞췄다. 별도 일러스트나 랭킹 동작 변경 없음.

## 6. 수정·추가 파일

모든 경로는 `.analysis/latest/Frontend/` 기준:

- `src/styles/art-direction.css`: 공통 디자인 override. `src/main.tsx`에서 기존 CSS 다음으로 import.
- `src/pages/StartPage.tsx`, `AuthPage.tsx`, `LobbyPage.tsx`: 새 일러스트 경로.
- `src/pages/CharacterSelectPage.tsx`: 캐릭터 카드 이미지.
- `src/pages/MatchmakingPage.tsx`: 도시 배경과 참가자 초상.
- `src/pages/ResultPage.tsx`: 순위·우승자 초상.
- `src/assets/characters/index.ts`: character_01→blue, character_02→red 이미지 매핑.
- `src/game/BattleScene.tsx`: data-card 속성으로 카드 atlas 매핑.
- `src/game/GameCanvas.tsx`: 픽셀 페인터 렌더링.
- `public/art/*`: 생성 에셋과 provenance.
- `tests/matchmaking-page.test.mjs`: 변경된 이미지 경로·추가된 초상 마크업을 기존 검증에 반영. 참가자 수·시간·오류 검증은 유지.
- `index.html`, `dist/`: 기존 빌드 스크립트로 재생성. index.html을 수동 편집하지 않는다.
- `design-preview.html`, `src/design-preview.tsx`: 서버 없이 실제 화면 컴포넌트를 확인하는 독립 검수 진입점. mock API·데이터는 이 파일 안에만 있고 production App에서 import하지 않는다.
- `scripts/review-design.mjs`: Playwright+로컬 Chrome 화면 캡처. 생성 캡처는 `design-screenshots/`.

## 7. 실행 방법

```powershell
cd 'C:\Users\snowm\Desktop\Paint-Rush\.analysis\latest\Frontend'
npm ci
npm run dev
```

실제 앱: Vite의 `/dev.html`. 실제 로그인·게임에는 기존 Backend와 PostgreSQL이 필요하다.
디자인 검수: `http://127.0.0.1:5173/design-preview.html?screen=start`.
screen 값: start / auth / lobby / character / waiting / ready / game / result. 하단 검수 링크로 전환 가능. 이 페이지의 계정·매칭 데이터는 예시다. 실제 제품 데이터로 오해하지 않는다.

```powershell
npm test
npm run build
```

자동 캡처를 다시 실행하려면 Playwright를 추가 설치해야 한다. 이번에는 검증 도구를 `--no-save --package-lock=false`로 설치했다. package.json/lock에는 추가하지 않았다.

```powershell
npm install --no-save --package-lock=false --ignore-scripts playwright
node scripts/review-design.mjs
```

캡처 스크립트는 localhost:5178의 별도 Vite 서버와 설치된 Chrome을 사용한 뒤 종료한다. 환경별 Chrome 경로는 조정할 수 있다.

## 8. 검증 결과

- 최종 변경 후 기존 프론트 테스트 **185 passed / 0 failed**.
- `npm run build` 성공. TypeScript와 esbuild 번들 생성 통과.
- 실제 headless Chrome: start/auth/lobby/character/waiting/ready/game/result 8화면을 1440×900으로 촬영.
- 이미지 누락 검사: 8화면 모두 빈 배열.
- 브라우저 pageerror: 없음 (`design-screenshots/errors.json` = `[]`).
- 추가 모바일 390×844: start/character/game 촬영. 캐릭터 정보·확정·HOME이 잘리던 문제를 재배치하여 수정.
- 데스크톱 로비/캐릭터 페이지가 화면 비율에 따라 잘리던 문제는 contain 방식으로 변경.
- 원본 콘티 파일 보존 테스트 유지.
- 이번 검증은 디자인 preview와 기존 자동 테스트다. 실제 DB·다중 클라이언트 경기·운영 배포 검증을 새로 한 것은 아니다.

## 9. 다음 AI가 이어서 할 일

1. 먼저 경로·기준 SHA와 로컬 변경을 확인한다. 루트 옛 Frontend에 덮어쓰지 않는다. 최신 작업 브랜치에 통합할 때 이 사본의 디자인 변경을 기준으로 옮긴다.
2. 사용자의 1차 시각 피드백을 받는다. 이번 캐릭터는 2종 시각 초안이며 4색 캐릭터 기획 확정과 다르다. 서버가 4색을 팀 색상으로 배정하므로 초상 옷 색과 팀 색은 일치하지 않을 수 있다.
3. 로비·매칭의 세로 모바일 전반은 추가 QA 여지가 있다. 이번 주요 목표는 데스크톱 게임과 원 콘티 기반 1차 적용이다.
4. 픽셀 캐릭터를 최종 32×32 animated sprite로 발전시키고 싶으면 실제 상태별 에셋 명세를 먼저 정한다. 현재는 코드 기반 정적 픽셀 표현.
5. 레드/블루 외 미정 캐릭터, 기존 서버에 없는 Criss Cross 등 카드, 컬러리서/NPC/상점 일러스트는 사양 확정 후 추가한다. 이번에는 신규 게임 카드를 만들지 않았다.
6. 새 디자인의 hover·키보드 선택·실시간 HP·기절·결과 갱신을 실제 서버 경기에서도 확인한다.
7. PNG 원본 6개는 약 15MB로 최적화 여지가 있다. 원본 보관 후 WebP/AVIF 배포 파이프라인은 별도 작업으로 검토.
8. 배포 전 사용자 승인된 인프라에 맞게 기존 Nginx/API/WS·Docker 미완성 부분을 확인한다. 이번 작업은 배포 완료가 아니다.

## 10. 인계 시 주의

- 원래 콘티·미구현 기능·기획안·코드 검증 결과를 구분한다.
- 화면의 영어 PAINTER 등은 검수 예시 데이터이며 production에서는 서버 이름이 그대로 표시된다.
- 최신 main으로 이미 완료된 공격/부활/궁극기/랭크/보상을 새로 구현하지 않는다.
- 사용자 요청은 이번 단계에서 디자인만 변경하는 것이다. 임의의 밸런스·보상·API 변경을 섞지 않는다.

# Paint Rush generated art / v1

2026-11-23. Tool: built-in image_gen, no API/CLI fallback. Reference storyboards remain in public/storyboard. Original images were copied unchanged into public/art. Full session and verification: root DESIGN_HANDOFF.md.

## v2 (2026-11-25) 사용자 제공 4색 캐릭터 일러스트

출처: 사용자(김대호)가 대화에서 직접 첨부한 PNG/WEBP 4장. 생성 도구·프롬프트는 이 세션이 만든 것이 아니라 확인 불가. 원본은 세션 임시 폴더에 보관.

- `character-red-v2.png` ← 사용자 제공 "레드" (검은 도포에 붉은 장검, 불꽃 이펙트)
- `character-green-v2.png` ← 사용자 제공 "그린" (방패와 망치를 든 캐릭터)
- `character-blue-v2.png` ← 사용자 제공 "블루" (紺色 의상, 리본)
- `character-yellow-v2.png` ← 사용자 제공 "옐로우" (노란 드레스, 큰 모자)

배경 제거: 사용자 요청으로 이 세션이 직접 처리. Python Pillow `ImageDraw.floodfill`로 네 모서리·상하좌우 중앙점에서 seed를 잡고 임계값(thresh=28)으로 배경색만 투명화 (경계 바깥쪽에서 연결된 영역만 제거하는 방식이라 캐릭터 내부의 비슷한 색은 보존됨). 체커보드 합성으로 투명 처리 결과를 육안 확인함. 원본(배경 포함) 웹P 파일은 보존하지 않았음 — 필요시 사용자가 재첨부.

기존 `painter-blue-v1.png`/`painter-red-v1.png`(1차 image_gen 생성본, '페인터' 컨셉)는 폐기하지 않고 디렉토리에 남겨둠. `src/assets/characters/index.ts`는 character_01/02를 v2로 교체했고 character_03(그린)/04(옐로우)를 새로 매핑함 — 단, 백엔드에 해당 캐릭터가 아직 없으면 화면에 나타나지 않음.

## v2 추가: 타이틀/로그인 배경 (`title-v2.png`, 2026-11-25)

이 세션이 Python Pillow로 직접 합성(AI 이미지 생성 아님). 크림~연청 그래디언트 배경 위에 4팀 색(red/green/blue/yellow) 블롭과 페인트 드립 장식, 흐린 스카이라인 실루엣을 그린 뒤, 위 4종 캐릭터 컷아웃을 양옆부터 배치하고 Arial Black으로 "PAINT RUSH" 워드마크(흰/코랄, 남색 외곽선)를 합성했다. `StartPage.tsx`/`AuthPage.tsx`가 `title-v1.png` 대신 참조하도록 변경. 로비 배경 합성본(`lobby-v2.png`)도 같은 방식으로 만들었으나 캐릭터 없이는 밋밋해서 폐기했고, `lobby-v1.png`를 그대로 유지한다(로비는 특정 캐릭터를 보여줄 필요가 없는 장면이라 판단).

## title-v1.png

Reference/edit target: storyboard/start.png, inspected before generation.

Prompt: Use case: sketch-to-render. Create a finished premium anime street-art game title illustration based on this Paint Rush storyboard. Keep wide 16:9 composition, huge readable exact words PAINT RUSH centered in stacked playful graffiti lettering, white and cobalt PAINT, coral RUSH with deep navy outlines. Four youthful original urban painters with paint rollers/spray gear in red blue green yellow outfits at corners battling over paint-covered city rooftops; blue teal lime ink frame, coral and blue painted floor. Polished cel shaded splash art, screenprinted paper textures, exuberant movement, bright cream negative space, no sketch notes. Preserve bottom center clear oval region at x40%-65%, y85%-96% for real HTML START button; do not bake a button into art. No other text. Production game background.

## lobby-v1.png

Reference/edit target: storyboard/lobby.png, inspected before generation.

Prompt: Use case sketch-to-render. Finish this 16:9 Paint Rush lobby storyboard as professional cel-shaded anime street-paint game background. Match exact layout: center 30%-72% huge beautifully rendered graffiti PAINT RUSH logo, paint cans bottom left, stacked crates bottom right of center, overhead hanging industrial lamp. Pale warm cream concrete wall, cobalt coral teal lime paint streaks, halftone texture, energetic urban art. Keep left 0%-28% relatively empty cream for live menu buttons and account UI. Keep right 74%-98% relatively empty pale cream for real settings panel. No drawn interface panels, no numbers, no annotations, no buttons. Only text is central PAINT RUSH. Retain room composition with more refined color and dimensional ink. This is the game lobby background layer.

## city-v1.png

Reference/edit target: storyboard/matching.png, inspected before generation.

Prompt: Use case sketch-to-render. Turn reference Paint Rush matching screen storyboard into finished production 16:9 anime city illustration. Preserve rooftop perspective composition, tall colorless buildings in background being restored by paint. Two original young urban painters with oversized paint rollers in red and green at center left and center right, expressive action poses. Frame with cobalt cyan ink curtain left and lime green ink curtain right, coral and green paint zones on ground. Crisp anime cel shading, fine navy outlines, screenprinted paper texture, cream sunlight, premium indie game splash illustration. Lower right region from x60%-93% y72%-94% quieter light cream for dynamic matchmaking status overlay. No words, no UI, no annotations. Vibrant unified red cobalt teal lime yellow palette.

## painter-blue-v1.png

New original character, transparent_background requested true.

Prompt: Use case stylized-concept. Single original full-body character cutout for Paint Rush game character selection. Youthful androgynous blue-haired urban painter with short dark navy bob, small blue painter cap, blue and gold cropped utility jacket over white shirt, navy shorts with paint tools belt, sneakers, carrying oversized elegant paintbrush roller. Confident cheerful stance, clear face, entire body and shoes visible. Polished Japanese anime game splash illustration, crisp navy linework, bold cobalt blue and turquoise with small gold accents, cel shading, subtle ink swash behind feet only. Not pixel art. Isolated on genuine transparent background, no words, no UI, no border, tall portrait composition with generous margin. Friendly all ages street-art fantasy, original design.

## painter-red-v1.png

New original character, transparent_background requested true.

Prompt: Use case stylized-concept. Single original full-body character cutout for Paint Rush game character selection, companion to blue urban painter. Youthful androgynous warm coral-red-haired urban painter, red bomber utility jacket over cream shirt, black tapered cargo trousers, chunky cream sneakers, paint utility belt, wielding wide paint roller. Dynamic confident relaxed stance, entire body and shoes visible, three-quarter front view. Polished Japanese anime game splash illustration, crisp dark navy linework, bold coral red and warm yellow accents, cel shading, small red paint swash behind feet only. Not pixel art. Isolated on genuine transparent background, no text, no UI, no border, tall portrait framing with margin. Friendly all ages original street-art fantasy design.

## cards-v1.png

New single atlas texture. No post-generation cropping; CSS maps equal quadrants.

Prompt: One square production texture atlas for Paint Rush card illustrations, exact equal 2x2 grid with no gaps. Each quadrant independent polished anime street art icon on warm cream: top left cobalt sneaker sprinting with speed streaks; top right lime sneaker jumping over tile; bottom left coral paintbrush sweeping diagonal paint slash; bottom right yellow paint bomb spraying cobalt ink. Center each icon within its quadrant, generous inner margin, crisp navy outlines, cel shading, screenprint texture. No letters no numbers no borders no interface. This is one CSS texture atlas.

## 2026-11-28: 사용자 승인 메인 화면 에셋 적용

- `main-screen-v4.png`: 사용자 제공 `C:/Users/snowm/Desktop/자구그림/메인화면 일러스트.png` 원본 그대로 복사. Codex image_gen으로 제작·피드백 반영한 4차 시안. 황혼·무채색 도시·4색 영역·가장자리 렌즈 물감 포함.
- `paint-rush-logo-v2.png`: 사용자 제공 `C:/Users/snowm/Desktop/자구그림/로고.png` 원본 그대로 복사. 사용자가 선택한 로고 2차 시안이며, 뒤에 만든 실험적 3차 시안으로 대체하지 않음. RGBA 1586×992, 원본 alpha 유지.
- `StartPage.tsx`에서 배경과 로고를 별도 이미지로 합성. 텍스트 로고·독립 캐릭터 컷아웃·CSS 물감 장식 제거, 중앙 로고·하단 노란 START 버튼으로 콘티 반영. 원본 에셋은 보존.
- 출처 콘티: 사용자가 2026-11-28 첨부한 `codex-clipboard-4c2895e6-cacf-425d-ac72-9c6ed3e89bd8.png`. 생성 이력·프롬프트는 루트 `design-drafts/*json` 참조.

## 2026-11-28: 레이어 기반 메인 화면 모션

- `start-layers/background.png`: 승인 원화에서 4캐릭터·소품·공격 물감을 제거하고 가려진 도시/바닥을 image_gen으로 복원한 배경. 픽셀 단위 원화와 동일하지 않음.
- `start-layers/{red,blue,green,yellow}.png`: image_gen으로 원래 포즈와 화면 위치를 기준으로 분리한 RGBA 캐릭터 컷아웃. 옐로 추출본의 크기는 CSS .78배로 보정. 그린 첫 추출본은 흰 안개가 남아 폐기하고 재생성한 최종 컷아웃만 사용.
- 7개 배경 렌더 레이어: 하늘(.12), 도시(.22), 바닥(.36), 렌즈 노랑(.62)/초록(.73)/빨강(.90)/파랑(1.00). 하늘/도시/바닥은 같은 복원 배경을 CSS 마스크로 깊이 분리하며, 4개 렌즈 코너는 승인 원화의 가장자리만 마스킹해 재사용. 7장의 별도 재생성 배경 PNG라는 의미는 아님.
- 추가로 4캐릭터가 각자 독립된 투명 레이어에서 움직임. 상하 이동·작은 회전의 2.5D 라이브 일러스트이며, 관절 리깅이나 새 공격 동작 프레임은 아님.
- 정확한 프롬프트·가중치·주기·한계: `start-layers/layers.json`. 원본 `main-screen-v4.png`는 보존하며 로딩/에셋 실패/동작 줄이기 설정 시 원본 표시.
- elapsed-time 기반 황혼 색조 48초/빛 32초 변화, 포인터 이동 관성, 움직임 끄기, reduced-motion, 탭 비활성 시 일시정지. 게임 규칙 변경 없음.

### 후속 조정: 배경 5레이어·모션 강화·액체 테두리
- 배경 레이어를 하늘/도시/바닥/상단 렌즈/하단 렌즈 5개로 변경. 현재 수치는 `start-layers/layers.json`과 StartPage.tsx가 기준이며 위 7레이어 기록은 이전 버전.
- 기존 컷아웃 확대 및 흐린 확장 배경으로 빈 가장자리 대응. 상하 SVG path morph, 좌우 유동, 드립 애니메이션 추가. SVG는 직접 작성한 코드 기반 장식이며 새 image_gen 에셋은 생성하지 않음.

### 콘티 기반 유체형 테두리 (후속 수정)
`LiquidPaintFrame.tsx`가 기존 CSS path 왕복 테두리를 대체한다. 청록색 유기적 곡면, 반투명 번짐, 합쳐진 외곽의 연두 림, 합체/분리되는 방울과 드립을 직접 작성한 SVG로 표현. 원본 PNG에는 편집 없음. 30fps 상한의 시각적 점성 모션이며 실제 물리 유체 솔버는 아니다. 현재 조정은 layers.json의 liquidFrame 참조.

## 2026-11-28: 골목형 메인 메뉴 · 실제 5개 이미지 레이어

사용자 콘티(`public/storyboard/lobby-alley-2026-11-28.png`)와 기존 확정 로고를 기준으로 image_gen에서 직접 제작했다. 캐릭터/사람이 없는 게임 전 골목이며 벽 중앙의 Paint Rush는 벽에 칠한 그래피티다. 부가 낙서/스티커 문구는 배경 장식이고 실제 메뉴/계정/재화/랭킹은 HTML 실시간 UI다.

- `lobby-alley/wall.png`: 불투명 벽, 중앙 그래피티, 낙서·스티커. 1차 후 스티커/덧칠 밀도를 보강한 최종본.
- `lobby-alley/objects-left.png`: 투명 드럼통·스프레이캔.
- `lobby-alley/objects-right.png`: 투명 상자·페인트 보드·케이블.
- `lobby-alley/floor-base.png`: 투명 캔버스 하단의 콘크리트 바닥.
- `lobby-alley/floor-detail.png`: 투명 바닥 물감 자국·웅덩이·종이 조각.

총 5개 별도 PNG이며, 이전 시작 화면의 CSS 마스크 분리와 다르다. 정확한 생성 프롬프트와 레이어 설명은 `lobby-alley/layers.json`. built-in image_gen 사용, CLI fallback이나 외부 스톡 합성 없음. 시작 화면 캐릭터 원화는 이번 골목 메뉴에 사용하지 않음. 과거 lobby-v1 등은 보존하고 연결만 교체.

동시에 시작 화면/로비는 width-first cover(화면 폭을 채우고 높이 부족시 추가 확대)로 변경했다. 비율 보존과 빈 여백 제거를 우선하므로 극단적 화면비에서는 배경 가장자리가 크롭된다. 로고/버튼/HUD는 독립 반응형 배치. 7개 화면크기 및 UI 조작 검수와 실제 빌드/테스트 결과는 PROJECT_MEMORY.md 참조.

# 출처 · 크레딧

이번 게임필·UX 작업(2026-11-25, Claude Code 세션)에서 사용하거나 참고한 자료를 정리한다. 이전 세션(2026-11-23 디자인 1차 작업)의 출처는 `Frontend/public/art/ART_PROVENANCE.md`에 따로 있다.

## 코드 · 알고리즘

| 항목 | 용도 | 비고 |
|---|---|---|
| Web Audio API (MDN 문서 기반 지식) | `src/game/sfx.ts`의 모든 효과음 합성 | 외부 라이브러리·음원 파일 없음. OscillatorNode(사각파/톱니파/삼각파/사인파) + AudioBuffer 화이트노이즈 + BiquadFilterNode(로우패스)만 사용 |
| PixiJS 8 (`pixi.js`, 프로젝트 기존 의존성) | 피격 플래시(가산 합성 Sprite), 데미지 숫자(`Text`), 캐릭터 64×64 텍스처 캐싱 | 새 라이브러리 추가 없음, 기존 의존성 범위 내에서만 구현 |
| 프로젝트 기존 `camera.ts`의 shake/impact/warp 트리거 | 카메라 셰이크 | 이전 세션에 이미 작성돼 있었으나 호출부가 없던 코드를 실제 게임 이벤트에 연결함(신규 작성 아님) |

## 디자인 참고 자료 (사용자 제공, 이번 세션 신규 반영분)

| 자료 | 용도 |
|---|---|
| 사용자가 채팅으로 첨부한 Attack Card 콘티(SWASTIKA/CRISS CROSS/THE LINE 스케치) | 레이아웃·정보 구조 참고만. SWASTIKA는 명칭·형태를 그대로 구현하지 않음(CHANGES.md 참고) |
| 사용자가 채팅으로 첨부한 타이틀/로비/캐릭터선택/결과 콘티 스케치 | `Frontend/public/storyboard/`에 이미 있던 동일 콘티와 같은 자료 — 신규 자료 아님, 재확인용 |
| `로그인 및 로비 관련 UI.zip`(사용자 Downloads 폴더, Figma 내보내기로 추정) | 압축 해제해 확인함. 기존 storyboard PNG와 동일한 콘티였고, 그 외 Figma 아이콘(`settings-1`, `calendar-event`)은 이번 작업에 쓰지 않음 |

## 사용하지 않은 것

- 외부 효과음/음원 파일, 유료·무료 SFX 라이브러리(sfxr, freesound 등) — 요청대로 전부 직접 합성했다.
- 새로운 npm 패키지 — `package.json`에 추가된 의존성 없음.

# Paint Rush 원클릭 실행

프로젝트 루트의 **Paint-Rush-Start.exe**를 더블클릭한다. EXE 안에 준비 스크립트가 포함되어 있으므로 따로 명령어를 입력할 필요가 없다. 프로젝트 소스 폴더는 필요하며, EXE만 다른 PC로 복사하는 게임 배포본은 아니다.

## 자동으로 하는 일

1. 개발 폴더에 완전한 `.analysis/latest`가 있으면 해당 작업본을 실행한다. 제출 ZIP을 푼 폴더에서는 EXE와 같은 위치의 `Backend`와 `Frontend`를 실행한다.
2. 사용 가능한 Python 3.11~3.15와 Node.js 22.12 이상을 확인한다. 없으면 공식 배포처에서 Python 3.13 또는 Node.js 24 LTS를 준비한다.
3. 서버 패키지를 확인하고 필요한 경우 격리된 Backend/.venv에 설치한다. requirements.txt가 바뀌면 패키지를 갱신한다. 프론트 패키지가 빠졌거나 package-lock.json이 바뀌면 npm ci로 맞춘다.
4. 기존 Backend/.env가 있으면 그 DB를 사용한다. 없으면 기존 개발 DB(55432/paint_rush_dev)를 먼저 확인한다. 처음 쓰는 PC에는 로컬 전용 PostgreSQL을 준비하고 별도의 개발 DB를 만든다. 기존 개발 DB가 꺼져 있으면 이전 데이터 폴더로 다시 시작한다.
5. 같은 소스 폴더에서 실행했던 서버 중 솔로 플레이와 개발 시나리오를 지원하는 서버를 재사용한다. 새 서버가 필요하면 사용 가능한 포트를 고른다.
6. 준비 완료 후 실제 HTTP 사이트를 기본 브라우저로 연다. 파일 미리보기 주소는 사용하지 않는다.

서버는 백그라운드에서 실행되며 브라우저를 닫아도 유지된다. 자동 실행 창을 다시 열어도 정상 실행 중인 서버를 중복 생성하지 않는다. 인터넷 연결은 새 프로그램·패키지를 받아야 할 때 필요하다. Windows 시스템 실행 구성 요소가 없는 경우 정상적인 관리자 권한 확인이나 재시작이 필요할 수 있다.

## 업데이트와 데이터

- Git pull, 소스 덮어쓰기, DB 삭제, 기존 PostgreSQL 메이저 업그레이드를 하지 않는다.
- 자동 갱신은 필요한 실행 도구 및 프로젝트의 의존성 명세에 한정한다. 실행할 때마다 무조건 최신 라이브러리로 바꾸지 않는다.
- 도구·설정·로그는 `%LOCALAPPDATA%/PaintRush/`에 저장된다. 설정 파일에 개발 DB 접속 정보와 JWT 키가 있으므로 공유하지 않는다.
- 기존 Backend/.env 접속이 실패하면 다른 DB로 몰래 전환하지 않고 오류를 표시한다.
- 기존 개발 DB는 사용 중인 저장 위치를 유지한다. 이전 Claude 세션의 임시 폴더에 있는 DB는 그 폴더를 지우지 말아야 한다.
- 이 프로그램은 로컬 개발용이며 외부 서비스 배포·공인 인증서·공개 서버 설정은 포함하지 않는다.

## 문제가 있을 때

진행 창에 표시되는 `%LOCALAPPDATA%/PaintRush/projects/<프로젝트 해시>/` 폴더의 launcher.log, backend.err.log, frontend.err.log를 확인한다. 비밀번호가 든 config.json은 전달하지 않는다. 첫 설치 중에는 다운로드에 시간이 걸릴 수 있다.

기본 실행: `Paint-Rush-Start.exe`

브라우저 없이 실행 시험: `Paint-Rush-Start.exe --no-browser`

설치하지 않고 경로·프로그램 확인: `Paint-Rush-Start.exe --check`

## 다시 빌드

Windows PowerShell에서 프로젝트 루트를 기준으로 `powershell -ExecutionPolicy Bypass -File launcher/build.ps1`을 실행한다. Windows에 포함된 .NET Framework C# 컴파일러로 EXE를 만든다. bootstrap.ps1을 수정하면 반드시 재빌드해야 한다.

## 공식 설치 자료

- [Python Windows 설치 옵션](https://docs.python.org/3.13/using/windows.html#installing-without-ui)
- [Python Windows 배포 파일](https://www.python.org/downloads/windows/)
- [Node.js 공식 배포 목록·체크섬](https://nodejs.org/dist/index.json)
- [PostgreSQL Windows 공식 안내](https://www.postgresql.org/download/windows/)
- [EDB PostgreSQL 바이너리](https://www.enterprisedb.com/download-postgresql-binaries)

Node.js 압축 파일은 공식 SHA-256과 비교한다. Python 및 Microsoft 설치 파일은 게시자 서명을 확인한다. PostgreSQL은 공식 안내에서 연결된 EDB 배포처를 사용한다. 새 PC의 프로그램 완전 미설치·UAC·네트워크 차단 환경까지 현재 PC에서 동일하게 재현한 것은 아니므로, 시험 결과와 미검증 범위는 PROJECT_MEMORY.md를 함께 확인한다.

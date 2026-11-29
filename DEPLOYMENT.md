# Paint Rush 배포

현재 게임과 배포 설정이 함께 있는 이 체크아웃에서 실행한다. 로컬 저장소에서 별도 디자인 체크아웃을 사용 중이라면 `.analysis/latest`가 이 디렉터리다.

1. `.env.deploy.example`을 `.env.deploy`로 복사한다. PostgreSQL 비밀번호는 임의의 16진수 문자열로, JWT 서명 키는 별도의 32바이트 이상 임의 값으로 설정한다.
2. `docker compose --env-file .env.deploy up -d --build --wait`를 실행한다.
3. `http://127.0.0.1:8080/healthz`로 DB 연결을 확인하고 같은 주소의 루트에서 게임을 연다.

Nginx가 웹 화면과 HTTP API, WebSocket을 같은 주소로 제공한다. 기본 포트는 호스트 루프백에만 열린다. 외부에 공개할 때는 호스트의 HTTPS 리버스 프록시에서 이 포트로 전달하고 WebSocket 업그레이드를 허용한다. 개발 도구는 배포 구성에서 꺼져 있다.

PostgreSQL 데이터와 매치 로그는 이름 있는 Docker 볼륨에 남는다. 기존 DB를 연결할 때는 백업을 확보하고 Backend의 기존 마이그레이션 문서를 확인한다. 진행 중인 방과 대기열이 서버 메모리에 있으므로 게임 서버는 워커 한 개로 실행한다. 재시작을 예약할 때는 진행 중인 게임을 먼저 마무리한다.

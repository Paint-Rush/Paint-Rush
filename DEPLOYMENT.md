# Paint Rush 배포

현재 게임과 배포 설정이 함께 있는 이 체크아웃에서 실행한다. 로컬 저장소에서 별도 디자인 체크아웃을 사용 중이라면 `.analysis/latest`가 이 디렉터리다.

1. `.env.deploy.example`을 `.env.deploy`로 복사한다. PostgreSQL 비밀번호는 임의의 16진수 문자열로, JWT 서명 키는 별도의 32바이트 이상 임의 값으로 설정한다.
2. `docker compose --env-file .env.deploy up -d --build --wait`를 실행한다.
3. `http://127.0.0.1:8080/healthz`로 DB 연결을 확인하고 같은 주소의 루트에서 게임을 연다.

Nginx가 웹 화면과 HTTP API, WebSocket을 같은 주소로 제공한다. 기본 포트는 호스트 루프백에만 열린다. 외부에 공개할 때는 호스트의 HTTPS 리버스 프록시에서 이 포트로 전달하고 WebSocket 업그레이드를 허용한다. 개발 도구는 배포 구성에서 꺼져 있다.

PostgreSQL 데이터와 매치 로그는 이름 있는 Docker 볼륨에 남는다. 기존 DB를 연결할 때는 백업을 확보하고 Backend의 기존 마이그레이션 문서를 확인한다. 진행 중인 방과 대기열이 서버 메모리에 있으므로 게임 서버는 워커 한 개로 실행한다. 재시작을 예약할 때는 진행 중인 게임을 먼저 마무리한다.

## 공용 Nginx가 Docker 안에 있는 서버

1. 대상 도메인 `paintrush.whitestudio.dev`의 A 레코드를 서버 IPv4로 연결한다. IPv6가 정상 제공되는 경우에만 AAAA도 설정한다. 기존 Nginx 컨테이너가 연결된 공용 네트워크 이름은 `docker inspect <nginx-container> --format '{{json .NetworkSettings.Networks}}'`로 확인한다.
2. `.env.deploy`에 `PAINT_RUSH_PROXY_NETWORK`를 해당 네트워크 이름으로 설정한다. 아래 명령으로 실행하면 프론트엔드만 공용 네트워크에 `paint-rush-web` 이름으로 연결된다. PostgreSQL과 API는 Paint Rush 내부 네트워크에 남고 호스트 포트는 열리지 않는다.

   ```sh
   git clone -b codex/paint-rush-runtime https://github.com/Paint-Rush/Paint-Rush.git paint-rush
   cd paint-rush
   cp .env.deploy.example .env.deploy
   # .env.deploy에 POSTGRES_PASSWORD, JWT_SECRET_KEY, PAINT_RUSH_PROXY_NETWORK 설정
   docker compose --env-file .env.deploy -p paint-rush -f compose.yaml -f compose.proxy.yaml up -d --build --wait
   ```

3. 기존 HTTP 설정과 별도로 `deploy/nginx/paintrush-http.conf`만 먼저 Nginx에 반영한다. Nginx가 호스트의 `/etc/letsencrypt` 아래 챌린지 파일과 인증서를 볼 수 있어야 한다. 호스트에서 아래 디렉터리를 만들고, `nginx -t` 성공 후 컨테이너 안의 Nginx를 재로드한 다음 인증서를 발급한다.

   ```sh
   sudo mkdir -p /etc/letsencrypt/paint-rush-acme
   docker exec <nginx-container> nginx -t
   docker exec <nginx-container> nginx -s reload
   sudo certbot certonly --webroot -w /etc/letsencrypt/paint-rush-acme -d paintrush.whitestudio.dev
   ```

4. 발급 후 `deploy/nginx/paintrush-https.conf`를 추가한다. 다시 `nginx -t` 성공 후 재로드하고 `curl -fsS https://paintrush.whitestudio.dev/healthz`와 브라우저의 솔로 입장을 확인한다. 웹, API, `/ws/game`은 모두 Paint Rush 프론트 컨테이너로 간다. 인증서가 갱신되면 기존 배포 후크에서 Nginx를 재로드한다.
5. 업데이트할 때는 같은 체크아웃에서 `git pull --ff-only` 후 2단계의 Compose 명령을 다시 실행한다. PostgreSQL 볼륨을 유지하고 이미 사용 중인 DB 비밀번호와 JWT 키는 보존한다.

# 카드 상점과 소유 카드

현재 4종의 카드 추가 사본을 골드로 구매한다. 가격은 서버 app/shop.py의 PRICES에서만 결정한다: DASH25, JUMP35, SLASH40, BOMB60 GOLD. 전투 효과나 카드 코스트를 바꾸는 상품이 아니다.

모든 사용자에게 종류별 기본2장, 종류별 최대6장을 제공한다. 구매한 사본은 소모되지 않으며 덱에 같은 카드를 더 넣을 수 있게 한다. 기존 저장 덱은 최초 소유 카드 생성 시 필요한 수량을 인정해 그대로 보존한다. 반복 조회로 기본 지급을 중복하지 않는다.

- GET /shop: 상품/서버가격/보유상한.
- GET /users/me/inventory: 인증된 계정 소유 카드. 최초 기본지급만 저장한다.
- POST /users/me/purchases: card_id와 UUID request_id. 가격/수량/사용자 ID는 클라이언트에서 받지 않는다. 같은 요청 ID의 재시도는 한 번만 차감한다.
- PUT /users/me/deck: 기존 6장·카드 유효성 검증에 소유 사본 수량 검증을 추가했다. 제한 위반은409.

UserCard와 CardPurchase 두 테이블은 기존 lifespan의 metadata.create_all로 추가된다. 기존 테이블/데이터 삭제·재생성은 필요하지 않다. User 행 잠금으로 구매와 덱 편집, 최초 지급을 직렬화하고 기존 지갑 차감과 구매 기록을 같은 트랜잭션으로 확정한다. 지갑 부족/상한/SQL실패는 전체 rollback한다. 관리자 골드 지급 API를 추가하지 않았다. 신규 계정은 기존 경기 보상으로 골드를 얻는다.

테스트는 별도 paint_rush_test에서만 실행한다. test_shop.py는 구매 저장·인증·가격변조·요청재시도·동시성·잔액 부족·상한·SQL실패 rollback·기존 덱 보존을 검증한다. test_user_deck.py의 기존 전송/저장 검증은 전체 카드를 가진 테스트 계정을 사용하고, starter 제한은 test_shop.py에서 별도 검증한다.

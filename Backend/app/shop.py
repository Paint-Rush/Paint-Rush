from collections import Counter
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, StrictStr
from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.exc import SQLAlchemyError

from app.auth import DB, current_user_id
from app.cards import CARDS, DECK_SIZE
from app.models import User, UserDeck, UserCard, CardPurchase
from app.wallets import spend_gold, InsufficientGold

router = APIRouter(tags=['shop'])
UserId = Annotated[int, Depends(current_user_id)]
PRICES = {'move_dash': 25, 'move_jump': 35, 'attack_slash': 40, 'attack_bomb': 60}
PRICES.update({cid: 20+card.cost*10 for cid,card in CARDS.items() if cid not in PRICES})

class PurchaseBody(BaseModel):
    model_config = ConfigDict(extra='forbid')
    card_id: StrictStr
    request_id: UUID

def catalog():
    return {'items': [{'card_id': cid, 'price': price, 'max_owned': DECK_SIZE} for cid, price in PRICES.items()]}

def ensure_inventory(db, user_id):
    # Serialize first-time grants, purchases and deck updates for this user.
    user = db.scalar(select(User).where(User.id == user_id).with_for_update())
    if user is None:
        raise HTTPException(404, '계정을 찾을 수 없습니다.')
    legacy = Counter(db.scalar(select(UserDeck.cards).where(UserDeck.user_id == user_id)) or [])
    for cid in CARDS:
        quantity = max(2, min(DECK_SIZE, legacy[cid]))
        db.execute(insert(UserCard).values(user_id=user_id, card_id=cid, quantity=quantity).on_conflict_do_nothing(index_elements=['user_id', 'card_id']))
    return {row.card_id: row.quantity for row in db.scalars(select(UserCard).where(UserCard.user_id == user_id))}

@router.get('/shop')
def get_shop():
    return catalog()

@router.get('/users/me/inventory')
def get_inventory(user_id: UserId, db: DB):
    try:
        cards = ensure_inventory(db, user_id)
        db.commit()
        return {'cards': cards}
    except SQLAlchemyError:
        db.rollback()
        raise HTTPException(500, '보유 카드를 불러오지 못했습니다.')

def receipt(row):
    return {'request_id': str(row.request_id), 'card_id': row.card_id, 'price': row.price, 'gold_after': row.gold_after, 'quantity': row.quantity_after}

@router.post('/users/me/purchases')
def purchase(body: PurchaseBody, user_id: UserId, db: DB):
    if body.card_id not in PRICES:
        raise HTTPException(422, '판매하지 않는 카드입니다.')
    try:
        inventory = ensure_inventory(db, user_id)
        previous = db.get(CardPurchase, (user_id, body.request_id))
        if previous:
            if previous.card_id != body.card_id:
                raise HTTPException(409, '이미 다른 구매에 사용된 요청입니다.')
            result = receipt(previous)
            db.commit()
            return result
        if inventory[body.card_id] >= DECK_SIZE:
            raise HTTPException(409, '이 카드는 최대 6장까지 보유할 수 있습니다.')
        wallet = spend_gold(db, user_id, PRICES[body.card_id])
        card = db.get(UserCard, (user_id, body.card_id))
        card.quantity += 1
        row = CardPurchase(user_id=user_id, request_id=body.request_id, card_id=body.card_id, price=PRICES[body.card_id], gold_after=wallet['gold_after'], quantity_after=card.quantity)
        db.add(row)
        db.flush()
        result = receipt(row)
        db.commit()
        return result
    except InsufficientGold:
        db.rollback()
        raise HTTPException(409, '골드가 부족합니다.')
    except HTTPException:
        db.rollback()
        raise
    except SQLAlchemyError:
        db.rollback()
        raise HTTPException(500, '구매 결과를 확인하지 못했습니다. 같은 요청으로 다시 시도해 주세요.')

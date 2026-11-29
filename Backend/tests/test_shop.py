import threading
from concurrent.futures import ThreadPoolExecutor
from uuid import uuid4

import pytest
from sqlalchemy import select
from fastapi import HTTPException
from fastapi.testclient import TestClient
from app.main import app
from app.database import Base, SessionLocal, engine
from app.models import User, UserWallet, UserCard, UserDeck, CardPurchase
from app.shop import PurchaseBody, purchase
from tests.test_user_deck import headers

@pytest.fixture(autouse=True)
def reset_db():
    Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)

@pytest.fixture
def client():
    with TestClient(app) as c:
        yield c

def user(gold=300):
    with SessionLocal() as db:
        row=User(username='shopuser',password_hash='unused');db.add(row);db.flush();uid=row.id
        db.add(UserWallet(user_id=uid,gold=gold));db.commit();return uid

def buy(client,uid,cid='move_dash',key=None,**extra):
    return client.post('/users/me/purchases',headers=headers(uid),json={'card_id':cid,'request_id':key or str(uuid4()),**extra})

def test_inventory_grant_and_purchase_persist(client):
    uid=user()
    assert client.get('/users/me/inventory',headers=headers(uid)).json()['cards']['move_dash']==2
    result=buy(client,uid).json();assert result['quantity']==3 and result['gold_after']==275
    assert client.get('/users/me/inventory',headers=headers(uid)).json()['cards']['move_dash']==3
    assert client.get('/users/me/wallet',headers=headers(uid)).json()['gold']==275

def test_same_request_retry_charges_once(client):
    uid=user();key=str(uuid4())
    a=buy(client,uid,key=key);b=buy(client,uid,key=key)
    assert a.status_code==b.status_code==200 and a.json()==b.json()
    assert client.get('/users/me/wallet',headers=headers(uid)).json()['gold']==275
    assert buy(client,uid,'move_jump',key).status_code==409

@pytest.mark.parametrize('gold',[0,24])
def test_insufficient_gold_does_not_grant_or_charge(client,gold):
    uid=user(gold)
    assert buy(client,uid).status_code==409
    assert client.get('/users/me/wallet',headers=headers(uid)).json()['gold']==gold
    assert client.get('/users/me/inventory',headers=headers(uid)).json()['cards']['move_dash']==2

def test_six_card_cap_and_invalid_product(client):
    uid=user(1000)
    for _ in range(4): assert buy(client,uid).status_code==200
    assert buy(client,uid).status_code==409
    assert buy(client,uid,'anything').status_code==422
    assert client.get('/users/me/wallet',headers=headers(uid)).json()['gold']==900

def test_price_and_account_cannot_be_forged(client):
    uid=user()
    assert buy(client,uid,price=0).status_code==422
    assert client.post('/users/me/purchases',json={'card_id':'move_dash','request_id':str(uuid4())}).status_code in [401,403]

def test_deck_requires_owned_copies_and_purchase_unlocks_third_copy(client):
    uid=user()
    deck=['move_dash']*3+['move_jump','attack_slash','attack_bomb']
    assert client.put('/users/me/deck',headers=headers(uid),json={'cards':deck}).status_code==409
    assert buy(client,uid).status_code==200
    assert client.put('/users/me/deck',headers=headers(uid),json={'cards':deck}).status_code==200

def test_existing_saved_deck_is_preserved_without_repeated_grants(client):
    uid=user()
    with SessionLocal() as db:
        db.add(UserDeck(user_id=uid,cards=['attack_bomb']*6));db.commit()
    for _ in range(2): assert client.get('/users/me/inventory',headers=headers(uid)).json()['cards']['attack_bomb']==6
    assert client.get('/users/me/inventory',headers=headers(uid)).json()['cards']['move_dash']==2

def test_concurrent_retry_and_concurrent_overspend(client):
    uid=user(25);key=uuid4();barrier=threading.Barrier(2)
    def run(request_id):
        with SessionLocal() as db:
            barrier.wait()
            try:return purchase(PurchaseBody(card_id='move_dash',request_id=request_id),uid,db)
            except HTTPException as e:return e.status_code
    with ThreadPoolExecutor(2) as pool: results=list(pool.map(run,[key,key]))
    assert results[0]==results[1] and results[0]['gold_after']==0
    with SessionLocal() as db:
        assert db.get(UserWallet,uid).gold==0
        assert db.get(UserCard,(uid,'move_dash')).quantity==3
        assert len(list(db.scalars(select(CardPurchase))))==1

def test_failed_transaction_rolls_back_gold_and_inventory(client,monkeypatch):
    from app import shop
    from sqlalchemy.exc import OperationalError
    uid=user();original=shop.spend_gold
    def fail_after_debit(*args):
        original(*args)
        raise OperationalError('test failure',{},None)
    monkeypatch.setattr(shop,'spend_gold',fail_after_debit)
    assert buy(client,uid).status_code==500
    monkeypatch.undo()
    assert client.get('/users/me/wallet',headers=headers(uid)).json()['gold']==300
    assert client.get('/users/me/inventory',headers=headers(uid)).json()['cards']['move_dash']==2
    with SessionLocal() as db: assert not list(db.scalars(select(CardPurchase)))

def test_distinct_concurrent_purchases_cannot_overspend(client):
    uid=user(25);barrier=threading.Barrier(2)
    def run(_):
        with SessionLocal() as db:
            barrier.wait()
            try:return purchase(PurchaseBody(card_id='move_dash',request_id=uuid4()),uid,db)['gold_after']
            except HTTPException as e:return e.status_code
    with ThreadPoolExecutor(2) as pool: results=list(pool.map(run,range(2)))
    assert sorted(results)==[0,409]
    with SessionLocal() as db:
        assert db.get(UserWallet,uid).gold==0
        assert db.get(UserCard,(uid,'move_dash')).quantity==3

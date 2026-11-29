import asyncio
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select, func
from app.main import app
from app.database import Base, SessionLocal, engine
from app.auth import get_token_user_id
from app import devtools, websocket as ws, matchmaking, game_engine
from app.game_room import get_player_room, create_room, rooms, RoomStatus
from app.models import User, Match, MatchReward, RankHistory
from tests.test_websocket import clear_state, make_token

@pytest.fixture(autouse=True)
def setup(monkeypatch):
    monkeypatch.setenv('PAINT_RUSH_DEV_TOOLS','1')
    Base.metadata.drop_all(engine);Base.metadata.create_all(engine);clear_state()
    yield
    clear_state()

@pytest.fixture
def client():
    with TestClient(app) as c: yield c

def account(username="snuwman"):
    with SessionLocal() as db:
        user = db.scalar(select(User).where(User.username == username))
        if user is None:
            user = User(username=username, password_hash="test-does-not-login")
            db.add(user)
            db.flush()
        uid = user.id
        db.commit()
    token = make_token(uid)
    return token, {"Authorization": "Bearer " + token}


def test_disabled_by_default(client, monkeypatch):
    _, headers = account()
    monkeypatch.delenv("PAINT_RUSH_DEV_TOOLS")
    assert client.get("/api/dev/features", headers=headers).json() == {
        "enabled": False, "scenario_presets": False, "account_required": True,
    }
    assert client.post("/api/dev/guest").status_code == 404
    assert client.post("/api/dev/practice", json={}, headers=headers).status_code == 404


@pytest.mark.parametrize("username", ["snuwman", "admin"])
def test_reserved_account_can_open_dev_tools(client, username):
    _, headers = account(username)
    assert client.get("/api/dev/features", headers=headers).json()["enabled"] is True


@pytest.mark.parametrize("username", ["SnuwMan", "ADMIN"])
def test_public_registration_cannot_claim_reserved_names(client, username):
    response = client.post("/api/v1/auth/register", json={"username": username, "password": "test-password"})
    assert response.status_code == 409


def test_regular_and_logged_out_users_cannot_access_development_practice(client):
    _, headers = account("regular_player")
    assert client.get("/api/dev/features").json()["enabled"] is False
    assert client.get("/api/dev/features", headers=headers).json()["enabled"] is False
    assert client.post("/api/dev/practice", headers=headers, json={}).status_code == 403
    assert client.post("/api/dev/practice/leave", headers=headers).status_code == 403
    assert client.post("/api/dev/practice", json={}).status_code == 403
    assert client.post("/api/dev/guest").status_code == 404


@pytest.mark.parametrize('map_id',['default','crossroads','glass_garden'])
def test_practice_enters_playing_with_four_players_without_queue(client,map_id):
    token,h=account();uid=get_token_user_id(token)
    r=client.post('/api/dev/practice',headers=h,json={'character_id':'character_03','map_id':map_id})
    assert r.status_code==200
    room=get_player_room(uid)
    assert room.is_practice and room.status is RoomStatus.PLAYING
    assert len(room.players)==4 and room.players[uid].character_id=='character_03'
    assert room.map_id==map_id and len(room.players[uid].hand)==3
    assert list(matchmaking.waiting_queue)==[]
    with client.websocket_connect('/ws/game') as socket:
        socket.send_json({'type':'auth','token':token})
        assert socket.receive_json()['type']=='auth_success'
        state=socket.receive_json();assert state['type']=='room_state' and state['status']=='PLAYING'
        assert len(state['players'])==4 and len(state['my_hand'])==3
    assert client.post('/api/dev/practice/leave',headers=h).status_code==200
    assert get_player_room(uid) is None

@pytest.mark.parametrize('body',[{'character_id':'x'},{'map_id':'../../etc'},{'extra':True}])
def test_invalid_practice_options_rejected(client,body):
    _,h=account()
    assert client.post('/api/dev/practice',headers=h,json=body).status_code==422
    assert not rooms

def test_restart_removes_previous_private_room_and_no_rank_rewards(client):
    token,h=account();uid=get_token_user_id(token)
    client.post('/api/dev/practice',headers=h,json={});old=get_player_room(uid)
    client.post('/api/dev/practice',headers=h,json={'character_id':'character_04'});new=get_player_room(uid)
    assert old.room_id not in rooms and new.room_id in rooms
    assert asyncio.run(ws.save_result(new)) is True
    with SessionLocal() as db:
        for model in [Match,MatchReward,RankHistory]: assert db.scalar(select(func.count()).select_from(model))==0
    client.post('/api/dev/practice/leave',headers=h)
    assert not rooms

def test_public_room_cannot_be_reset_or_deleted(client):
    token,h=account();other,_=account("other_player");uid=get_token_user_id(token)
    room=create_room([uid,get_token_user_id(other)])
    assert client.post('/api/dev/practice',headers=h,json={}).status_code==409
    assert client.post('/api/dev/practice/leave',headers=h).status_code==409
    assert get_player_room(uid) is room

def test_finished_practice_leave_removes_targets_and_skips_database(client):
    from app.results import calculate_results
    token,h=account();uid=get_token_user_id(token)
    client.post('/api/dev/practice',headers=h,json={});room=get_player_room(uid);ids=list(room.player_order)
    room.status=RoomStatus.FINISHED;room.result=calculate_results(room)
    with client.websocket_connect('/ws/game') as socket:
        socket.send_json({'type':'auth','token':token})
        assert socket.receive_json()['type']=='auth_success'
        assert socket.receive_json()['type']=='room_state'
        assert socket.receive_json()['type']=='game_result'
        socket.send_json({'type':'room_leave'})
        for kind in ('rank_settlement', 'reward_settlement'):
            settlement = socket.receive_json()
            assert settlement['type'] == kind
            assert settlement['reason'] == 'practice_match' and settlement['applied'] is False
        assert socket.receive_json()['type']=='room_left'
    assert all(get_player_room(uid) is None for uid in ids)
    with SessionLocal() as db: assert db.scalar(select(func.count()).select_from(Match))==0

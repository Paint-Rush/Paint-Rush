"""Explicitly enabled local development entry points; never public account bypasses."""
import os
import secrets
from uuid import uuid4
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials
from pydantic import BaseModel, ConfigDict
from sqlalchemy.exc import SQLAlchemyError

from app.auth import DB, DEVELOPER_USERNAMES, bearer, get_token_user_id, password_hash
from app.models import User, UserRank, UserWallet, UserProfile
from app import cards, characters, game_engine, matchmaking, decks
from app.game_room import create_room, get_player_room, remove_room
from app.maps import load_map

router=APIRouter(prefix='/api/dev',tags=['development'])

def enabled():
    return os.environ.get('PAINT_RUSH_DEV_TOOLS') == '1'

def require_enabled():
    if not enabled(): raise HTTPException(404,'개발 도구가 비활성화되어 있습니다.')

OptionalBearer = Annotated[HTTPAuthorizationCredentials | None, Depends(bearer)]


def developer_account(credentials: OptionalBearer, db: DB) -> int | None:
    if not enabled() or credentials is None:
        return None
    uid = get_token_user_id(credentials.credentials)
    user = db.get(User, uid) if uid is not None else None
    return user.id if user and user.username in DEVELOPER_USERNAMES else None


@router.get('/features')
def features(uid: Annotated[int | None, Depends(developer_account)]):
    return {'enabled': uid is not None, 'scenario_presets': enabled(), 'account_required': True}


def developer_user(uid: Annotated[int | None, Depends(developer_account)]):
    require_enabled()
    if uid is None:
        raise HTTPException(403, '허용된 계정으로 로그인해 주세요.')
    return uid


DevUser = Annotated[int, Depends(developer_user)]


def make_guest(db,label='익명 페인터'):
    suffix=uuid4().hex[:16]
    row=User(username='dev_'+suffix,password_hash=password_hash.hash(secrets.token_urlsafe(32)))
    db.add(row);db.flush()
    db.add(UserRank(user_id=row.id));db.add(UserWallet(user_id=row.id,gold=1000))
    db.add(UserProfile(user_id=row.id,display_name=f'{label} {suffix[:4]}',preferred_character_id='character_01'))
    return row.id

class PracticeBody(BaseModel):
    model_config=ConfigDict(extra='forbid')
    character_id:str='character_01'
    map_id:str='default'
    colorizer_test:bool=False
    scenario: Literal["default", "ultimate", "countdown"] = "default"

# All room mutation stays on the event loop and shares the WebSocket state lock.
def drop_practice(room,ws):
    task=ws.timers.pop(room.room_id,None)
    if task: task.cancel()
    remove_room(room.room_id)
    ws.event_log.forget(room.room_id)

@router.post('/practice')
async def practice(body:PracticeBody,user_id:DevUser,db:DB):
    from app import websocket as ws
    if characters.get_character(body.character_id) is None: raise HTTPException(422,'등록되지 않은 캐릭터입니다.')
    if body.map_id not in matchmaking.MAP_IDS: raise HTTPException(422,'등록되지 않은 맵입니다.')
    map_data=load_map(body.map_id)
    selected_deck=cards.validate_deck(decks.load_deck(user_id))
    # A development room is private and never consumes the public queue.
    existing=get_player_room(user_id)
    if existing and not existing.is_practice: raise HTTPException(409,'일반 경기를 마친 뒤 연습방을 열어 주세요.')
    try:
        targets=[make_guest(db,'연습 표적') for _ in range(3)];db.commit()
    except SQLAlchemyError:
        db.rollback();raise HTTPException(500,'연습 표적을 준비하지 못했습니다.')
    with ws.state_lock:
        existing=get_player_room(user_id)
        if existing:
            if not existing.is_practice: raise HTTPException(409,'일반 경기에 참가 중입니다.')
            drop_practice(existing,ws)
        matchmaking.cancel_queue(user_id)
        ids=[user_id,*targets]
        roster={user_id:body.character_id}
        roster.update(zip(targets,[cid for cid in characters.CHARACTERS if cid!=body.character_id]))
        room=create_room(ids,map_id=body.map_id,character_ids=roster);room.is_practice=True
        for player in room.players.values():
            cards.initialize_deck(player,selected_deck if player.user_id==user_id else cards.DEFAULT_DECK)
            player.connected=True
        # Place stationary targets nearby on normal tiles for visual/combat checks.
        normal=[(x,y) for y,row in enumerate(map_data['tiles']) for x,tile in enumerate(row) if tile=='NORMAL']
        normal.sort(key=lambda p:abs(p[0]-9)+abs(p[1]-9))
        for player,point in zip(room.players.values(),normal[:4]): player.position=point;player.spawn=point
        if body.colorizer_test:
            room.colorizer_next_spawn_t = 0
        ws.start_timer(room)
        room.ready_at -= game_engine.READY_SECONDS
        if body.scenario == "ultimate":
            room.players[user_id].ultimate_charge = 100
        if body.scenario == "countdown":
            room.ready_at -= game_engine.GAME_SECONDS - 15
            room.colorizer_next_spawn_t = game_engine.GAME_SECONDS
        game_engine.advance(room, game_engine.clock())

    return {'room_id':str(room.room_id),'practice':True}

@router.post('/practice/leave')
async def leave_practice(user_id:DevUser):
    from app import websocket as ws
    with ws.state_lock:
        room=get_player_room(user_id)
        if room:
            if not room.is_practice: raise HTTPException(409,'일반 경기는 개발 도구로 종료할 수 없습니다.')
            drop_practice(room,ws)
    return {'left':True}

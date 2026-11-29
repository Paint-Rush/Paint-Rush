## 게임 룸 시스템
## 게임룸과플레이어에대한데이터타입및스키마를정의하고잇으며룸생성가입탈퇴등이구현되어있는코드
## 반 갑 대 호

import random
import uuid
from dataclasses import dataclass, field
from datetime import datetime
from enum import Enum

from app.algorithms.queue import LinkedQueue

MAP_SIZE = 20
MIN_PLAYERS = 2
MAX_PLAYERS = 4
ROOM_SIZES = (MIN_PLAYERS, MAX_PLAYERS)
START_COST = 6
MAX_COST = 10
MAX_HP = 3
DEFAULT_MAP_ID = "default"
DEFAULT_CHARACTER_ID = "character_01"


class RoomStatus(str, Enum):
    READY = "READY"
    PLAYING = "PLAYING"
    DEATHMATCH = "DEATHMATCH"
    FINISHED = "FINISHED"
    ABORTED = "ABORTED"


class Color(str, Enum):
    RED = "RED"
    BLUE = "BLUE"
    GREEN = "GREEN"
    YELLOW = "YELLOW"


SPAWN_POINTS = [
    (0, 0),
    (0, MAP_SIZE - 1),
    (MAP_SIZE - 1, 0),
    (MAP_SIZE - 1, MAP_SIZE - 1),
]


@dataclass
class PlayerState:
    user_id: int
    character_id: str
    color: Color
    spawn: tuple[int, int]
    position: tuple[int, int]
    connected: bool = True
    alive: bool = True
    deck: list[str] = field(default_factory=list)
    hand: list[str] = field(default_factory=list)
    draw_queue: LinkedQueue = field(default_factory=LinkedQueue)
    cost: int = START_COST
    cost_used: int = 0
    cards_used: int = 0
    kills: int = 0
    deaths: int = 0
    total_painted: int = 0
    cost_mark: float = 0.0
    ultimate_used: bool = False
    ultimate_charge: int = 0
    ultimate_credited_tiles: set[tuple[int, int]] = field(default_factory=set)
    hp: int = MAX_HP
    knocked_out_at: float | None = None
    stunned_until: float | None = None


COLORIZER_OWNER_ID = -1
COLORIZER_MAX_HP = 5
COLORIZER_SPAWN_INTERVAL_SECONDS = 60.0
COLORIZER_INVINCIBLE_SECONDS = 3.0
COLORIZER_MOVE_INTERVAL_SECONDS = 2.0
COLORIZER_CLEAR_RADIUS = 1
COLORIZER_STEAL_RADIUS = 1
COLORIZER_CATCH_DAMAGE = 1

@dataclass
class ColorizerState:
    position: tuple[int, int]
    hp: int = COLORIZER_MAX_HP
    spawned_t: float = 0.0
    activated: bool = False
    last_move_t: float = 0.0
    next_attack_t: float = 0.0
    appearance: str = "character_01"


@dataclass
class GameRoom:
    map_id: str
    players: dict[int, PlayerState]
    player_order: list[int]
    room_id: uuid.UUID = field(default_factory=uuid.uuid4)
    status: RoomStatus = RoomStatus.READY
    tile_owners: list[list[int | None]] = field(
        default_factory=lambda: [[None] * MAP_SIZE for _ in range(MAP_SIZE)]
    )
    tile_counts: dict[int, int] = field(default_factory=dict)
    started_at: datetime | None = None
    ready_at: float | None = None
    last_tick: int | None = None
    result: dict | None = None
    result_saved: bool = False
    is_practice: bool = False
    bot_next_action: dict[int, float] = field(default_factory=dict)
    colorizers: dict[int, ColorizerState] = field(default_factory=dict)
    next_colorizer_id: int = 1
    colorizer_next_spawn_t: float = COLORIZER_SPAWN_INTERVAL_SECONDS
    pending_bombs: list[dict] = field(default_factory=list)


rooms: dict[uuid.UUID, GameRoom] = {}
player_rooms: dict[int, uuid.UUID] = {}


def create_room(
    user_ids: list[int],
    map_id: str = DEFAULT_MAP_ID,
    character_ids: dict[int, str] | None = None,
) -> GameRoom:
    if len(user_ids) not in ROOM_SIZES:
        raise ValueError(f"방은 {MIN_PLAYERS}명 또는 {MAX_PLAYERS}명으로만 생성할 수 있습니다.")
    if len(set(user_ids)) != len(user_ids):
        raise ValueError("동일한 유저가 방에 존재합니다!")
    if any(user_id in player_rooms for user_id in user_ids):
        raise ValueError("유저가 이미 다른 방에 존재합니다.")

    character_ids = character_ids or {}
    spawns = random.sample(SPAWN_POINTS, len(user_ids))
    preferred_colors = dict(zip(
        ("character_01", "character_02", "character_03", "character_04"),
        (Color.BLUE, Color.RED, Color.GREEN, Color.YELLOW),
    ))
    assigned = {}
    remaining = list(Color)
    for user_id in user_ids:
        preferred = preferred_colors.get(character_ids.get(user_id, DEFAULT_CHARACTER_ID))
        if preferred in remaining:
            assigned[user_id] = preferred
            remaining.remove(preferred)
    for user_id in user_ids:
        if user_id not in assigned:
            assigned[user_id] = remaining.pop(0)

    players = {
        user_id: PlayerState(
            user_id=user_id,
            character_id=character_ids.get(user_id, DEFAULT_CHARACTER_ID),
            color=assigned[user_id],
            spawn=spawn,
            position=spawn,
        )
        for user_id, spawn in zip(user_ids, spawns)
    }
    room = GameRoom(
        map_id=map_id,
        players=players,
        player_order=list(user_ids),
        tile_counts={user_id: 0 for user_id in user_ids},
    )

    rooms[room.room_id] = room
    for user_id in user_ids:
        player_rooms[user_id] = room.room_id
    return room


def get_room(room_id: uuid.UUID) -> GameRoom | None:
    return rooms.get(room_id)


def remove_room(room_id: uuid.UUID) -> GameRoom | None:
    room = rooms.pop(room_id, None)
    if room:
        for user_id in room.player_order:
            if player_rooms.get(user_id) == room_id:
                del player_rooms[user_id]
    return room


def leave_room(user_id: int) -> GameRoom | None:
    room = get_player_room(user_id)
    if not room:
        return None
    del player_rooms[user_id]
    if all(player_rooms.get(other) != room.room_id for other in room.player_order):
        remove_room(room.room_id)
    return room


def get_player_room(user_id: int) -> GameRoom | None:
    room_id = player_rooms.get(user_id)
    return rooms.get(room_id) if room_id else None


def set_player_connected(user_id: int, connected: bool) -> PlayerState | None:
    room = get_player_room(user_id)
    if not room:
        return None
    player = room.players[user_id]
    player.connected = connected
    return player

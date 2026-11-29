## 인게임의 시스템들을 관리하는 엔진
## 딱히 뭐 특별한건 업음

import copy
import math
import time
from datetime import datetime, timedelta, timezone

from app import cards, characters
from app.game_room import MAX_COST, MAX_HP, GameRoom, PlayerState, RoomStatus

READY_SECONDS = 10
GAME_SECONDS = 300
DEATHMATCH_AT = 240
COST_INTERVAL = 0.40
DEATHMATCH_COST_INTERVAL = 0.22
EPSILON = 1e-9
RESPAWN_SECONDS = 10

clock = time.monotonic


def game_time(room: GameRoom, now: float) -> float:
    return now - room.ready_at - READY_SECONDS


def status_at(t: float) -> RoomStatus:
    if t < 0:
        return RoomStatus.READY
    if t < DEATHMATCH_AT:
        return RoomStatus.PLAYING
    if t < GAME_SECONDS:
        return RoomStatus.DEATHMATCH
    return RoomStatus.FINISHED


def charge_at(t: float) -> float:
    t = min(max(t, 0), GAME_SECONDS)
    if t <= DEATHMATCH_AT:
        return t / COST_INTERVAL
    return DEATHMATCH_AT / COST_INTERVAL + (t - DEATHMATCH_AT) / DEATHMATCH_COST_INTERVAL


def ready_remaining(room: GameRoom, now: float) -> int:
    return max(0, math.ceil(-game_time(room, now) - EPSILON))


def remaining(room: GameRoom, now: float) -> int:
    return min(GAME_SECONDS, max(0, math.ceil(GAME_SECONDS - game_time(room, now) - EPSILON)))


def respawn_remaining(player: PlayerState, now: float) -> int:
    if player.knocked_out_at is None:
        return 0
    return max(0, math.ceil(RESPAWN_SECONDS - (now - player.knocked_out_at) - EPSILON))


def stun_remaining(player: PlayerState, now: float) -> int:
    if player.stunned_until is None:
        return 0
    return max(0, math.ceil(player.stunned_until - now - EPSILON))


def respawn(room: GameRoom, player: PlayerState) -> dict:
    player.hp = MAX_HP
    player.alive = True
    player.knocked_out_at = None
    player.position = player.spawn
    x, y = player.spawn
    return {
        "type": "player_respawned",
        "room_id": str(room.room_id),
        "user_id": player.user_id,
        "hp": player.hp,
        "max_hp": MAX_HP,
        "x": x,
        "y": y,
    }


def cost_message(player: PlayerState) -> dict:
    return {"type": "cost_updated", "cost": player.cost, "max_cost": MAX_COST}


def update_cost(player: PlayerState, charge: float) -> bool:
    if player.cost >= MAX_COST:
        player.cost_mark = charge
        return False
    gained = math.floor(charge - player.cost_mark + EPSILON)
    if gained <= 0:
        return False
    player.cost = min(MAX_COST, player.cost + gained)
    player.cost_mark = charge if player.cost == MAX_COST else player.cost_mark + gained
    return True


def spend_cost(room: GameRoom, user_id: int, amount: int, now: float) -> bool:
    player = room.players[user_id]
    if room.status not in (RoomStatus.PLAYING, RoomStatus.DEATHMATCH) or not 0 < amount <= player.cost:
        return False
    if player.cost >= MAX_COST:
        player.cost_mark = charge_at(game_time(room, now))
    player.cost -= amount
    return True


def can_afford(room: GameRoom, user_id: int, cost: int, now: float) -> bool:
    probe = copy.copy(room.players[user_id])
    update_cost(probe, charge_at(game_time(room, now)))
    return room.status in (RoomStatus.PLAYING, RoomStatus.DEATHMATCH) and 0 < cost <= probe.cost


def is_active(room: GameRoom, now: float) -> bool:
    active = (RoomStatus.PLAYING, RoomStatus.DEATHMATCH)
    return room.ready_at is not None and room.status in active and status_at(game_time(room, now)) in active


def check_card(room: GameRoom, user_id: int, hand_index: int, now: float) -> str:
    player = room.players[user_id]
    if not is_active(room, now):
        raise ValueError("game_not_playing")
    if player.knocked_out_at is not None:
        raise ValueError("player_knocked_out")
    if not player.alive:
        raise ValueError("player_dead")
    if player.stunned_until is not None and now < player.stunned_until:
        raise ValueError("player_stunned")
    if not player.deck:
        raise ValueError("deck_not_initialized")
    if type(hand_index) is not int or not 0 <= hand_index < len(player.hand):
        raise ValueError("invalid_hand_index")
    card_id = player.hand[hand_index]
    if cards.card_cost(card_id) is None:
        raise ValueError("unknown_card")
    return card_id


def use_card(room: GameRoom, user_id: int, hand_index: int, now: float) -> str:
    player = room.players[user_id]
    t = game_time(room, now)
    card_id = check_card(room, user_id, hand_index, now)
    cost = cards.card_cost(card_id)
    update_cost(player, charge_at(t))
    if not spend_cost(room, user_id, cost, now):
        raise ValueError("insufficient_cost")
    cards.rotate_card(player, hand_index)
    player.cards_used += 1
    player.cost_used += cost
    return card_id


def add_ultimate_charge(player: PlayerState, amount: int) -> int:
    player.ultimate_charge = min(100, player.ultimate_charge + amount)
    player.ultimate_used = player.ultimate_charge < 100
    return player.ultimate_charge


def check_ultimate(room: GameRoom, user_id: int, now: float) -> characters.Character:
    player = room.players[user_id]
    if not is_active(room, now):
        raise ValueError("game_not_playing")
    if player.knocked_out_at is not None:
        raise ValueError("player_knocked_out")
    if not player.alive:
        raise ValueError("player_dead")
    if player.stunned_until is not None and now < player.stunned_until:
        raise ValueError("player_stunned")
    character = characters.get_character(player.character_id)
    if character is None:
        raise ValueError("unknown_character")
    if player.ultimate_charge < 100:
        raise ValueError("ultimate_not_charged")
    return character


def use_ultimate(room: GameRoom, user_id: int, now: float) -> characters.Character:
    character = check_ultimate(room, user_id, now)
    room.players[user_id].ultimate_used = True
    room.players[user_id].ultimate_charge = 0
    return character


def start(room: GameRoom, now: float) -> dict | None:
    if room.ready_at is not None:
        return None
    room.ready_at = now
    room.last_tick = READY_SECONDS
    return {"type": "game_ready", "room_id": str(room.room_id), "remaining_seconds": READY_SECONDS}


def advance(room: GameRoom, now: float, map_data: dict | None = None) -> list[tuple[int | None, dict]]:
    if room.ready_at is None or room.status in (RoomStatus.FINISHED, RoomStatus.ABORTED):
        return []
    t = game_time(room, now)
    status = status_at(t)
    events = []
    if room.status is RoomStatus.READY and status is not RoomStatus.READY:
        room.started_at = datetime.now(timezone.utc) - timedelta(seconds=t)
        events.append((None, {"type": "game_started", "room_id": str(room.room_id), "duration_seconds": GAME_SECONDS}))
    if room.status in (RoomStatus.READY, RoomStatus.PLAYING) and status in (RoomStatus.DEATHMATCH, RoomStatus.FINISHED):
        events.append((None, {
            "type": "deathmatch_started",
            "remaining_seconds": remaining(room, now),
            "cost_interval": DEATHMATCH_COST_INTERVAL,
        }))
    if status is not RoomStatus.READY:
        charge = charge_at(t)
        for player in map(room.players.get, room.player_order):
            if update_cost(player, charge):
                events.append((player.user_id, cost_message(player)))
    room.status = status

    if status is RoomStatus.FINISHED:
        events.append((None, {"type": "game_finished", "room_id": str(room.room_id)}))
        return events
    for player in map(room.players.get, room.player_order):
        if player.knocked_out_at is not None and now - player.knocked_out_at >= RESPAWN_SECONDS - EPSILON:
            events.append((None, respawn(room, player)))
        if player.stunned_until is not None and now >= player.stunned_until - EPSILON:
            player.stunned_until = None
            events.append((None, {
                "type": "player_unstunned", "room_id": str(room.room_id), "user_id": player.user_id,
            }))
    from app import colorizer
    events.extend(colorizer.step(room, map_data, now))
    if room.bot_next_action and map_data is not None:
        from app.solo import advance_bots
        events.extend(advance_bots(room, map_data, now))
    events.extend(detonate_bombs(room, now))
    seconds = ready_remaining(room, now) if status is RoomStatus.READY else remaining(room, now)
    if seconds != room.last_tick:
        room.last_tick = seconds
        events.append((None, {"type": "game_tick", "status": status.value, "remaining_seconds": seconds}))
    return events


def detonate_bombs(room: GameRoom, now: float) -> list[tuple[int | None, dict]]:
    from app import attacks, colorizer  # 순환 import 방지(attacks.py가 game_engine을 import함)

    events: list[tuple[int | None, dict]] = []
    remaining_bombs = []
    for bomb in room.pending_bombs:
        if now < bomb["detonate_at"] - EPSILON:
            remaining_bombs.append(bomb)
            continue
        events.append((None, {
            "type": "ultimate_bomb_exploded",
            "room_id": str(room.room_id),
            "user_id": bomb["user_id"],
            "positions": [list(point) for point in bomb["positions"]],
        }))
        hits = attacks.hit_players(room, bomb["user_id"], bomb["positions"], now, damage=bomb["damage"])
        hits += colorizer.hit_colorizer(room, bomb["user_id"], bomb["positions"], now, damage=bomb["damage"])
        events.extend((None, message) for message in hits)
    room.pending_bombs = remaining_bombs
    return events


def timer_state(room: GameRoom, now: float) -> dict:
    return {
        "ready_remaining_seconds": ready_remaining(room, now),
        "remaining_seconds": remaining(room, now),
        "max_cost": MAX_COST,
    }

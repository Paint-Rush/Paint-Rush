## WebSocket연결 및 게임 나갓다가 재접속 시 처리
## 나가면 그냥 그사람 없이 진행하고 다시 들어오면 들어온 시점부터 플레이(클래시로얄 맹키로)


## 방 탈퇴 처리 재매칭 처리 중복요청 처리 기능 추가
## 테스트 결과는 올클리어인데 이것도 나중에 대호서버에 넣고 충돌나는지 돌려봐야함

import asyncio
import json
import logging
import threading
import uuid

from fastapi import APIRouter, WebSocket, WebSocketDisconnect, status
from starlette.concurrency import run_in_threadpool

from app import attacks, colorizer, decks, event_log, game_engine, matchmaking, movement, profiles, ranks, rewards, ultimates
from app.auth import get_token_user_id
from app.cards import ACTION_EVENTS, CARDS, CARD_RULES, MOVE_STEPS, CardType, card_cost
from app.characters import character_info, get_character
from app.database import SessionLocal
from app.game_room import (
    DEFAULT_CHARACTER_ID,
    MAP_SIZE,
    MAX_HP,
    GameRoom,
    RoomStatus,
    get_player_room,
    get_room,
    leave_room,
    remove_room,
    set_player_connected,
)
from app.maps import load_map
from app.results import calculate_results, save_match_result

AUTH_TIMEOUT = 5
CARD_ERRORS = {
    "not_in_room": "참가 중인 게임 룸이 없습니다.",
    "game_not_playing": "게임 진행 중에만 카드를 사용할 수 있습니다.",
    "player_dead": "사망 상태에서는 카드를 사용할 수 없습니다.",
    "player_knocked_out": "기절 상태에서는 카드를 사용할 수 없습니다.",
    "player_stunned": "스턴 상태에서는 카드를 사용할 수 없습니다.",
    "deck_not_initialized": "덱이 초기화되지 않았습니다.",
    "invalid_hand_index": "잘못된 손패 인덱스입니다.",
    "unknown_card": "등록되지 않은 카드입니다.",
    "insufficient_cost": "코스트가 부족합니다.",
    "map_unavailable": "맵 데이터를 불러올 수 없습니다.",
    "invalid_target": "잘못된 이동 목표 좌표입니다.",
    "blocked_target": "이동할 수 없는 타일입니다.",
    "unreachable_target": "이동 가능한 거리 안에 경로가 없습니다.",
    "target_required": "공격할 목표 좌표가 필요합니다.",
    "invalid_attack_target": "잘못된 공격 목표 좌표입니다.",
    "attack_out_of_range": "공격 가능한 거리를 벗어났습니다.",
    "unattackable_tile": "공격할 수 없는 타일입니다.",
}
ULTIMATE_ERRORS = {
    "not_in_room": "참가 중인 게임 룸이 없습니다.",
    "game_not_playing": "게임 진행 중에만 궁극기를 사용할 수 있습니다.",
    "player_dead": "사망 상태에서는 궁극기를 사용할 수 없습니다.",
    "player_knocked_out": "기절 상태에서는 궁극기를 사용할 수 없습니다.",
    "player_stunned": "스턴 상태에서는 궁극기를 사용할 수 없습니다.",
    "unknown_character": "등록되지 않은 캐릭터입니다.",
    "ultimate_already_used": "궁극기를 충전해야 합니다.",
    "ultimate_not_charged": "새로운 타일을 칠해 궁극기를 100% 충전하세요.",
    "unknown_ultimate": "등록되지 않은 궁극기입니다.",
    "map_unavailable": "맵 데이터를 불러올 수 없습니다.",
    "invalid_ultimate_target": "잘못된 궁극기 목표 좌표입니다.",
    "ultimate_out_of_range": "궁극기 사용 가능한 거리를 벗어났습니다.",
    "invalid_ultimate_direction": "방향을 선택해야 하는 궁극기입니다 (N/E/S/W).",
}
LEAVE_ERRORS = {
    "not_in_room": "참가 중인 게임 룸이 없습니다.",
    "game_not_finished": "게임이 종료된 후에만 퇴장할 수 있습니다.",
    "result_not_available": "경기 결과가 아직 확정되지 않았습니다.",
    "result_save_failed": "경기 결과 저장에 실패했습니다. 다시 시도해주세요.",
}
LOGGED_EVENTS = (
    "game_started", "deathmatch_started", "game_finished", "game_result", "player_respawned",
    "player_unstunned", "ultimate_bomb_exploded",
)
SESSION_REPLACED = 4000
TIMER_STEP = 0.05
TIMER_MAX_FAILURES = 5

logger = logging.getLogger(__name__)
router = APIRouter()
connections: dict[int, WebSocket] = {}
restoring: set[int] = set()
timers: dict[uuid.UUID, asyncio.Task] = {}
match_task: asyncio.Task | None = None
state_lock = threading.Lock()


def parse(text: str) -> dict | None:
    try:
        data = json.loads(text)
    except json.JSONDecodeError:
        return None
    return data if isinstance(data, dict) else None


def error(code: str, message: str) -> dict:
    return {"type": "error", "code": code, "message": message}


def is_connected(user_id: int) -> bool:
    return user_id in connections


async def send_safely(websocket: WebSocket, message: dict) -> bool:
    try:
        await websocket.send_json(message)
    except Exception:
        return False
    return True


async def send_to(user_id: int, message: dict) -> bool:
    websocket = connections.get(user_id)
    if websocket is None:
        return False
    return await send_safely(websocket, message)


async def send_to_room(room: GameRoom, message: dict, exclude: int | None = None) -> None:
    for user_id in room.player_order:
        if user_id != exclude:
            await send_to(user_id, message)


def match_found(room: GameRoom) -> dict:
    return {
        "type": "match_found",
        "room_id": str(room.room_id),
        "map_id": room.map_id,
        "players": [
            {
                "user_id": player.user_id,
                "color": player.color.value,
                "spawn": list(player.spawn),
                **character_info(player.character_id),
            }
            for player in map(room.players.get, room.player_order)
        ],
    }


def room_state(room: GameRoom, user_id: int, map_data: dict) -> dict:
    now = game_engine.clock()
    return {
        "type": "room_state",
        "room_id": str(room.room_id),
        "status": room.status.value,
        "map_id": room.map_id,
        "is_solo": bool(room.bot_next_action),
        "map": {"width": map_data["width"], "height": map_data["height"], "tiles": map_data["tiles"]},
        "players": [
            {
                "user_id": player.user_id,
                "color": player.color.value,
                **character_info(player.character_id),
                "spawn": list(player.spawn),
                "position": list(player.position),
                "alive": player.alive,
                "connected": player.connected,
                "is_bot": player.user_id in room.bot_next_action,
                "tile_count": room.tile_counts.get(player.user_id, 0),
                "hp": player.hp,
                "max_hp": MAX_HP,
                "knocked_out": player.knocked_out_at is not None,
                "respawn_remaining_seconds": game_engine.respawn_remaining(player, now),
                "stunned": player.stunned_until is not None and now < player.stunned_until,
                "stun_remaining_seconds": game_engine.stun_remaining(player, now),
            }
            for player in map(room.players.get, room.player_order)
        ],
        "my_cost": room.players[user_id].cost,
        "my_hand": list(room.players[user_id].hand),
        "my_next_card": next(iter(room.players[user_id].draw_queue), None),
        "my_ultimate_used": room.players[user_id].ultimate_used,
        "my_ultimate_charge": room.players[user_id].ultimate_charge,
        "colorizers": colorizer.colorizer_states(room),
        "pending_bombs": [
            {"user_id": bomb["user_id"], "positions": [list(point) for point in bomb["positions"]],
             "detonate_in_seconds": max(0, bomb["detonate_at"] - now)}
            for bomb in room.pending_bombs
        ],
        "tile_owners": [row[:] for row in room.tile_owners],
        "started_at": room.started_at.isoformat() if room.started_at else None,
        **game_engine.timer_state(room, now),
    }


async def build_room_state(user_id: int) -> dict:
    room = get_player_room(user_id)
    if not room:
        return error("not_in_room", "참가 중인 게임 룸이 없습니다.")
    try:
        map_data = await run_in_threadpool(load_map, room.map_id)
    except (FileNotFoundError, ValueError):
        return error("map_unavailable", "맵 데이터를 불러올 수 없습니다.")
    if map_data["width"] != MAP_SIZE or map_data["height"] != MAP_SIZE:
        return error("map_unavailable", "맵 크기가 게임 룸과 일치하지 않습니다.")
    with state_lock:
        return room_state(room, user_id, map_data)


def winner_display_name(user_id: int) -> str | None:
    from app.models import UserProfile

    with SessionLocal() as db:
        profile = db.get(UserProfile, user_id)
        return profile.display_name if profile else None


def result_message(room: GameRoom) -> dict:
    return {"type": "game_result", "match_id": str(room.room_id), **room.result}


def store_result(room: GameRoom) -> None:
    with SessionLocal() as db:
        save_match_result(room, db)


def load_settlements(room: GameRoom) -> dict[int, list[dict]]:
    with SessionLocal() as db:
        rank = ranks.load_settlements(db, room.room_id, room.result["results"])
        reward = rewards.load_reward_settlements(db, room.room_id, room.result["results"])
    return {user_id: [rank[user_id], reward[user_id]] for user_id in rank}


async def send_settlements(room: GameRoom, user_ids: list[int]) -> None:
    if room.is_practice:
        await send_unapplied_settlements(room, user_ids, "practice_match")
        return
    try:
        settlements = await run_in_threadpool(load_settlements, room)
    except Exception:
        logger.exception("settlement load failed: %s", room.room_id)
        await send_unapplied_settlements(room, user_ids, "settlement_failed")
        return
    for user_id in user_ids:
        if user_id in settlements and user_id not in restoring:
            for message in settlements[user_id]:
                await send_to(user_id, message)


async def send_unapplied_settlements(room: GameRoom, user_ids: list[int], reason: str) -> None:
    match_id = str(room.room_id)
    for user_id in user_ids:
        if user_id in restoring:
            continue
        for kind in ("rank_settlement", "reward_settlement"):
            await send_to(user_id, {
                "type": kind, "room_id": match_id, "match_id": match_id,
                "applied": False, "reason": reason,
            })


async def save_result(room: GameRoom) -> bool:
    if room.is_practice:
        room.result_saved = True
        await send_settlements(room, room.player_order)
        return True
    try:
        await run_in_threadpool(store_result, room)
    except Exception as e:
        logger.exception("game result save failed: %s", room.room_id)
        with state_lock:
            if not room.result_saved:
                event_log.log_event(room.room_id, "result_save_failed", {"error": type(e).__name__})
        await send_unapplied_settlements(room, room.player_order, "settlement_failed")
        return False
    with state_lock:
        newly_saved = not room.result_saved
        if newly_saved:
            room.result_saved = True
            event_log.log_event(room.room_id, "result_saved")
    if newly_saved:
        await send_settlements(room, room.player_order)
    return True


def log_timer_events(room: GameRoom, events: list[tuple[int | None, dict]]) -> None:
    for user_id, message in events:
        event_type = message["type"]
        if event_type == "cost_updated":
            event_log.log_event(room.room_id, "cost_changed", {"user_id": user_id, "cost": message["cost"], "reason": "regen"})
        elif event_type in LOGGED_EVENTS:
            data = {key: value for key, value in message.items() if key not in ("type", "room_id", "match_id")}
            if event_type == "game_started":
                data["started_at"] = room.started_at.isoformat()
            event_log.log_event(room.room_id, event_type, data)


async def run_timer(room: GameRoom) -> None:
    try:
        npc_map = await run_in_threadpool(load_map, room.map_id)
    except (ValueError, FileNotFoundError):
        npc_map = None
    failures = 0
    logged = 0
    pending = []
    try:
        while True:
            await asyncio.sleep(TIMER_STEP * 2**failures)
            try:
                with state_lock:
                    if get_room(room.room_id) is not room:
                        return
                    pending += game_engine.advance(room, game_engine.clock(), npc_map)
                    finished = room.status is RoomStatus.FINISHED
                    if finished and room.result is None:
                        try:
                            room.result = calculate_results(room)
                        except ValueError:
                            logger.exception("game result failed: %s", room.room_id)
                            pending = [event for event in pending if event[1]["type"] != "game_finished"]
                        else:
                            pending.append((None, result_message(room)))
                    events, pending = pending, []
                    log_timer_events(room, events)
                    if finished and room.result is None:
                        aborted = abort_room(room)
                        if aborted:
                            events.append((None, aborted))
            except Exception:
                failures += 1
                if failures >= TIMER_MAX_FAILURES:
                    logger.exception("game timer stopped after %d failures: %s", failures, room.room_id)
                    await abort_game(room)
                    return
                if failures == 1 and logged < TIMER_MAX_FAILURES:
                    logged += 1
                    logger.exception("game timer failed: %s", room.room_id)
                continue
            failures = 0
            if finished and room.result and any(message["type"] == "game_result" for _, message in events):
                try:
                    winner_name = await run_in_threadpool(winner_display_name, room.result["winner_id"])
                except Exception:
                    logger.exception("winner name load failed: %s", room.room_id)
                else:
                    if winner_name:
                        with state_lock:
                            room.result["winner_name"] = winner_name
                        for _, message in events:
                            if message["type"] == "game_result":
                                message["winner_name"] = winner_name
            for user_id, message in events:
                if user_id is None:
                    await send_to_room(room, message)
                else:
                    await send_to(user_id, message)
            if finished:
                if room.result is not None:
                    await save_result(room)
                if room.is_practice and not is_connected(room.player_order[0]):
                    with state_lock:
                        remove_room(room.room_id)
                    event_log.forget(room.room_id)
                return
    except Exception:
        logger.exception("game timer failed: %s", room.room_id)
    finally:
        timers.pop(room.room_id, None)


def abort_room(room: GameRoom) -> dict | None:
    if get_room(room.room_id) is not room or room.result is not None or room.status is RoomStatus.ABORTED:
        return None
    room.status = RoomStatus.ABORTED
    remove_room(room.room_id)
    event_log.log_event(room.room_id, "game_aborted", {"reason": "server_error"})
    event_log.forget(room.room_id)
    return {"type": "game_aborted", "room_id": str(room.room_id), "reason": "server_error"}


async def abort_game(room: GameRoom) -> bool:
    with state_lock:
        aborted = abort_room(room)
    if aborted is None:
        return False
    await send_to_room(room, aborted)
    return True


def start_timer(room: GameRoom) -> dict | None:
    ready = game_engine.start(room, game_engine.clock())
    if ready:
        timers[room.room_id] = asyncio.create_task(run_timer(room))
    return ready


async def stop_timers() -> None:
    global match_task
    tasks = list(timers.values())
    timers.clear()
    if match_task is not None:
        tasks.append(match_task)
        match_task = None
    for task in tasks:
        task.cancel()
    await asyncio.gather(*tasks, return_exceptions=True)


async def authenticate(websocket: WebSocket) -> int | None:
    try:
        text = await asyncio.wait_for(websocket.receive_text(), AUTH_TIMEOUT)
    except asyncio.TimeoutError:
        await websocket.close(status.WS_1008_POLICY_VIOLATION, "auth timeout")
        return None
    data = parse(text)
    if not data or data.get("type") != "auth":
        await websocket.send_json(error("auth_required", "먼저 인증해야 합니다."))
        await websocket.close(status.WS_1008_POLICY_VIOLATION, "auth required")
        return None
    token = data.get("token")
    user_id = await run_in_threadpool(get_token_user_id, token) if isinstance(token, str) else None
    if user_id is None:
        await websocket.send_json(error("auth_failed", "유효하지 않은 토큰입니다."))
        await websocket.close(status.WS_1008_POLICY_VIOLATION, "auth failed")
    return user_id


async def connect(user_id: int, websocket: WebSocket) -> None:
    with state_lock:
        old = connections.get(user_id)
        connections[user_id] = websocket
        room = get_player_room(user_id)
        reconnected = bool(room) and not room.players[user_id].connected
        result = result_message(room) if room and room.result else None
        if room:
            restoring.add(user_id)
            set_player_connected(user_id, True)
        if reconnected:
            event_log.log_event(room.room_id, "player_reconnected", {"user_id": user_id})

    if old:
        try:
            await old.send_json({"type": "session_replaced"})
            await old.close(SESSION_REPLACED, "session replaced")
        except Exception:
            pass

    try:
        await websocket.send_json({"type": "auth_success", "user_id": user_id})
        if room:
            await websocket.send_json(await build_room_state(user_id))
            if result:
                await websocket.send_json(result)
    finally:
        with state_lock:
            restoring.discard(user_id)
            settled = bool(result) and room.result_saved
    if room:
        if settled:
            await send_settlements(room, [user_id])
        if reconnected:
            await send_to_room(room, {"type": "player_reconnected", "user_id": user_id}, exclude=user_id)


async def disconnect(user_id: int, websocket: WebSocket) -> None:
    with state_lock:
        if connections.get(user_id) is not websocket:
            return
        del connections[user_id]
        matchmaking.cancel_queue(user_id)
        room = get_player_room(user_id)
        if room:
            set_player_connected(user_id, False)
            event_log.log_event(room.room_id, "player_disconnected", {"user_id": user_id})
    if room:
        await send_to_room(room, {"type": "player_disconnected", "user_id": user_id}, exclude=user_id)


async def queue_join(user_id: int, websocket: WebSocket, data: dict) -> None:
    character_id = data.get("character_id", DEFAULT_CHARACTER_ID)
    mode = data.get("mode")
    if "mode" in data and (not isinstance(mode, str) or mode not in matchmaking.MATCH_MODE_SIZES):
        await send_safely(websocket, error("invalid_match_mode", "지원하지 않는 매칭 모드입니다."))
        return
    profile_failed = False
    try:
        deck = await run_in_threadpool(decks.load_deck, user_id)
    except Exception:
        logger.exception("deck load failed: %s", user_id)
        deck = None
    if "character_id" not in data:
        try:
            character_id = await run_in_threadpool(profiles.load_preferred_character, user_id)
        except Exception:
            logger.exception("profile load failed: %s", user_id)
            profile_failed = True
    with state_lock:
        if get_player_room(user_id):
            reply = error("already_in_game", "이미 게임 중인 유저입니다.")
        elif user_id in matchmaking.waiting_queue:
            reply = error("already_in_queue", "이미 매칭 대기 중인 유저입니다.")
        elif profile_failed:
            reply = error("profile_unavailable", "프로필 정보를 불러올 수 없습니다.")
        elif get_character(character_id) is None:
            reply = error("unknown_character", "등록되지 않은 캐릭터입니다.")
        elif deck is None:
            reply = error("deck_unavailable", "덱 정보를 불러올 수 없습니다.")
        elif not decks.is_valid(deck):
            reply = error("invalid_deck", "저장된 덱이 올바르지 않습니다. 덱을 다시 저장해주세요.")
        else:
            matchmaking.join_queue(user_id, character_id, deck, mode)
            reply = {
                "type": "queue_waiting",
                "waiting": len(matchmaking.waiting_for(mode)),
                "match_size": matchmaking.MATCH_MODE_SIZES.get(mode, matchmaking.MATCH_SIZE),
            }
            matched, dropped = create_matches()
            schedule_match_timer()
    if reply["type"] == "error":
        await websocket.send_json(reply)
        return
    await send_safely(websocket, reply)
    await announce_matches(matched, dropped)


def create_matches() -> tuple[list[tuple[GameRoom, dict, dict]], list[int]]:
    matched = []
    dropped = []
    while True:
        now = game_engine.clock()
        user_ids = matchmaking.match_candidates(now)
        if user_ids is None:
            return matched, dropped
        try:
            room = matchmaking.try_match(now)
        except ValueError:
            logger.exception("match creation failed: %s", user_ids)
            dropped += matchmaking.drop_failed_match(user_ids)
            continue
        for player in room.players.values():
            player.connected = is_connected(player.user_id)
        message = match_found(room)
        ready = start_timer(room)
        event_log.log_event(room.room_id, "match_created", {
            "map_id": room.map_id,
            "players": message["players"],
        })
        event_log.log_event(room.room_id, "game_ready", {"remaining_seconds": ready["remaining_seconds"]})
        for player in map(room.players.get, room.player_order):
            info = character_info(player.character_id)
            event_log.log_event(room.room_id, "character_selected", {
                "user_id": player.user_id,
                "character_id": player.character_id,
                "ultimate_id": info["ultimate_id"],
            })
        matched.append((room, message, ready))


async def announce_matches(matched: list[tuple[GameRoom, dict, dict]], dropped: list[int]) -> None:
    for room, message, ready in matched:
        await send_to_room(room, message)
        await send_to_room(room, ready)
    for user_id in dropped:
        if get_player_room(user_id) is None:
            await send_to(user_id, error("match_failed", "매칭 생성에 실패했습니다. 다시 매칭해주세요."))
            await send_to(user_id, {"type": "queue_cancelled"})


def schedule_match_timer() -> None:
    global match_task
    if match_task is None and matchmaking.match_deadline() is not None:
        match_task = asyncio.create_task(run_match_timer())


async def run_match_timer() -> None:
    global match_task
    try:
        while True:
            await asyncio.sleep(TIMER_STEP)
            with state_lock:
                if match_task is not asyncio.current_task():
                    return
                if matchmaking.match_deadline() is None:
                    match_task = None
                    return
                matched, dropped = create_matches()
            await announce_matches(matched, dropped)
    except asyncio.CancelledError:
        raise
    except Exception:
        logger.exception("match timer failed")
    finally:
        with state_lock:
            if match_task is asyncio.current_task():
                match_task = None


async def queue_cancel(user_id: int, websocket: WebSocket) -> None:
    with state_lock:
        cancelled = matchmaking.cancel_queue(user_id)
    if cancelled:
        await websocket.send_json({"type": "queue_cancelled"})
    else:
        await websocket.send_json(error("not_in_queue", "매칭 대기 중이 아닙니다."))


async def card_use(user_id: int, websocket: WebSocket, data: dict) -> None:
    hand_index = data.get("hand_index")
    has_target = "target_x" in data or "target_y" in data
    code = None
    map_data = None
    path = None
    area = None
    room = get_player_room(user_id)
    if room and has_target:
        try:
            map_data = await run_in_threadpool(load_map, room.map_id)
        except (FileNotFoundError, ValueError):
            pass
    with state_lock:
        room = get_player_room(user_id)
        try:
            if not room:
                raise ValueError("not_in_room")
            now = game_engine.clock()
            card_id = game_engine.check_card(room, user_id, hand_index, now)
            if has_target and CARDS[card_id].type is CardType.MOVE:
                if map_data is None:
                    raise ValueError("map_unavailable")
                path = movement.check_move(
                    room, user_id, data.get("target_x"), data.get("target_y"), map_data, MOVE_STEPS[card_id], now, card_id,
                )
            if CARDS[card_id].type is CardType.ATTACK:
                if not game_engine.can_afford(room, user_id, card_cost(card_id), now):
                    raise ValueError("insufficient_cost")
                if not has_target:
                    raise ValueError("target_required")
                if map_data is None:
                    raise ValueError("map_unavailable")
                area = attacks.check_attack(room, user_id, card_id, data.get("target_x"), data.get("target_y"), map_data, now)
            before = room.players[user_id].cost
            game_engine.use_card(room, user_id, hand_index, now)
        except ValueError as e:
            code = str(e)
        else:
            player = room.players[user_id]
            if path:
                player.position = path[-1]
            event_log.log_event(room.room_id, "card_used", {
                "user_id": user_id,
                "card_id": card_id,
                "hand_index": hand_index,
                "cost": card_cost(card_id),
                "remaining_cost": player.cost,
            })
            if player.cost != before:
                event_log.log_event(room.room_id, "cost_changed", {"user_id": user_id, "cost": player.cost, "reason": "card_used"})
            action_type = ACTION_EVENTS[CARDS[card_id].type]
            event_log.log_event(room.room_id, action_type, {"user_id": user_id, "card_id": card_id})
            if path:
                route = [list(point) for point in path]
                event_log.log_event(room.room_id, "player_moved", {
                    "user_id": user_id,
                    "from": route[0],
                    "to": route[-1],
                    "path": route,
                    "card_id": card_id,
                })
                moved = {"type": "player_moved", "user_id": user_id, "x": route[-1][0], "y": route[-1][1], "path": route}
                tiles = movement.paint_path(room, user_id, path, map_data, now, card_id)
                painted = {"type": "tiles_updated", "room_id": str(room.room_id), "tiles": tiles}
            if area:
                target = [data["target_x"], data["target_y"]]
                tiles = attacks.resolve_attack(room, user_id, card_id, area, map_data, now)
                damage=CARD_RULES.get(card_id,{}).get('damage',1)
                hits = attacks.hit_players(room, user_id, area, now, damage=damage) if damage else []
                if damage:
                    hits.extend(colorizer.hit_colorizer(room, user_id, area, now, damage))
                resolved = {
                    "type": "attack_resolved",
                    "room_id": str(room.room_id),
                    "user_id": user_id,
                    "card_id": card_id,
                    "target_x": target[0],
                    "target_y": target[1],
                    "affected_tiles": [list(point) for point in area],
                }
                event_log.log_event(room.room_id, "attack_resolved", {
                    "user_id": user_id,
                    "card_id": card_id,
                    "target": target,
                    "changed": len(tiles),
                })
                painted = {"type": "tiles_updated", "room_id": str(room.room_id), "tiles": tiles}
            used = {"type": "card_used", "user_id": user_id, "card_id": card_id, "hand_index": hand_index}
            hand = {"type": "hand_updated", "hand": list(player.hand), "cost": player.cost}
            cost = game_engine.cost_message(player)
            action = {"type": action_type, "user_id": user_id, "card_id": card_id}
    if code:
        await websocket.send_json(error(code, CARD_ERRORS[code]))
        return
    await send_to_room(room, used)
    await send_safely(websocket, hand)
    await send_safely(websocket, cost)
    await send_to_room(room, action)
    if path:
        await send_to_room(room, moved)
        if tiles:
            await send_to_room(room, painted)
    if area:
        await send_to_room(room, resolved)
        if tiles:
            await send_to_room(room, painted)
        for message in hits:
            await send_to_room(room, message)


async def ultimate_use(user_id: int, websocket: WebSocket, data: dict) -> None:
    code = None
    map_data = None
    room = get_player_room(user_id)
    if room:
        try:
            map_data = await run_in_threadpool(load_map, room.map_id)
        except (FileNotFoundError, ValueError):
            pass
    with state_lock:
        room = get_player_room(user_id)
        try:
            if not room:
                raise ValueError("not_in_room")
            now = game_engine.clock()
            messages = ultimates.execute(
                room, user_id, map_data, now,
                target_x=data.get("target_x"), target_y=data.get("target_y"), direction=data.get("direction"),
            )
        except ValueError as e:
            code = str(e)
    if code:
        await websocket.send_json(error(code, ULTIMATE_ERRORS[code]))
        return
    for message in messages:
        await send_to_room(room, message)


async def room_leave(user_id: int, websocket: WebSocket) -> None:
    with state_lock:
        room = get_player_room(user_id)
        if not room:
            code = "not_in_room"
        elif room.status is not RoomStatus.FINISHED:
            code = "game_not_finished"
        elif room.result is None:
            code = "result_not_available"
        else:
            code = None
        saved = bool(room) and room.result_saved
    if not code and not saved and not await save_result(room):
        code = "result_save_failed"
    if not code:
        with state_lock:
            if get_player_room(user_id) is room:
                if room.is_practice:
                    remove_room(room.room_id)
                else:
                    leave_room(user_id)
                event_log.log_event(room.room_id, "room_left", {"user_id": user_id})
                if get_room(room.room_id) is None:
                    event_log.log_event(room.room_id, "room_removed")
                    event_log.forget(room.room_id)
            else:
                code = "not_in_room"
    if code:
        await websocket.send_json(error(code, LEAVE_ERRORS[code]))
    else:
        await websocket.send_json({"type": "room_left", "room_id": str(room.room_id)})


async def room_state_request(user_id: int, websocket: WebSocket) -> None:
    await websocket.send_json(await build_room_state(user_id))
    with state_lock:
        room = get_player_room(user_id)
        finished = room is not None and room.result is not None
    if finished:
        if room.result_saved:
            await send_settlements(room, [user_id])
        else:
            await save_result(room)


HANDLERS = {
    "queue_cancel": queue_cancel,
    "room_state": room_state_request,
    "room_leave": room_leave,
}


@router.websocket("/ws/game")
async def game_socket(websocket: WebSocket):
    await websocket.accept()
    try:
        user_id = await authenticate(websocket)
    except WebSocketDisconnect:
        return
    if user_id is None:
        return

    try:
        await connect(user_id, websocket)
        while True:
            data = parse(await websocket.receive_text())
            event = data.get("type") if data else None
            handler = HANDLERS.get(event) if isinstance(event, str) else None
            if data is None:
                await websocket.send_json(error("invalid_json", "JSON 객체 형식이 아닙니다."))
            elif event == "auth":
                await websocket.send_json(error("already_authenticated", "이미 인증되었습니다."))
            elif event == "card_use":
                await card_use(user_id, websocket, data)
            elif event == "ultimate_use":
                await ultimate_use(user_id, websocket, data)
            elif event == "queue_join":
                await queue_join(user_id, websocket, data)
            elif handler:
                await handler(user_id, websocket)
            else:
                await websocket.send_json(error("unknown_type", f"알 수 없는 이벤트입니다: {event!r}"))
    except WebSocketDisconnect:
        pass
    finally:
        await disconnect(user_id, websocket)

"""Server-owned solo opponents use the same cards and validation as players."""
from collections import deque
from itertools import count
from random import choice, uniform

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from app import attacks, cards, characters, colorizer, decks, game_engine, matchmaking, movement, ultimates
from app.algorithms.bfs import DIRECTION, is_possible
from app.decks import UserId
from app.game_room import GameRoom, create_room, get_player_room, remove_room

router = APIRouter(prefix="/api/solo", tags=["solo"])
bot_ids = count(1 << 40)
BOT_ACTION_INTERVAL = 1.55
BOT_ATTACK_RECOVERY = .45
BOT_DECK = ["move_dash", "move_jump", "move_jump", "attack_bomb", "attack_cross_ink", "attack_lane_strike"]


class SoloRequest(BaseModel):
    character_id: str


@router.post("")
async def create_solo(body: SoloRequest, user_id: UserId):
    from app import websocket

    if characters.get_character(body.character_id) is None:
        raise HTTPException(422, "등록되지 않은 캐릭터입니다.")
    deck = cards.validate_deck(decks.load_deck(user_id))
    with websocket.state_lock:
        current = get_player_room(user_id)
        if current:
            if current.bot_next_action and current.result is None:
                return {"room_id": str(current.room_id)}
            raise HTTPException(409, "진행 중인 경기를 먼저 종료해 주세요.")
        matchmaking.cancel_queue(user_id)
        rivals = [next(bot_ids) for _ in range(3)]
        roster = {rival: choice(tuple(characters.CHARACTERS)) for rival in rivals}
        roster[user_id] = body.character_id
        room = create_room([user_id, *rivals], map_id=matchmaking.choose_map(), character_ids=roster)
        room.is_practice = True
        for rival in rivals:
            room.bot_next_action[rival] = uniform(.65, 1.0)
        for player in room.players.values():
            cards.initialize_deck(player, deck if player.user_id == user_id else BOT_DECK)
            player.connected = player.user_id in room.bot_next_action
        websocket.start_timer(room)
        room.ready_at -= game_engine.READY_SECONDS
        game_engine.advance(room, game_engine.clock())
    return {"room_id": str(room.room_id)}


@router.post("/leave")
async def leave_solo(user_id: UserId):
    from app import websocket

    with websocket.state_lock:
        room = get_player_room(user_id)
        if room is None:
            return {"left": True}
        if not room.bot_next_action:
            raise HTTPException(409, "솔로 경기만 여기서 종료할 수 있습니다.")
        timer = websocket.timers.pop(room.room_id, None)
        if timer:
            timer.cancel()
        remove_room(room.room_id)
        websocket.event_log.forget(room.room_id)
    return {"left": True}


def rival_distances(map_data: dict, rivals: list[tuple[int, int]]) -> dict[tuple[int, int], int]:
    distances = dict.fromkeys(rivals, 0)
    queue = deque(distances)
    while queue:
        x, y = queue.popleft()
        for dx, dy in DIRECTION:
            neighbor = x + dx, y + dy
            if neighbor not in distances and is_possible(map_data, *neighbor):
                distances[neighbor] = distances[x, y] + 1
                queue.append(neighbor)
    return distances


def advance_bots(room: GameRoom, map_data: dict, now: float) -> list[tuple[int | None, dict]]:
    t = game_engine.game_time(room, now)
    events = []
    for uid, due in sorted(room.bot_next_action.items(), key=lambda action: action[1]):
        if t < due:
            continue
        room.bot_next_action[uid] = t + BOT_ACTION_INTERVAL + uniform(-.10, .10)
        bot = room.players[uid]
        if not bot.alive or bot.stunned_until is not None and now < bot.stunned_until:
            continue
        rivals = [p.position for p in room.players.values() if p.user_id != uid and p.alive]
        if bot.ultimate_charge >= 100:
            character = characters.get_character(bot.character_id)
            rule = ultimates.get_ultimate(character.ultimate_id)
            directions = ultimates.DIRECTIONS if rule.shape == "beam" else (None,)
            for direction in directions:
                _, area = ultimates.check_ultimate(room, uid, rule.ultimate_id, None, None, map_data, direction)
                contested = any(goal in area for goal in rivals)
                new_tiles = sum(room.tile_owners[y][x] != uid for x, y in area)
                if not contested and (rule.shape in ("beam", "bomb_all") or new_tiles < 5):
                    continue
                events.extend((None, message) for message in
                              ultimates.execute(room, uid, map_data, now, direction=direction))
                break
            if bot.ultimate_charge < 100:
                continue
        distances = rival_distances(map_data, rivals)
        before = distances.get(bot.position, 0)
        choices = []
        for slot, cid in enumerate(bot.hand):
            if (cards.card_cost(cid) or 99) > bot.cost:
                continue
            moving = cid in cards.MOVE_STEPS
            reach = cards.MOVE_STEPS[cid] if moving else attacks.ATTACK_RANGE[cid]
            x, y = bot.position
            for dx in range(-reach, reach + 1):
                for dy in range(-reach + abs(dx), reach - abs(dx) + 1):
                    target = (x + dx, y + dy)
                    if not (0 <= target[0] < map_data["width"] and 0 <= target[1] < map_data["height"]):
                        continue
                    try:
                        if moving:
                            area = movement.check_move(room, uid, *target, map_data, reach, now, cid)
                            paint = sum(map_data["tiles"][ay][ax] == "NORMAL" and room.tile_owners[ay][ax] != uid
                                        for ax, ay in movement.paint_candidates(room, area, map_data, cid))
                            after = distances.get(target, before)
                            approach = max(0, before - 3) - max(0, after - 3)
                            score = paint * 1.25 + approach * 1.65
                            score -= 3 if target in rivals else 0
                        else:
                            area = attacks.check_attack(room, uid, cid, *target, map_data, now)
                            paint = sum(map_data["tiles"][ay][ax] == "NORMAL" and room.tile_owners[ay][ax] != uid
                                        for ax, ay in area)
                            hits = sum(goal in area for goal in rivals)
                            score = min(paint, 8) * .45 + min(hits, 2) * 4.5
                            if before > 5 and not hits:
                                score *= .55
                    except ValueError:
                        continue
                    choices.append((score - cards.card_cost(cid) * .22, slot, cid, target, area, moving))
        if not choices:
            continue
        best_score = max(option[0] for option in choices)
        if best_score <= 0:
            continue
        _, slot, cid, target, area, moving = choice([option for option in choices if option[0] >= best_score - .30])
        if not moving:
            room.bot_next_action[uid] += BOT_ATTACK_RECOVERY
        game_engine.use_card(room, uid, slot, now)
        payload = {"user_id": uid, "room_id": str(room.room_id), "card_id": cid}
        events.append((None, {"type": "card_used", **payload, "hand_index": slot}))
        if moving:
            bot.position = target
            tiles = movement.paint_path(room, uid, area, map_data, now, cid)
            events.append((None, {"type": "player_moved", **payload, "x": target[0], "y": target[1], "path": area}))
        else:
            tiles = attacks.resolve_attack(room, uid, cid, area, map_data, now)
            damage = cards.CARD_RULES.get(cid, {}).get("damage", 1)
            events.append((None, {"type": "attack_resolved", **payload, "target_x": target[0], "target_y": target[1], "affected_tiles": area}))
            hits = attacks.hit_players(room, uid, area, now, damage)
            hits += colorizer.hit_colorizer(room, uid, area, now, damage)
            events.extend((None, hit) for hit in hits)
        if tiles:
            events.append((None, {"type": "tiles_updated", "room_id": str(room.room_id), "tiles": tiles}))
    return events

## 컬러리서 NPC 모듈
## 가장 가까운 생존 플레이어를 직접 구현한 다익스트라로 추적해 따라잡으면 피해를 주고 주변 타일을 자기 색으로 강탈한다.
## 지금은 모든 타일의 이동 비용이 1이라 BFS와 결과가 같지만, 추후 지형별 이동 비용 차등 같은 콘텐츠 확장을 고려해
## (예: 느린 지형, 빠른 지형) 처음부터 가중치 그래프를 다룰 수 있는 다익스트라를 채택했다. 힙은 표준 라이브러리
## heapq를 쓰고, 최단경로 탐색 로직 자체(거리 갱신·역추적)는 직접 구현한다.

from random import choice

from app.algorithms.npc_dijkstra import nearest_route

from app import event_log, game_engine
from app.game_room import (
    COLORIZER_CATCH_DAMAGE,
    COLORIZER_CLEAR_RADIUS,
    COLORIZER_INVINCIBLE_SECONDS,
    COLORIZER_MAX_HP,
    COLORIZER_MOVE_INTERVAL_SECONDS,
    COLORIZER_OWNER_ID,
    COLORIZER_SPAWN_INTERVAL_SECONDS,
    COLORIZER_STEAL_RADIUS,
    MAX_HP,
    ColorizerState,
    GameRoom,
)

def _paint(room: GameRoom, map_data: dict, x: int, y: int) -> dict | None:
    if map_data["tiles"][y][x] != "NORMAL":
        return None
    owner = room.tile_owners[y][x]
    if owner == COLORIZER_OWNER_ID:
        return None
    room.tile_owners[y][x] = COLORIZER_OWNER_ID
    if owner is not None and owner in room.tile_counts:
        room.tile_counts[owner] -= 1
    event_log.log_event(room.room_id, "tile_painted", {
        "user_id": COLORIZER_OWNER_ID, "x": x, "y": y, "previous_owner": owner, "new_owner": COLORIZER_OWNER_ID,
    })
    return {"x": x, "y": y, "previous_owner": owner, "new_owner": COLORIZER_OWNER_ID}


def _paint_area(room: GameRoom, map_data: dict, cx: int, cy: int, radius: int) -> list[dict]:
    changed = []
    for y in range(max(0, cy - radius), min(map_data["height"], cy + radius + 1)):
        for x in range(max(0, cx - radius), min(map_data["width"], cx + radius + 1)):
            tile = _paint(room, map_data, x, y)
            if tile:
                changed.append(tile)
    return changed


MAX_COLORIZERS = 2
COLORIZER_APPEARANCES = ("character_01", "character_02", "character_03", "character_04")


def _spawn(room: GameRoom, map_data: dict, t: float) -> list[tuple[int | None, dict]]:
    if len(room.colorizers) >= MAX_COLORIZERS:
        return []
    center = (map_data["width"] // 2, map_data["height"] // 2)
    occupied = {npc.position for npc in room.colorizers.values()}
    candidates = [(x, y) for y, row in enumerate(map_data["tiles"]) for x, tile in enumerate(row)
                  if tile == "NORMAL" and (x, y) not in occupied]
    if not candidates:
        return []
    x, y = min(candidates, key=lambda point: abs(point[0] - center[0]) + abs(point[1] - center[1]))
    npc_id = room.next_colorizer_id
    room.next_colorizer_id += 1
    npc = ColorizerState(position=(x, y), spawned_t=t, last_move_t=t,
                         appearance=choice(COLORIZER_APPEARANCES))
    room.colorizers[npc_id] = npc
    payload = {"npc": "colorizer", "npc_id": npc_id, "x": x, "y": y, "appearance": npc.appearance}
    event_log.log_event(room.room_id, "npc_spawned", payload)
    return [(None, {"type": "npc_spawned", "room_id": str(room.room_id), **payload,
                    "hp": npc.hp, "max_hp": COLORIZER_MAX_HP})]


def _activate(room: GameRoom, map_data: dict, npc_id: int, npc: ColorizerState) -> list[tuple[int | None, dict]]:
    npc.activated = True
    cx, cy = npc.position
    changed = []
    for y in range(max(0, cy - COLORIZER_CLEAR_RADIUS), min(map_data["height"], cy + COLORIZER_CLEAR_RADIUS + 1)):
        for x in range(max(0, cx - COLORIZER_CLEAR_RADIUS), min(map_data["width"], cx + COLORIZER_CLEAR_RADIUS + 1)):
            owner = room.tile_owners[y][x]
            if map_data["tiles"][y][x] != "NORMAL" or owner is None:
                continue
            room.tile_owners[y][x] = None
            if owner in room.tile_counts:
                room.tile_counts[owner] -= 1
            event_log.log_event(room.room_id, "tile_cleared", {
                "user_id": COLORIZER_OWNER_ID, "x": x, "y": y, "previous_owner": owner, "new_owner": None,
            })
            changed.append({"x": x, "y": y, "previous_owner": owner, "new_owner": None})
    event_log.log_event(room.room_id, "npc_activated", {"npc": "colorizer", "npc_id": npc_id, "x": cx, "y": cy})
    events = [(None, {"type": "npc_activated", "room_id": str(room.room_id), "npc": "colorizer", "npc_id": npc_id, "x": cx, "y": cy})]
    if changed:
        events.append((None, {"type": "tiles_updated", "room_id": str(room.room_id), "tiles": changed}))
    return events


def _catch(room: GameRoom, map_data: dict, npc_id: int, player, now: float) -> list[tuple[int | None, dict]]:
    player.hp = max(0, player.hp - COLORIZER_CATCH_DAMAGE)
    damaged = {
        "type": "player_damaged", "room_id": str(room.room_id), "user_id": player.user_id,
        "attacker_id": COLORIZER_OWNER_ID, "npc_id": npc_id, "hp": player.hp, "max_hp": MAX_HP,
    }
    event_log.log_event(room.room_id, "player_damaged", {k: v for k, v in damaged.items() if k not in ("type", "room_id")})
    events: list[tuple[int | None, dict]] = [(None, damaged)]
    if player.hp == 0:
        player.knocked_out_at = now
        player.alive = False
        player.deaths += 1
        knocked = {
            "type": "player_knocked_out", "room_id": str(room.room_id), "user_id": player.user_id,
            "attacker_id": COLORIZER_OWNER_ID, "respawn_remaining_seconds": game_engine.RESPAWN_SECONDS,
        }
        event_log.log_event(room.room_id, "player_knocked_out", {k: v for k, v in knocked.items() if k not in ("type", "room_id")})
        events.append((None, knocked))
    changed = _paint_area(room, map_data, *player.position, COLORIZER_STEAL_RADIUS)
    if changed:
        events.append((None, {"type": "tiles_updated", "room_id": str(room.room_id), "tiles": changed}))
    return events


def _move_and_chase(room: GameRoom, map_data: dict, npc_id: int, npc: ColorizerState, t: float, now: float) -> list[tuple[int | None, dict]]:
    npc.last_move_t = t
    events: list[tuple[int | None, dict]] = []
    players = [room.players[uid] for uid in room.player_order
               if room.players[uid].alive and room.players[uid].knocked_out_at is None]
    occupied = {other.position for other in room.colorizers.values() if other is not npc}
    navigation = map_data
    if occupied:
        tiles = [row[:] for row in map_data["tiles"]]
        for x, y in occupied:
            tiles[y][x] = "BLOCKED"
        navigation = {**map_data, "tiles": tiles}
    goal, step = nearest_route(navigation, npc.position, [p.position for p in players])
    target = next((p for p in players if p.position == goal), None)
    if target is None:
        return events
    def adjacent():
        return sum(abs(a - b) for a, b in zip(npc.position, target.position)) <= 1

    if step is not None and not adjacent():
        npc.position = step
        events.append((None, {"type": "npc_moved", "room_id": str(room.room_id), "npc": "colorizer", "npc_id": npc_id, "x": step[0], "y": step[1]}))
        tile = _paint(room, map_data, *step)
        if tile:
            events.append((None, {"type": "tiles_updated", "room_id": str(room.room_id), "tiles": [tile]}))
    if adjacent() and t >= npc.next_attack_t:
        npc.next_attack_t = t + 4
        events.extend(_catch(room, map_data, npc_id, target, now))
    return events


def step(room: GameRoom, map_data: dict | None, now: float) -> list[tuple[int | None, dict]]:
    """game_engine.advance()의 매 틱에서 호출된다. 맵 정보가 없으면 아무 것도 하지 않는다."""
    if map_data is None or not game_engine.is_active(room, now):
        return []
    t = game_engine.game_time(room, now)

    events = []
    if t >= room.colorizer_next_spawn_t:
        room.colorizer_next_spawn_t = (int(t // COLORIZER_SPAWN_INTERVAL_SECONDS) + 1) * COLORIZER_SPAWN_INTERVAL_SECONDS
        events.extend(_spawn(room, map_data, t))
    for npc_id, npc in room.colorizers.items():
        if not npc.activated:
            if t - npc.spawned_t >= COLORIZER_INVINCIBLE_SECONDS:
                events.extend(_activate(room, map_data, npc_id, npc))
        elif t - npc.last_move_t >= COLORIZER_MOVE_INTERVAL_SECONDS:
            events.extend(_move_and_chase(room, map_data, npc_id, npc, t, now))
    return events


def hit_colorizer(room: GameRoom, attacker_id: int, area: list[tuple[int, int]], now: float, damage: int = 1) -> list[dict]:
    targets = set(area)
    messages = []
    for npc_id, npc in list(room.colorizers.items()):
        if damage <= 0 or not npc.activated or npc.position not in targets:
            continue
        npc.hp = max(0, npc.hp - damage)
        payload = {"room_id": str(room.room_id), "npc": "colorizer", "npc_id": npc_id, "attacker_id": attacker_id}
        damaged = {"type": "npc_damaged", **payload, "hp": npc.hp, "max_hp": COLORIZER_MAX_HP}
        event_log.log_event(room.room_id, "npc_damaged", {"npc_id": npc_id, "attacker_id": attacker_id, "hp": npc.hp})
        messages.append(damaged)
        if npc.hp == 0:
            del room.colorizers[npc_id]
            x, y = npc.position
            charge = game_engine.add_ultimate_charge(room.players[attacker_id], 30)
            defeated = {"type": "npc_defeated", **payload, "x": x, "y": y, "attacker_ultimate_charge": charge}
            event_log.log_event(room.room_id, "npc_defeated", {"npc_id": npc_id, "attacker_id": attacker_id, "x": x, "y": y})
            messages.append(defeated)
    return messages


def colorizer_states(room: GameRoom) -> list[dict]:
    return [
        {"npc_id": npc_id, "x": npc.position[0], "y": npc.position[1], "hp": npc.hp,
         "max_hp": COLORIZER_MAX_HP, "invincible": not npc.activated, "appearance": npc.appearance}
        for npc_id, npc in room.colorizers.items()
    ]

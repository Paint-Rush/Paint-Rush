## 플레이어 이동 및 타일 채색 모듈
## 덮어쓰기 제대로 되는지 프론트 개발 후 검증 필요
## pytest는 통과긴한데, ㄹㅇ 인겜에서 될지는 모름(얘도 채색될때 서버쪽에 딜레이생기면 중첩되는식의 버그 가능성잇음)

from app import game_engine
from app.cards import CARD_RULES
from app.algorithms.bfs import DIRECTION, find_path, is_possible
from app.game_room import GameRoom
from app.maps import validate_map
from app.painting import paint_tile


def check_move(
    room: GameRoom, user_id: int, target_x: int, target_y: int, map_data: dict, max_steps: int, now: float, card_id: str | None = None,
) -> list[tuple[int, int]]:
    if type(user_id) is not int or user_id not in room.players:
        raise ValueError("not_in_room")
    if not game_engine.is_active(room, now):
        raise ValueError("game_not_playing")
    player = room.players[user_id]
    if not player.alive:
        raise ValueError("player_dead")
    if player.stunned_until is not None and now < player.stunned_until:
        raise ValueError("player_stunned")
    if type(target_x) is not int or type(target_y) is not int:
        raise ValueError("invalid_target")
    try:
        validate_map(map_data)
    except ValueError:
        raise ValueError("map_unavailable") from None
    if (
        map_data["map_id"] != room.map_id
        or len(room.tile_owners) != map_data["height"]
        or any(len(row) != map_data["width"] for row in room.tile_owners)
    ):
        raise ValueError("map_unavailable")
    if not (0 <= target_x < map_data["width"] and 0 <= target_y < map_data["height"]):
        raise ValueError("invalid_target")
    if player.position == (target_x, target_y):
        raise ValueError("invalid_target")
    dx, dy = abs(target_x - player.position[0]), abs(target_y - player.position[1])
    distance = dx + dy
    rule = CARD_RULES.get(card_id, {})
    shape = rule.get("shape")
    valid = {
        "axis": dx == 0 or dy == 0,
        "diagonal": dx == dy,
        "bend": dx > 0 and dy > 0,
        "edge": distance == max_steps,
        "outer": distance >= max(2, max_steps - 1),
    }
    if distance > max_steps or not valid.get(shape, True):
        raise ValueError("unreachable_target")
    if not is_possible(map_data, target_x, target_y):
        raise ValueError("blocked_target")
    origin = player.position
    target = (target_x, target_y)
    if rule.get("method") == "leap":
        return [origin, target]
    if rule.get("method") == "direct":
        count = max(dx, dy)
        step_x, step_y = (target_x - origin[0]) // count, (target_y - origin[1]) // count
        path = [(origin[0] + i * step_x, origin[1] + i * step_y) for i in range(count + 1)]
        if not all(is_possible(map_data, *point) for point in path[1:]):
            raise ValueError("unreachable_target")
        return path
    path = find_path(map_data, origin, target, max_steps)
    if path is None or len(path) - 1 > max_steps:
        raise ValueError("unreachable_target")
    return path


def move_player(
    room: GameRoom, user_id: int, target_x: int, target_y: int, map_data: dict, max_steps: int, now: float, card_id: str | None = None,
) -> list[tuple[int, int]]:
    path = check_move(room, user_id, target_x, target_y, map_data, max_steps, now, card_id)
    room.players[user_id].position = path[-1]
    return path


def paint_candidates(room: GameRoom, path: list[tuple[int, int]], map_data: dict, card_id: str | None = None) -> list[tuple[int, int]]:
    if len(path) < 2:
        return []
    mode = CARD_RULES.get(card_id, {}).get("paint", "trail")
    origin, target = path[0], path[-1]
    points = path[1:]
    if mode in ("stamp", "origin"):
        x, y = target if mode == "stamp" else origin
        points = [target, (x, y), *((x + dx, y + dy) for dx, dy in DIRECTION)]
    elif mode == "ends":
        points = [origin, target]
    elif mode == "landing":
        points = [target]
    elif mode == "departure":
        points = [origin]
    elif mode == "even":
        points = [*path[2::2], target]
    elif mode == "neutral":
        points = [(x, y) for x, y in points if room.tile_owners[y][x] is None]
    return [(x, y) for x, y in dict.fromkeys(points)
            if 0 <= x < map_data["width"] and 0 <= y < map_data["height"] and map_data["tiles"][y][x] == "NORMAL"]


def paint_path(room: GameRoom, user_id: int, path: list[tuple[int, int]], map_data: dict, now: float, card_id: str | None = None) -> list[dict]:
    tiles = []
    for x, y in paint_candidates(room, path, map_data, card_id):
        previous = room.tile_owners[y][x]
        if paint_tile(room, user_id, x, y, map_data, now):
            tiles.append({"x": x, "y": y, "previous_owner": previous, "new_owner": user_id})
    return tiles

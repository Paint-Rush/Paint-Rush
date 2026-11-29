# 캐릭터 궁극기 모듈
# 2026-11-25: 제목 없음.txt 밸런스 기획안 기준 4색 궁극기 구현
# 블루 Waves of the Ocean: 자기중심 8방향 5칸 채색
# 레드 Hero's landing: 자기중심 반지름 3 원 채색
# 그린 God's shield: 동서남북 중 선택한 방향으로 직선 투사, 맞은 적에게 6.5초 스턴 (기획 원문 65초는 오타로 보고 6.5초로 적용 - 사용자 확인)
# 옐로우 Flower Dance: 모든 플레이어의 현재 위치에 폭탄 투하, 낙하 2초 + 착지 후 퓨즈 3초(총 5초) 뒤 폭발, 피해 2 (기획 "일반 궁극기 3피해" 문구보다 옐로우 개별 명세 2를 우선 - 사용자 확인)

from typing import NamedTuple

from app.game_room import GameRoom
from app.maps import validate_map
from app.painting import paint_tile

BLUE_WAVES = "ultimate_01"
RED_LANDING = "ultimate_02"
GREEN_SHIELD = "ultimate_03"
YELLOW_BOMB = "ultimate_04"

DIRECTIONS = {"N": (0, -1), "S": (0, 1), "E": (1, 0), "W": (-1, 0)}


class Ultimate(NamedTuple):
    ultimate_id: str
    shape: str  # "rays8"(블루) | "circle"(레드) | "beam"(그린) | "bomb_all"(옐로우)
    radius: int = 0
    stun_seconds: float = 0.0
    damage: int = 0
    fall_seconds: float = 0.0
    fuse_seconds: float = 0.0


ULTIMATES = {
    ultimate.ultimate_id: ultimate
    for ultimate in [
        Ultimate(BLUE_WAVES, shape="rays8", radius=5),
        Ultimate(RED_LANDING, shape="circle", radius=3),
        Ultimate(GREEN_SHIELD, shape="beam", stun_seconds=6.5),
        Ultimate(YELLOW_BOMB, shape="bomb_all", damage=2, fall_seconds=2.0, fuse_seconds=3.0),
    ]
}


def get_ultimate(ultimate_id: str) -> Ultimate | None:
    return ULTIMATES.get(ultimate_id) if isinstance(ultimate_id, str) else None


def _in_bounds(x: int, y: int, map_data: dict) -> bool:
    return 0 <= x < map_data["width"] and 0 <= y < map_data["height"]


def _rays8_area(position: tuple[int, int], radius: int, map_data: dict) -> list[tuple[int, int]]:
    x0, y0 = position
    cells = []
    for dx in (-1, 0, 1):
        for dy in (-1, 0, 1):
            if dx == 0 and dy == 0:
                continue
            for step in range(1, radius + 1):
                x, y = x0 + dx * step, y0 + dy * step
                if not _in_bounds(x, y, map_data):
                    break
                cells.append((x, y))
    return cells


def _circle_area(position: tuple[int, int], radius: int, map_data: dict) -> list[tuple[int, int]]:
    x0, y0 = position
    cells = []
    for y in range(max(0, y0 - radius), min(map_data["height"], y0 + radius + 1)):
        for x in range(max(0, x0 - radius), min(map_data["width"], x0 + radius + 1)):
            if (x - x0) ** 2 + (y - y0) ** 2 <= radius * radius:
                cells.append((x, y))
    return cells


def _beam_area(position: tuple[int, int], direction: str, map_data: dict) -> list[tuple[int, int]]:
    dx, dy = DIRECTIONS[direction]
    x, y = position
    cells = []
    while True:
        x, y = x + dx, y + dy
        if not _in_bounds(x, y, map_data):
            break
        cells.append((x, y))
    return cells


def check_ultimate(
    room: GameRoom, user_id: int, ultimate_id: str, target_x, target_y, map_data: dict | None,
    direction: str | None = None,
) -> tuple[tuple[int, int], list[tuple[int, int]]]:
    ultimate = get_ultimate(ultimate_id)
    if ultimate is None:
        raise ValueError("unknown_ultimate")
    if map_data is None:
        raise ValueError("map_unavailable")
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
    position = room.players[user_id].position
    if ultimate.shape == "rays8":
        return position, _rays8_area(position, ultimate.radius, map_data)
    if ultimate.shape == "circle":
        return position, _circle_area(position, ultimate.radius, map_data)
    if ultimate.shape == "beam":
        if direction not in DIRECTIONS:
            raise ValueError("invalid_ultimate_direction")
        return position, _beam_area(position, direction, map_data)
    if ultimate.shape == "bomb_all":
        return position, [room.players[pid].position for pid in room.player_order]
    raise ValueError("unknown_ultimate")


def resolve_ultimate(
    room: GameRoom, user_id: int, ultimate_id: str, area: list[tuple[int, int]], map_data: dict, now: float,
) -> list[dict]:
    ultimate = get_ultimate(ultimate_id)
    if ultimate is None:
        raise ValueError("unknown_ultimate")
    if ultimate.shape not in ("rays8", "circle"):
        return []
    tiles = []
    for x, y in area:
        previous = room.tile_owners[y][x]
        if paint_tile(room, user_id, x, y, map_data, now, charge=False):
            tiles.append({"x": x, "y": y, "previous_owner": previous, "new_owner": user_id})
    return tiles


def apply_stun(
    room: GameRoom, user_id: int, area: list[tuple[int, int]], now: float, stun_seconds: float,
) -> list[dict]:
    targets = set(area)
    messages = []
    for player in map(room.players.get, room.player_order):
        if player.user_id == user_id or not player.alive or player.knocked_out_at is not None:
            continue
        if player.position not in targets:
            continue
        player.stunned_until = now + stun_seconds
        messages.append({
            "type": "player_stunned",
            "room_id": str(room.room_id),
            "user_id": player.user_id,
            "attacker_id": user_id,
            "stun_seconds": stun_seconds,
        })
    return messages


def arm_bomb(
    room: GameRoom, user_id: int, positions: list[tuple[int, int]], now: float, ultimate: Ultimate,
) -> dict:
    detonate_at = now + ultimate.fall_seconds + ultimate.fuse_seconds
    room.pending_bombs.append({
        "user_id": user_id,
        "positions": list(positions),
        "damage": ultimate.damage,
        "detonate_at": detonate_at,
    })
    return {
        "type": "ultimate_bomb_armed",
        "room_id": str(room.room_id),
        "user_id": user_id,
        "positions": [list(point) for point in positions],
        "detonate_in_seconds": ultimate.fall_seconds + ultimate.fuse_seconds,
    }

def execute(
    room: GameRoom, user_id: int, map_data: dict | None, now: float, *,
    target_x=None, target_y=None, direction=None,
) -> list[dict]:
    from app import event_log, game_engine

    character = game_engine.check_ultimate(room, user_id, now)
    ultimate = ULTIMATES[character.ultimate_id]
    target, area = check_ultimate(room, user_id, ultimate.ultimate_id, target_x, target_y, map_data, direction)
    tiles = resolve_ultimate(room, user_id, ultimate.ultimate_id, area, map_data, now)
    game_engine.use_ultimate(room, user_id, now)
    room_id = str(room.room_id)
    messages = [{
        "type": "ultimate_activated", "room_id": room_id, "user_id": user_id,
        "character_id": character.character_id, "ultimate_id": ultimate.ultimate_id,
        "target_x": target[0], "target_y": target[1], "affected_tiles": [list(point) for point in area],
        "changed_tiles": [[tile["x"], tile["y"]] for tile in tiles],
    }]
    event_log.log_event(room.room_id, "ultimate_activated", {
        "user_id": user_id, "character_id": character.character_id, "ultimate_id": ultimate.ultimate_id,
    })
    if tiles:
        messages.append({"type": "tiles_updated", "room_id": room_id, "tiles": tiles})
    extra = apply_stun(room, user_id, area, now, ultimate.stun_seconds) if ultimate.shape == "beam" else (
        [arm_bomb(room, user_id, area, now, ultimate)] if ultimate.shape == "bomb_all" else []
    )
    for message in extra:
        event_log.log_event(room.room_id, message["type"], {
            key: value for key, value in message.items() if key not in ("type", "room_id")
        })
    return messages + extra

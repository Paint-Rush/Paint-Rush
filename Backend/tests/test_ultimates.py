import re
from pathlib import Path

import pytest

from app import ultimates, websocket
from app.characters import CHARACTERS
from app.game_engine import check_ultimate as check_ready
from app.game_room import RoomStatus
from app.ultimates import check_ultimate, resolve_ultimate
from tests.test_action_events import collect_until, read_log, start_game, sync, users
from tests.test_attacks import own
from tests.test_characters import playing_room, snapshot
from tests.test_game_engine import client, now
from tests.test_movement import grid
from tests.test_movement_painting import owned
from tests.test_websocket import WS_URL, auth, clear_state, join_and_match, wait_until

pytestmark = pytest.mark.usefixtures("default_map")


@pytest.fixture(autouse=True)
def clear_rooms():
    clear_state()
    yield
    clear_state()


def rays8(x, y, radius=5, width=20, height=20):
    cells = []
    for dx in (-1, 0, 1):
        for dy in (-1, 0, 1):
            if dx == 0 and dy == 0:
                continue
            for step in range(1, radius + 1):
                nx, ny = x + dx * step, y + dy * step
                if not (0 <= nx < width and 0 <= ny < height):
                    break
                cells.append((nx, ny))
    return cells


def circle(x, y, radius=3, width=20, height=20):
    return [
        (cx, cy)
        for cy in range(max(0, y - radius), min(height, y + radius + 1))
        for cx in range(max(0, x - radius), min(width, x + radius + 1))
        if (cx - x) ** 2 + (cy - y) ** 2 <= radius * radius
    ]


def beam(x, y, direction, width=20, height=20):
    dx, dy = {"N": (0, -1), "S": (0, 1), "E": (1, 0), "W": (-1, 0)}[direction]
    cells = []
    nx, ny = x, y
    while True:
        nx, ny = nx + dx, ny + dy
        if not (0 <= nx < width and 0 <= ny < height):
            break
        cells.append((nx, ny))
    return cells


def cast(room, user_id=1, target=(None, None), map_data=None, direction=None):
    map_data = map_data or grid()
    character = check_ready(room, user_id, 10)
    center, area = check_ultimate(room, user_id, character.ultimate_id, *target, map_data, direction)
    return center, area, resolve_ultimate(room, user_id, character.ultimate_id, area, map_data, 10)


def waves_room():
    room = playing_room(character_ids={1: "character_01"})
    room.players[1].position = (5, 5)
    return room


def landing_room():
    room = playing_room(character_ids={1: "character_02"})
    room.players[1].position = (5, 5)
    return room


def shield_room():
    room = playing_room(character_ids={1: "character_03"})
    room.players[1].position = (5, 5)
    return room


def bomb_room():
    room = playing_room(character_ids={1: "character_04"})
    room.players[1].position = (5, 5)
    return room


def test_blue_waves_paints_8_rays_around_self():
    room = waves_room()
    own(room, 2, (5, 6), (5, 7))
    map_data = grid(blocked=[(5, 8)], glass=[(8, 8)])
    center, area, tiles = cast(room, target=(9, 9), map_data=map_data)
    expected = rays8(5, 5)
    assert center == (5, 5) and sorted(area) == sorted(expected)
    changed = {(t["x"], t["y"]): t["previous_owner"] for t in tiles}
    assert changed[(5, 6)] == 2 and changed[(5, 7)] == 2
    assert (8, 8) not in changed  # glass는 칠해지지 않음
    assert all(t["new_owner"] == 1 for t in tiles)
    assert room.tile_counts == owned(room)


def test_blue_waves_clips_at_map_edge():
    room = waves_room()
    room.players[1].position = (0, 0)
    center, area, tiles = cast(room)
    expected = rays8(0, 0)
    assert center == (0, 0) and sorted(area) == sorted(expected)
    assert len(area) == 15  # 모서리에서는 동/남/대각선 3방향만 맵 안에 남고, 각 방향 5칸씩
    assert len(tiles) == 15


def test_red_landing_paints_radius_3_circle_around_self():
    room = landing_room()
    own(room, 2, (6, 5), (5, 7))
    map_data = grid(glass=[(8, 5)])
    center, area, tiles = cast(room, target=(9, 9), map_data=map_data)
    expected = circle(5, 5)
    assert center == (5, 5) and sorted(area) == sorted(expected)
    changed = {(t["x"], t["y"]): t["previous_owner"] for t in tiles}
    assert changed[(6, 5)] == 2 and changed[(5, 7)] == 2
    assert (8, 5) not in changed
    assert all(t["new_owner"] == 1 for t in tiles)


def test_red_landing_clips_at_map_edge():
    room = landing_room()
    room.players[1].position = (19, 19)
    center, area, tiles = cast(room)
    expected = circle(19, 19)
    assert center == (19, 19) and sorted(area) == sorted(expected)
    assert len(tiles) == len(expected)


def test_green_shield_requires_a_cardinal_direction():
    room = shield_room()
    with pytest.raises(ValueError, match="invalid_ultimate_direction"):
        check_ultimate(room, 1, "ultimate_03", None, None, grid())
    with pytest.raises(ValueError, match="invalid_ultimate_direction"):
        check_ultimate(room, 1, "ultimate_03", None, None, grid(), "NE")
    center, area = check_ultimate(room, 1, "ultimate_03", None, None, grid(), "S")
    assert center == (5, 5) and area == beam(5, 5, "S")


def test_green_shield_stuns_enemies_on_the_beam_but_not_the_caster():
    room = shield_room()
    room.players[2].position = (5, 9)
    _, area = check_ultimate(room, 1, "ultimate_03", None, None, grid(), "S")
    tiles = resolve_ultimate(room, 1, "ultimate_03", area, grid(), 10)
    assert tiles == []  # 채색이 아니라 스턴이므로 타일 변화는 없다
    messages = ultimates.apply_stun(room, 1, area, 10, ultimates.get_ultimate("ultimate_03").stun_seconds)
    assert messages == [{
        "type": "player_stunned", "room_id": str(room.room_id), "user_id": 2, "attacker_id": 1, "stun_seconds": 6.5,
    }]
    assert room.players[2].stunned_until == 16.5
    assert room.players[1].stunned_until is None


def test_green_shield_misses_enemies_off_the_beam():
    room = shield_room()
    room.players[2].position = (6, 9)  # 남쪽 빔(x=5) 경로 밖
    _, area = check_ultimate(room, 1, "ultimate_03", None, None, grid(), "S")
    messages = ultimates.apply_stun(room, 1, area, 10, 6.5)
    assert messages == []
    assert room.players[2].stunned_until is None


def test_yellow_bomb_arms_at_every_players_position_and_detonates_later():
    room = bomb_room()
    room.players[1].position = (2, 2)
    room.players[2].position = (10, 10)
    center, area = check_ultimate(room, 1, "ultimate_04", None, None, grid())
    assert center == (2, 2) and sorted(area) == [(2, 2), (10, 10)]
    tiles = resolve_ultimate(room, 1, "ultimate_04", area, grid(), 10)
    assert tiles == []
    ultimate = ultimates.get_ultimate("ultimate_04")
    armed = ultimates.arm_bomb(room, 1, area, 10, ultimate)
    assert armed == {
        "type": "ultimate_bomb_armed", "room_id": str(room.room_id), "user_id": 1,
        "positions": [[2, 2], [10, 10]], "detonate_in_seconds": 5.0,
    }
    assert room.pending_bombs == [{"user_id": 1, "positions": [(2, 2), (10, 10)], "damage": 2, "detonate_at": 15.0}]

    from app import game_engine
    assert game_engine.detonate_bombs(room, 14.9) == []
    assert room.players[2].hp == 3
    events = game_engine.detonate_bombs(room, 15.0)
    assert room.players[2].hp == 1  # 2의 피해
    assert room.players[1].hp == 3  # 시전자 자신은 hit_players에서 제외됨
    assert room.pending_bombs == []
    kinds = [event["type"] for _, event in events]
    assert kinds == ["ultimate_bomb_exploded", "player_damaged"]


def test_ultimate_rejects_missing_map():
    room = waves_room()
    with pytest.raises(ValueError, match="map_unavailable"):
        check_ultimate(room, 1, "ultimate_01", None, None, None)
    with pytest.raises(ValueError, match="map_unavailable"):
        check_ultimate(room, 1, "ultimate_01", None, None, grid() | {"map_id": "other"})


def test_ultimate_rejected_when_knocked_out():
    room = waves_room()
    room.players[1].knocked_out_at = 5
    room.players[1].alive = False
    with pytest.raises(ValueError, match="player_knocked_out"):
        check_ready(room, 1, 10)
    assert room.players[1].ultimate_used is False


def test_ultimate_rejected_when_stunned():
    room = waves_room()
    room.players[1].stunned_until = 20
    with pytest.raises(ValueError, match="player_stunned"):
        check_ready(room, 1, 10)
    assert room.players[1].ultimate_used is False


def start_ultimate(ws1, ws2, users, now, character_id):
    room = start_game(ws1, ws2, users, now)
    with websocket.state_lock:
        room.players[users[0]].character_id = character_id
        room.players[users[0]].ultimate_charge = 100
        room.players[users[0]].position = (5, 5)
    return room


@pytest.mark.usefixtures("immediate_matchmaking")
def test_blue_waves_over_websocket(client, users, now):
    with client.websocket_connect(WS_URL) as ws1, client.websocket_connect(WS_URL) as ws2:
        room = start_ultimate(ws1, ws2, users, now, "character_01")
        a, b = users[0], users[1]
        with websocket.state_lock:
            own(room, b, (5, 6))
        before = snapshot(room, a)[:5]
        expected_area = rays8(5, 5)
        ws1.send_json({"type": "ultimate_use"})
        for ws in (ws1, ws2):
            activated, painted = collect_until(ws, "tiles_updated")
            assert activated["type"] == "ultimate_activated"
            assert activated["room_id"] == str(room.room_id) and activated["user_id"] == a
            assert activated["character_id"] == "character_01" and activated["ultimate_id"] == "ultimate_01"
            assert [activated["target_x"], activated["target_y"]] == [5, 5]
            assert sorted(map(tuple, activated["affected_tiles"])) == sorted(expected_area)
            assert sorted(map(tuple, activated["changed_tiles"])) == sorted(expected_area)
            assert painted["room_id"] == str(room.room_id) and len(painted["tiles"]) == len(expected_area)
            assert {"x": 5, "y": 6, "previous_owner": b, "new_owner": a} in painted["tiles"]
        assert room.players[a].ultimate_used is True
        assert snapshot(room, a)[:5] == before
        assert room.tile_counts == owned(room) == {a: len(expected_area), b: 0}
        assert sync(ws2) == []

        ws1.send_json({"type": "room_state"})
        state = collect_until(ws1, "room_state")[-1]
        me = next(p for p in state["players"] if p["user_id"] == a)
        assert state["my_ultimate_used"] is True and me["tile_count"] == len(expected_area) and me["position"] == [5, 5]

        ws1.send_json({"type": "ultimate_use"})
        assert collect_until(ws1, "error")[-1]["code"] == "ultimate_not_charged"
        assert sync(ws2) == []
    log = read_log(room)
    assert [r["data"] for r in log if r["type"] == "ultimate_activated"] == [
        {"user_id": a, "character_id": "character_01", "ultimate_id": "ultimate_01"},
    ]
    assert sum(r["type"] == "tile_painted" for r in log) == len(expected_area)


@pytest.mark.usefixtures("immediate_matchmaking")
def test_green_shield_over_websocket_requires_direction(client, users, now):
    with client.websocket_connect(WS_URL) as ws1, client.websocket_connect(WS_URL) as ws2:
        room = start_ultimate(ws1, ws2, users, now, "character_03")
        a, b = users[0], users[1]
        with websocket.state_lock:
            room.players[b].position = (5, 9)
        ws1.send_json({"type": "ultimate_use"})
        assert collect_until(ws1, "error")[-1]["code"] == "invalid_ultimate_direction"
        assert room.players[a].ultimate_used is False
        assert sync(ws2) == []

        ws1.send_json({"type": "ultimate_use", "direction": "S"})
        for ws in (ws1, ws2):
            activated, stunned = collect_until(ws, "player_stunned")
            assert activated["type"] == "ultimate_activated" and activated["ultimate_id"] == "ultimate_03"
            assert sorted(map(tuple, activated["affected_tiles"])) == sorted(beam(5, 5, "S"))
            assert activated["changed_tiles"] == []
            assert stunned == {
                "type": "player_stunned", "room_id": str(room.room_id), "user_id": b, "attacker_id": a, "stun_seconds": 6.5,
            }
        assert room.players[b].stunned_until is not None
        assert room.players[a].ultimate_used is True
        ws2.send_json({"type": "room_state"})
        assert collect_until(ws2, "room_state")[-1]["my_ultimate_used"] is False


@pytest.mark.usefixtures("immediate_matchmaking")
def test_yellow_bomb_over_websocket_then_detonates_on_a_timer(client, users, now):
    with client.websocket_connect(WS_URL) as ws1, client.websocket_connect(WS_URL) as ws2:
        room = start_ultimate(ws1, ws2, users, now, "character_04")
        a, b = users[0], users[1]
        with websocket.state_lock:
            room.players[b].position = (9, 9)
        ws1.send_json({"type": "ultimate_use"})
        for ws in (ws1, ws2):
            activated, armed = collect_until(ws, "ultimate_bomb_armed")
            assert activated["type"] == "ultimate_activated" and activated["ultimate_id"] == "ultimate_04"
            assert activated["changed_tiles"] == []
            assert armed == {
                "type": "ultimate_bomb_armed", "room_id": str(room.room_id), "user_id": a,
                "positions": [[5, 5], [9, 9]], "detonate_in_seconds": 5.0,
            }
        assert room.players[a].ultimate_used is True

        now[0] = 15 + 5
        for ws in (ws1, ws2):
            messages = collect_until(ws, "player_damaged")
            exploded = next(m for m in messages if m["type"] == "ultimate_bomb_exploded")
            damaged = next(m for m in messages if m["type"] == "player_damaged")
            assert exploded == {
                "type": "ultimate_bomb_exploded", "room_id": str(room.room_id), "user_id": a,
                "positions": [[5, 5], [9, 9]],
            }
            assert damaged == {
                "type": "player_damaged", "room_id": str(room.room_id), "user_id": b,
                "attacker_id": a, "hp": 1, "max_hp": 3,
            }
        assert room.players[b].hp == 1
        assert room.players[a].hp == 3
        assert room.pending_bombs == []


def test_ultimate_registry_lists_existing_ultimates():
    assert list(ultimates.ULTIMATES) == ["ultimate_01", "ultimate_02", "ultimate_03", "ultimate_04"]
    assert ultimates.ULTIMATES["ultimate_01"] == ultimates.Ultimate("ultimate_01", shape="rays8", radius=5)
    assert ultimates.ULTIMATES["ultimate_02"] == ultimates.Ultimate("ultimate_02", shape="circle", radius=3)
    assert ultimates.ULTIMATES["ultimate_03"] == ultimates.Ultimate("ultimate_03", shape="beam", stun_seconds=6.5)
    assert ultimates.ULTIMATES["ultimate_04"] == ultimates.Ultimate(
        "ultimate_04", shape="bomb_all", damage=2, fall_seconds=2.0, fuse_seconds=3.0,
    )
    assert all(key == u.ultimate_id for key, u in ultimates.ULTIMATES.items())
    assert {c.ultimate_id for c in CHARACTERS.values()} <= set(ultimates.ULTIMATES)


@pytest.mark.parametrize("ultimate_id", ["ultimate_05", "", None, 1, ["ultimate_01"]])
def test_unregistered_ultimate_rejected(ultimate_id):
    room = waves_room()
    assert ultimates.get_ultimate(ultimate_id) is None
    with pytest.raises(ValueError, match="unknown_ultimate"):
        check_ultimate(room, 1, ultimate_id, None, None, grid())
    with pytest.raises(ValueError, match="unknown_ultimate"):
        resolve_ultimate(room, 1, ultimate_id, [(5, 5)], grid(), 10)
    assert room.tile_owners[5][5] is None and room.players[1].ultimate_used is False


@pytest.mark.parametrize("origin", [(0, 0), (19, 19), (0, 19), (19, 0), (5, 5), (10, 19)])
def test_rays8_and_circle_clip_at_every_corner_and_edge(origin):
    map_data = grid()
    room = waves_room()
    room.players[1].position = origin
    center, area = check_ultimate(room, 1, "ultimate_01", None, None, map_data)
    assert center == origin and sorted(area) == sorted(rays8(*origin))
    room.players[1].character_id = "character_02"
    center, area = check_ultimate(room, 1, "ultimate_02", None, None, map_data)
    assert center == origin and sorted(area) == sorted(circle(*origin))


def test_frontend_registry_matches_backend():
    source = (Path(__file__).resolve().parents[2] / "Frontend" / "src" / "game" / "roomView.ts").read_text(encoding="utf-8")
    constants = dict(re.findall(r"export const (\w+) = '([^']+)';", source))
    entries = re.findall(
        r"\[(\w+)\]: \{ shape: '(\w+)'(?:, radius: (\d+))?(?:, stunSeconds: ([\d.]+))?"
        r"(?:, damage: (\d+))?(?:, fallSeconds: (\d+))?(?:, fuseSeconds: (\d+))? \},",
        source,
    )
    frontend = {}
    for name, shape, radius, stun, damage, fall, fuse in entries:
        ultimate_id = constants[name]
        frontend[ultimate_id] = ultimates.Ultimate(
            ultimate_id, shape,
            int(radius) if radius else 0,
            float(stun) if stun else 0.0,
            int(damage) if damage else 0,
            float(fall) if fall else 0.0,
            float(fuse) if fuse else 0.0,
        )
    assert frontend == ultimates.ULTIMATES

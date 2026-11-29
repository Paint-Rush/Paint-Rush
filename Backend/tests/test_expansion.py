import json
from pathlib import Path
import pytest
from app import cards, attacks, game_engine, ultimates, movement
from app.painting import paint_tile
from tests.test_movement import room_at, grid
from tests.test_websocket import clear_state

@pytest.fixture(autouse=True)
def isolated_rooms():
    clear_state()
    yield
    clear_state()

def test_catalog_has_130_distinct_cards_and_shared_preview_data():
    assert len(cards.CARDS)==130
    assert len(set(cards.DEFAULT_DECK))==6
    frontend=Path(__file__).parents[2]/'Frontend/src/game/cardCatalog.json'
    assert json.loads(frontend.read_text(encoding='utf-8'))==list(cards.CARD_RULES.values())
    signatures={(tuple(sorted(map(tuple,r['offsets']))),r['damage'],r['range']) for r in cards.CARD_RULES.values() if r['type']=='ATTACK'}
    assert len(signatures)==96
    assert cards.MOVE_STEPS['move_jump']>cards.MOVE_STEPS['move_dash']

@pytest.mark.parametrize('cid',[cid for cid in cards.CARD_RULES if cid in attacks.ATTACK_RANGE])
def test_new_cards_validate_bounds_and_apply_real_effects(cid):
    room=room_at();data=grid();rule=cards.CARD_RULES[cid]
    area=attacks.check_attack(room,1,cid,6,5,data,10)
    assert area and len(area)==len(set(area))
    for x,y in area: room.tile_owners[y][x]=2;room.tile_counts[2]+=1
    changed=attacks.resolve_attack(room,1,cid,area,data,10)
    assert changed and all(room.tile_owners[y][x]==1 for x,y in area)
    assert rule['tile_mode']=='paint' and rule['damage'] in (1, 2)
    assert 3 <= cards.card_cost(cid) <= 10
    with pytest.raises(ValueError,match='attack_out_of_range'):attacks.check_attack(room,1,cid,19,19,data,10)
    room.players[1].position=(0,0)
    assert all(0<=x<20 and 0<=y<20 for x,y in attacks.check_attack(room,1,cid,0,0,data,10))

@pytest.mark.parametrize("cid", [cid for cid in cards.CARD_RULES if cid in cards.MOVE_STEPS])
def test_movement_catalog_targets_and_paints_actual_path(cid):
    room, data = room_at(), grid()
    rule = cards.CARD_RULES[cid]
    steps = cards.MOVE_STEPS[cid]
    x, y = room.players[1].position
    samples = {"diagonal": (steps // 2, steps // 2), "bend": (steps - 1, 1)}
    dx, dy = samples.get(rule["shape"], (steps, 0))
    path = movement.check_move(room, 1, x + dx, y + dy, data, steps, 10, cid)
    assert path[0] == (x, y) and path[-1] == (x + dx, y + dy)
    expected_steps = 1 if rule["method"] == "leap" else max(dx, dy) if rule["method"] == "direct" else steps
    assert len(path) == expected_steps + 1
    counts = {"landing": 1, "departure": 1, "ends": 2, "even": (expected_steps + 1) // 2, "stamp": 5, "origin": 6}
    changed = movement.paint_path(room, 1, path, data, 10, cid)
    assert len(changed) == counts.get(rule["paint"], expected_steps)
    assert all(room.tile_owners[tile["y"]][tile["x"]] == 1 for tile in changed)
    assert cid not in attacks.ATTACK_RANGE
    if rule["shape"] != "any":
        invalid = (1,1) if rule["shape"] == "axis" else (1,0)
        with pytest.raises(ValueError, match="unreachable_target"):
            movement.check_move(room, 1, x + invalid[0], y + invalid[1], data, steps, 10, cid)


def test_leap_crosses_barriers_but_straight_dash_only_uses_open_tiles():
    room = room_at()
    data = grid(blocked=[(6, 5)])
    with pytest.raises(ValueError, match="unreachable_target"):
        movement.check_move(room, 1, 7, 5, data, 3, 10, "move_rail_1")
    path = movement.check_move(room, 1, 7, 5, data, 2, 10, "move_stride_1")
    assert path == [(5, 5), (7, 5)]
    assert movement.paint_candidates(room, path, data, "move_stride_1") == [(7, 5)]
    with pytest.raises(ValueError, match="blocked_target"):
        movement.check_move(room, 1, 6, 5, data, 2, 10, "move_rail_4")


def test_neutral_trail_preserves_enemy_ink_and_filters_glass():
    room = room_at()
    data = grid(glass=[(7, 5)])
    room.tile_owners[5][6] = 2
    room.tile_counts[2] = 1
    path = movement.check_move(room, 1, 8, 5, data, 3, 10, "move_flow_2")
    changed = movement.paint_path(room, 1, path, data, 10, "move_flow_2")
    assert [(tile["x"], tile["y"]) for tile in changed] == [(8, 5)]
    assert room.tile_owners[5][6] == 2


def test_ultimate_charge_unique_tiles_reset_recharge_and_preserve_on_respawn():
    room=room_at();data=grid();p=room.players[1]
    with pytest.raises(ValueError,match='ultimate_not_charged'):game_engine.check_ultimate(room,1,10)
    for y in range(3):
        for x in range(20):paint_tile(room,1,x,y,data,10)
    assert p.ultimate_charge==100
    game_engine.use_ultimate(room,1,10);assert p.ultimate_charge==0
    # Another player can retake a tile, but it never farms charge a second time.
    paint_tile(room,2,0,0,data,10);paint_tile(room,1,0,0,data,10);assert p.ultimate_charge==0
    for y in range(3,6):
        for x in range(20):paint_tile(room,1,x,y,data,10)
    game_engine.use_ultimate(room,1,10);assert p.ultimate_charge==0
    paint_tile(room,1,0,6,data,10);assert p.ultimate_charge==2
    p.knocked_out_at=10;p.alive=False;p.hp=0
    game_engine.respawn(room,p);assert p.ultimate_charge==2

def test_ultimate_paint_cannot_charge_itself():
    room=room_at();p=room.players[1];p.ultimate_charge=100
    ultimates.resolve_ultimate(room,1,'ultimate_01',[(6,5),(7,5)],grid(),10)
    assert p.ultimate_charge==100
    game_engine.use_ultimate(room,1,10);assert p.ultimate_charge==0

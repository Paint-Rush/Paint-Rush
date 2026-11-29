import pytest

from app import attacks, colorizer
from app.solo import advance_bots
from tests.test_movement import grid, room_at
from tests.test_websocket import clear_state


@pytest.fixture(autouse=True)
def isolated_rooms():
    clear_state()
    yield
    clear_state()


def test_knockout_credit_is_capped_and_applied_once():
    room = room_at()
    attacker, victim = room.players[1], room.players[2]
    attacker.ultimate_charge = 60
    victim.hp = 1
    area = [victim.position]
    messages = attacks.hit_players(room, 1, area, 10)
    assert messages[-1]["attacker_ultimate_charge"] == 90
    assert attacks.hit_players(room, 1, area, 10) == []
    assert attacker.ultimate_charge == 90


def test_two_colorizers_never_spawn_on_one_tile_and_defeat_credits_killer():
    room = room_at()
    data = grid()
    first = colorizer._spawn(room, data, 60)[0][1]
    second = colorizer._spawn(room, data, 120)[0][1]
    assert first["npc_id"] != second["npc_id"]
    assert (first["x"], first["y"]) != (second["x"], second["y"])
    assert colorizer._spawn(room, data, 180) == []
    npc = room.colorizers[first["npc_id"]]
    assert colorizer.hit_colorizer(room, 1, [npc.position], 10, 5) == []
    npc.activated = True
    room.players[1].ultimate_charge = 80
    defeat = colorizer.hit_colorizer(room, 1, [npc.position], 10, 5)[-1]
    assert defeat["attacker_ultimate_charge"] == 100
    assert not room.players[1].ultimate_used
    assert list(room.colorizers) == [second["npc_id"]]


def test_solo_bot_spends_cost_and_paints_using_real_card_rules():
    room = room_at()
    bot = room.players[2]
    bot.position = (6, 5)
    bot.cost = 10
    room.bot_next_action[2] = 0
    bot.hand = ["move_dash", "move_jump", "attack_bomb"]
    events = advance_bots(room, grid(), 10)
    assert any(message["type"] == "card_used" for _, message in events)
    assert room.tile_counts[2] > 0
    assert bot.cards_used == 1 and bot.cost < 10


def test_charged_solo_bot_can_cast_ultimate_without_spending_a_card():
    room = room_at()
    bot = room.players[2]
    bot.character_id = "character_02"
    bot.ultimate_charge = 100
    bot.ultimate_used = False
    room.bot_next_action[2] = 0
    events = advance_bots(room, grid(), 10)
    assert events[0][1]["type"] == "ultimate_activated"
    assert events[0][1]["ultimate_id"] == "ultimate_02"
    assert bot.ultimate_charge == 0 and bot.ultimate_used
    assert bot.cards_used == 0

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


def test_colorizer_spawns_every_90_seconds_only_if_none_survives():
    room = room_at()
    data = grid()
    start = room.ready_at + colorizer.game_engine.READY_SECONDS

    assert colorizer.step(room, data, start + 89.9) == []
    first = colorizer.step(room, data, start + 90)[0][1]
    npc = room.colorizers[first["npc_id"]]
    assert colorizer.hit_colorizer(room, 1, [npc.position], start + 90, 5) == []

    colorizer.step(room, data, start + 93)
    events = colorizer.step(room, data, start + 180)
    assert not any(message["type"] == "npc_spawned" for _, message in events)
    assert list(room.colorizers) == [first["npc_id"]]

    room.players[1].ultimate_charge = 80
    defeat = colorizer.hit_colorizer(room, 1, [npc.position], start + 181, 5)[-1]
    assert defeat["attacker_ultimate_charge"] == 100
    assert not room.players[1].ultimate_used
    assert not room.colorizers
    assert colorizer.step(room, data, start + 269.9) == []
    second = next(msg for _, msg in colorizer.step(room, data, start + 270)
                  if msg["type"] == "npc_spawned")
    assert second["npc_id"] != first["npc_id"]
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

## 플레이어블 캐릭터 관련 모듈
## 2026-11-25: 제목 없음.txt 밸런스 기획안 기준 4색 캐릭터로 확정

from typing import NamedTuple


class Character(NamedTuple):
    character_id: str
    name: str
    ultimate_id: str
    ultimate_name: str


CHARACTERS = {
    character.character_id: character
    for character in [
        Character("character_01", "블루", "ultimate_01", "Waves of the Ocean"),
        Character("character_02", "레드", "ultimate_02", "Hero's landing"),
        Character("character_03", "그린", "ultimate_03", "God's shield"),
        Character("character_04", "옐로우", "ultimate_04", "Flower Dance"),
    ]
}


def get_character(character_id: str) -> Character | None:
    return CHARACTERS.get(character_id) if isinstance(character_id, str) else None


def character_info(character_id: str) -> dict:
    character = get_character(character_id)
    return {
        "character_id": character_id,
        "character_name": character.name if character else None,
        "ultimate_id": character.ultimate_id if character else None,
        "ultimate_name": character.ultimate_name if character else None,
    }


def list_characters() -> list[dict]:
    return [character._asdict() for character in CHARACTERS.values()]

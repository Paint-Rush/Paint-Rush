import asyncio
from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError

from app import event_log
from app.cards import DECK_SIZE, list_cards
from app.characters import list_characters
from app.auth import router as auth_router
from app.database import Base, engine
from app.decks import router as deck_router
from app.levels import router as level_router
from app.profiles import router as profile_router
from app.ranks import me_router as rank_me_router
from app.ranks import router as ranking_router
from app.results import router as match_router
from app.wallets import router as wallet_router
from app.shop import router as shop_router
from app.solo import router as solo_router
from app.devtools import router as dev_router
from app.websocket import router as websocket_router
from app.websocket import stop_timers


@asynccontextmanager
async def lifespan(app: FastAPI):
    Base.metadata.create_all(engine)
    yield
    await stop_timers()
    await asyncio.to_thread(event_log.close)


app = FastAPI(title="Paint Rush", lifespan=lifespan)
app.include_router(auth_router)
app.include_router(deck_router)
app.include_router(level_router)
app.include_router(profile_router)
app.include_router(rank_me_router)
app.include_router(ranking_router)
app.include_router(match_router)
app.include_router(wallet_router)
app.include_router(shop_router)
app.include_router(solo_router)
app.include_router(dev_router)
app.include_router(websocket_router)


@app.get("/characters")
def get_characters():
    return {"characters": list_characters()}


@app.get("/cards")
def get_cards():
    return {"deck_size": DECK_SIZE, "cards": list_cards()}


@app.get("/healthz", include_in_schema=False)
def readiness():
    try:
        with engine.connect() as connection:
            connection.execute(text("SELECT 1"))
    except SQLAlchemyError:
        raise HTTPException(503, "Database unavailable") from None
    return {"status": "ok"}

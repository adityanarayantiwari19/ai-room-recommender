from contextlib import asynccontextmanager
import logging
from pathlib import Path
from typing import Optional

from fastapi import FastAPI, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from app.data_loader import DEFAULT_DATA_PATH, load_rooms
from app.models import GuestPreferences, HealthResponse, RecommendationResponse, Room
from app.recommender import recommend_rooms

logger = logging.getLogger("ai_room_recommender")
STATIC_DIR = Path(__file__).resolve().parent / "static"


def _get_rooms(request: Request) -> list[Room]:
    rooms: list[Room] | None = getattr(request.app.state, "rooms", None)
    if rooms is None:
        raise HTTPException(status_code=503, detail="Room dataset is not loaded.")
    return rooms


def create_app(data_path: Path | None = None) -> FastAPI:
    dataset_path = data_path or DEFAULT_DATA_PATH

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        rooms = load_rooms(dataset_path)
        app.state.rooms = rooms
        logger.info("Loaded %d rooms from %s", len(rooms), dataset_path)
        yield
        app.state.rooms = None

    app = FastAPI(
        title="AI Room Recommender API",
        version="1.0.0",
        description="REST API that ranks hotel rooms against guest preferences.",
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=["*"],
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @app.exception_handler(ValueError)
    async def value_error_handler(_request: Request, exc: ValueError) -> JSONResponse:
        return JSONResponse(status_code=400, content={"detail": str(exc)})

    @app.exception_handler(Exception)
    async def unhandled_exception_handler(_request: Request, exc: Exception) -> JSONResponse:
        logger.exception("Unhandled error: %s", exc)
        return JSONResponse(status_code=500, content={"detail": "Internal server error."})

    app.mount("/static", StaticFiles(directory=STATIC_DIR), name="static")

    @app.get("/", include_in_schema=False)
    def home() -> FileResponse:
        return FileResponse(STATIC_DIR / "index.html")

    @app.get("/health", response_model=HealthResponse, tags=["system"])
    def health(request: Request) -> HealthResponse:
        rooms = getattr(request.app.state, "rooms", None)
        return HealthResponse(
            status="ok" if rooms is not None else "error",
            rooms_loaded=len(rooms) if rooms is not None else 0,
        )

    @app.get("/rooms", response_model=list[Room], tags=["rooms"])
    def list_rooms(
        request: Request,
        room_type: Optional[str] = Query(default=None),
        max_price: Optional[float] = Query(default=None, gt=0),
        min_guests: Optional[int] = Query(default=None, ge=1),
    ) -> list[Room]:
        rooms = _get_rooms(request)
        return [
            room
            for room in rooms
            if (room_type is None or room.room_type.lower() == room_type.strip().lower())
            and (max_price is None or room.price_per_night <= max_price)
            and (min_guests is None or room.max_guests >= min_guests)
        ]

    @app.post("/recommend", response_model=RecommendationResponse, tags=["recommendations"])
    def recommend(preferences: GuestPreferences, request: Request) -> RecommendationResponse:
        rooms = _get_rooms(request)
        return recommend_rooms(rooms, preferences)

    return app


app = create_app()

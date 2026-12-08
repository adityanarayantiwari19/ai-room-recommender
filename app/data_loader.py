import json
from pathlib import Path
from pydantic import TypeAdapter

from app.models import Room

BASE_DIR = Path(__file__).resolve().parent.parent
DEFAULT_DATA_PATH = BASE_DIR / "data" / "rooms.json"

_ROOM_LIST_ADAPTER = TypeAdapter(list[Room])


def load_rooms(data_path: Path | None = None) -> list[Room]:
    path = Path(data_path) if data_path is not None else DEFAULT_DATA_PATH
    if not path.exists():
        raise FileNotFoundError(f"Room dataset not found at {path}")

    with path.open("r", encoding="utf-8") as fh:
        raw = json.load(fh)

    rooms = _ROOM_LIST_ADAPTER.validate_python(raw)

    seen: set[str] = set()
    for room in rooms:
        if room.room_id in seen:
            raise ValueError(f"Duplicate room_id detected: {room.room_id}")
        seen.add(room.room_id)

    return rooms

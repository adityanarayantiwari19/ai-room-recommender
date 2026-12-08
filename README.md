# Narayan Crest — Greater Noida AI Room Recommender

FastAPI service and hospitality web UI that filters and ranks Greater Noida hotel rooms from a structured JSON catalog against guest preferences using Pydantic v2 schemas and a deterministic scoring model.

Live site: https://narayan-crest-greater-noida.netlify.app

## Project Structure

```text
ai-room-recommender/
├── app/
│   ├── __init__.py
│   ├── main.py
│   ├── models.py
│   ├── recommender.py
│   ├── data_loader.py
│   └── static/
│       ├── index.html
│       ├── api-docs.html
│       ├── styles.css
│       ├── app.js
│       └── images/
├── data/
│   └── rooms.json
├── netlify/
│   └── functions/
│       ├── health.mjs
│       ├── rooms.mjs
│       └── recommend.mjs
├── tests/
│   └── test_api.py
├── netlify.toml
├── pytest.ini
├── requirements.txt
└── README.md
```

## Setup

Run all commands from the `ai-room-recommender/` directory:

```bash
pip install -r requirements.txt
```

## Running the Server

```bash
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

Open the web interface at `http://127.0.0.1:8000/`. Interactive Swagger docs are available at `http://127.0.0.1:8000/docs`.

## Endpoints

- `GET /` - Greater Noida Room Finder web UI.
- `GET /health` - Service status and count of loaded rooms.
- `GET /rooms` - List rooms with optional query filters (`room_type`, `max_price`, `min_guests`).
- `POST /recommend` - Rank matching rooms against a `GuestPreferences` payload.

Example request:

```bash
curl -X POST http://127.0.0.1:8000/recommend \
  -H "Content-Type: application/json" \
  -d '{
    "guests": 2,
    "max_budget": 14000,
    "strict_budget": true,
    "preferred_room_type": "Executive Suite",
    "preferred_bed_type": "king",
    "preferred_view": "sea",
    "required_amenities": ["wifi", "breakfast", "balcony"],
    "needs_workspace": true,
    "prefers_quiet": true,
    "top_k": 3
  }'
```

## Scoring Model (0-100)

1. **Eligibility filter**: Drops rooms with `max_guests < guests`, and drops rooms above `max_budget` when `strict_budget` is `true`.
2. **Weighted breakdown**:
   - **Budget efficiency (25 pts)**: Rewards headroom within `max_budget` (or applies a proportional decay penalty when `strict_budget` is `false`).
   - **Amenities match (25 pts)**: Fraction of `required_amenities` found in the room (full 25 pts if none are required).
   - **View, room type & bed match (25 pts)**: Distributed evenly across whichever of `preferred_view`, `preferred_room_type`, and `preferred_bed_type` are specified.
   - **Comfort & purpose (15 pts)**: Scores `workspace_ready` and `quiet_score` based on `needs_workspace` and `prefers_quiet`.
   - **Base rating (10 pts)**: Scaled from `rating / 5.0`.

## Running Tests

```bash
python -m pytest -v
```

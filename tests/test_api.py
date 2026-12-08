import pytest
from fastapi.testclient import TestClient

from app.main import create_app


@pytest.fixture
def client():
    app = create_app()
    with TestClient(app) as test_client:
        yield test_client


def test_homepage_serves_website(client: TestClient):
    response = client.get("/")
    assert response.status_code == 200
    assert "Greater Noida Room Finder" in response.text


def test_health(client: TestClient):
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok", "rooms_loaded": 12}


def test_list_rooms_unfiltered_and_filtered(client: TestClient):
    all_rooms = client.get("/rooms")
    assert all_rooms.status_code == 200
    assert len(all_rooms.json()) == 12

    filtered = client.get(
        "/rooms",
        params={"room_type": "Executive Suite", "max_price": 13000, "min_guests": 2},
    )
    assert filtered.status_code == 200
    items = filtered.json()
    assert len(items) == 2
    assert all(r["room_type"] == "Executive Suite" and r["price_per_night"] <= 13000 for r in items)


def test_recommend_ranks_best_match_first(client: TestClient):
    payload = {
        "guests": 2,
        "max_budget": 14000,
        "strict_budget": True,
        "preferred_room_type": "Executive Suite",
        "preferred_bed_type": "king",
        "preferred_view": "golf",
        "required_amenities": ["wifi", "breakfast", "balcony"],
        "needs_workspace": True,
        "prefers_quiet": True,
        "top_k": 3,
    }
    response = client.post("/recommend", json=payload)
    assert response.status_code == 200
    body = response.json()

    assert body["total_matches"] > 0
    recs = body["recommendations"]
    assert len(recs) == 3
    assert recs[0]["room_id"] == "GN-509"
    scores = [r["match_score"] for r in recs]
    assert scores == sorted(scores, reverse=True)
    assert len(recs[0]["match_reasons"]) >= 5
    assert body["applied_filters"]["guests"] == 2


def test_recommend_soft_budget_vs_strict_budget(client: TestClient):
    base = {
        "guests": 2,
        "max_budget": 12000,
        "preferred_view": "golf",
        "top_k": 10,
    }
    strict_res = client.post("/recommend", json={**base, "strict_budget": True})
    soft_res = client.post("/recommend", json={**base, "strict_budget": False})

    assert strict_res.status_code == 200
    assert soft_res.status_code == 200

    strict_body = strict_res.json()
    soft_body = soft_res.json()
    assert soft_body["total_matches"] > strict_body["total_matches"]
    assert all(r["price_per_night"] <= 12000 for r in strict_body["recommendations"])


def test_recommend_empty_matches_returns_200(client: TestClient):
    response = client.post(
        "/recommend",
        json={"guests": 8, "max_budget": 5000, "strict_budget": True, "top_k": 3},
    )
    assert response.status_code == 200
    body = response.json()
    assert body["total_matches"] == 0
    assert body["recommendations"] == []


@pytest.mark.parametrize(
    "bad_payload",
    [
        {"guests": 0, "max_budget": 5000},
        {"guests": 9, "max_budget": 5000},
        {"guests": 2, "max_budget": -100},
        {"guests": 2, "max_budget": 5000, "top_k": 0},
        {"guests": 2, "max_budget": 5000, "top_k": 15},
    ],
)
def test_recommend_validation_errors(client: TestClient, bad_payload):
    response = client.post("/recommend", json=bad_payload)
    assert response.status_code == 422

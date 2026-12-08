from typing import Literal, Optional
from pydantic import BaseModel, ConfigDict, Field, field_validator

BedType = Literal["single", "double", "queen", "king", "twin"]
ViewType = Literal["city", "garden", "pool", "golf", "courtyard"]
RoomType = Literal["Standard", "Deluxe", "Executive Suite", "Family Suite", "Penthouse"]


def _normalize_amenities(items: list[str]) -> list[str]:
    seen: set[str] = set()
    cleaned: list[str] = []
    for raw in items:
        tag = raw.strip().lower().replace(" ", "_")
        if tag and tag not in seen:
            seen.add(tag)
            cleaned.append(tag)
    return cleaned


class Room(BaseModel):
    room_id: str = Field(..., min_length=2, max_length=20)
    name: str = Field(..., min_length=2, max_length=120)
    room_type: RoomType
    sector: str = Field(default="Greater Noida", min_length=2, max_length=80)
    landmark: str = Field(default="Central Greater Noida", min_length=2, max_length=140)
    price_per_night: float = Field(..., gt=0)
    max_guests: int = Field(..., ge=1, le=10)
    bed_type: BedType
    view: ViewType
    floor: int = Field(..., ge=1, le=100)
    quiet_score: int = Field(..., ge=1, le=10)
    workspace_ready: bool
    amenities: list[str] = Field(default_factory=list)
    rating: float = Field(..., ge=3.5, le=5.0)

    @field_validator("amenities")
    @classmethod
    def clean_amenities(cls, value: list[str]) -> list[str]:
        return _normalize_amenities(value)

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "room_id": "GN-509",
                "name": "Jaypee Golf Executive Suite",
                "room_type": "Executive Suite",
                "sector": "Jaypee Greens",
                "landmark": "Direct view of Jaypee Golf Course",
                "price_per_night": 13800.0,
                "max_guests": 3,
                "bed_type": "king",
                "view": "golf",
                "floor": 9,
                "quiet_score": 9,
                "workspace_ready": True,
                "amenities": ["wifi", "ac", "breakfast", "balcony", "bathtub", "smart_tv", "coffee_maker", "gym_access"],
                "rating": 4.8,
            }
        }
    )


class GuestPreferences(BaseModel):
    guests: int = Field(..., ge=1, le=8)
    max_budget: float = Field(..., gt=0)
    strict_budget: bool = True
    preferred_room_type: Optional[str] = None
    preferred_bed_type: Optional[str] = None
    preferred_view: Optional[str] = None
    required_amenities: list[str] = Field(default_factory=list)
    needs_workspace: bool = False
    prefers_quiet: bool = False
    top_k: int = Field(default=3, ge=1, le=10)

    @field_validator("required_amenities")
    @classmethod
    def clean_required_amenities(cls, value: list[str]) -> list[str]:
        return _normalize_amenities(value)

    @field_validator("preferred_room_type", "preferred_bed_type", "preferred_view")
    @classmethod
    def strip_optional_str(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        stripped = value.strip()
        return stripped or None

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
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
        }
    )


class ScoredRoom(Room):
    match_score: float = Field(..., ge=0.0, le=100.0)
    match_reasons: list[str] = Field(default_factory=list)


class RecommendationResponse(BaseModel):
    total_matches: int = Field(..., ge=0)
    recommendations: list[ScoredRoom]
    applied_filters: dict

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "total_matches": 2,
                "recommendations": [
                    {
                        "room_id": "GN-509",
                        "name": "Jaypee Golf Executive Suite",
                        "room_type": "Executive Suite",
                        "sector": "Jaypee Greens",
                        "landmark": "Direct view of Jaypee Golf Course",
                        "price_per_night": 13800.0,
                        "max_guests": 3,
                        "bed_type": "king",
                        "view": "golf",
                        "floor": 9,
                        "quiet_score": 9,
                        "workspace_ready": True,
                        "amenities": [
                            "wifi",
                            "ac",
                            "breakfast",
                            "balcony",
                            "bathtub",
                            "smart_tv",
                            "coffee_maker",
                            "gym_access",
                        ],
                        "rating": 4.8,
                        "match_score": 88.99,
                        "match_reasons": [
                            "Within budget (INR 13,800/night vs INR 14,000 limit)",
                            "Includes all required amenities (wifi, breakfast, balcony)",
                            "Matches golf view",
                            "Matches Executive Suite room type",
                            "Matches king bed",
                            "Workspace-ready for remote work",
                            "Quiet environment (9/10)",
                            "Guest rating 4.8/5.0",
                        ],
                    }
                ],
                "applied_filters": {
                    "guests": 2,
                    "max_budget": 14000.0,
                    "strict_budget": True,
                    "top_k": 3,
                },
            }
        }
    )


class HealthResponse(BaseModel):
    status: str
    rooms_loaded: int

from app.models import GuestPreferences, RecommendationResponse, Room, ScoredRoom


def _score_budget(room: Room, prefs: GuestPreferences, reasons: list[str]) -> float:
    if room.price_per_night <= prefs.max_budget:
        headroom = (prefs.max_budget - room.price_per_night) / prefs.max_budget
        reasons.append(
            f"Within budget (INR {room.price_per_night:,.0f}/night vs INR {prefs.max_budget:,.0f} limit)"
        )
        return 15.0 + 10.0 * headroom

    # Reached only when strict_budget=False; apply proportional penalty up to +50% overspend.
    over_ratio = (room.price_per_night - prefs.max_budget) / prefs.max_budget
    return max(0.0, 12.0 * (1.0 - over_ratio / 0.50))


def _score_amenities(room: Room, prefs: GuestPreferences, reasons: list[str]) -> float:
    if not prefs.required_amenities:
        return 25.0

    room_amenities = set(room.amenities)
    matched = [item for item in prefs.required_amenities if item in room_amenities]
    ratio = len(matched) / len(prefs.required_amenities)

    if len(matched) == len(prefs.required_amenities):
        reasons.append(f"Includes all required amenities ({', '.join(matched)})")
    elif matched:
        reasons.append(
            f"Matches {len(matched)}/{len(prefs.required_amenities)} required amenities ({', '.join(matched)})"
        )

    return 25.0 * ratio


def _score_type_and_view(room: Room, prefs: GuestPreferences, reasons: list[str]) -> float:
    checks: list[tuple[bool, str]] = []

    if prefs.preferred_view is not None:
        matched = room.view.lower() == prefs.preferred_view.lower()
        checks.append((matched, f"Matches {room.view} view"))

    if prefs.preferred_room_type is not None:
        matched = room.room_type.lower() == prefs.preferred_room_type.lower()
        checks.append((matched, f"Matches {room.room_type} room type"))

    if prefs.preferred_bed_type is not None:
        matched = room.bed_type.lower() == prefs.preferred_bed_type.lower()
        checks.append((matched, f"Matches {room.bed_type} bed"))

    if not checks:
        return 25.0

    points_per_check = 25.0 / len(checks)
    score = 0.0
    for matched, label in checks:
        if matched:
            score += points_per_check
            reasons.append(label)
    return score


def _score_comfort(room: Room, prefs: GuestPreferences, reasons: list[str]) -> float:
    quiet_ratio = room.quiet_score / 10.0

    if prefs.needs_workspace and prefs.prefers_quiet:
        workspace_pts = 7.5 if room.workspace_ready else 0.0
        quiet_pts = 7.5 * quiet_ratio
        if room.workspace_ready:
            reasons.append("Workspace-ready for remote work")
        if room.quiet_score >= 7:
            reasons.append(f"Quiet environment ({room.quiet_score}/10)")
        return workspace_pts + quiet_pts

    if prefs.needs_workspace:
        if room.workspace_ready:
            reasons.append("Workspace-ready for remote work")
            return 15.0
        return 0.0

    if prefs.prefers_quiet:
        if room.quiet_score >= 7:
            reasons.append(f"Quiet environment ({room.quiet_score}/10)")
        return 15.0 * quiet_ratio

    return 15.0 * (0.5 + 0.5 * quiet_ratio)


def _score_rating(room: Room, reasons: list[str]) -> float:
    if room.rating >= 4.4:
        reasons.append(f"Guest rating {room.rating:.1f}/5.0")
    return 10.0 * (room.rating / 5.0)


def _build_applied_filters(prefs: GuestPreferences) -> dict:
    filters: dict = {
        "guests": prefs.guests,
        "max_budget": prefs.max_budget,
        "strict_budget": prefs.strict_budget,
        "top_k": prefs.top_k,
    }
    if prefs.preferred_room_type:
        filters["preferred_room_type"] = prefs.preferred_room_type
    if prefs.preferred_bed_type:
        filters["preferred_bed_type"] = prefs.preferred_bed_type
    if prefs.preferred_view:
        filters["preferred_view"] = prefs.preferred_view
    if prefs.required_amenities:
        filters["required_amenities"] = prefs.required_amenities
    if prefs.needs_workspace:
        filters["needs_workspace"] = True
    if prefs.prefers_quiet:
        filters["prefers_quiet"] = True
    return filters


def recommend_rooms(rooms: list[Room], prefs: GuestPreferences) -> RecommendationResponse:
    eligible: list[Room] = []
    for room in rooms:
        if room.max_guests < prefs.guests:
            continue
        if prefs.strict_budget and room.price_per_night > prefs.max_budget:
            continue
        eligible.append(room)

    scored: list[ScoredRoom] = []
    for room in eligible:
        reasons: list[str] = []
        raw_score = (
            _score_budget(room, prefs, reasons)
            + _score_amenities(room, prefs, reasons)
            + _score_type_and_view(room, prefs, reasons)
            + _score_comfort(room, prefs, reasons)
            + _score_rating(room, reasons)
        )
        bounded_score = round(min(100.0, max(0.0, raw_score)), 2)

        scored.append(
            ScoredRoom(
                **room.model_dump(),
                match_score=bounded_score,
                match_reasons=reasons,
            )
        )

    scored.sort(
        key=lambda item: (
            -item.match_score,
            item.price_per_night,
            -item.rating,
            item.room_id,
        )
    )

    return RecommendationResponse(
        total_matches=len(scored),
        recommendations=scored[: prefs.top_k],
        applied_filters=_build_applied_filters(prefs),
    )

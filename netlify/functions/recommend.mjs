import rooms from "../../data/rooms.json" with { type: "json" };

function normalizeAmenities(items) {
  if (!Array.isArray(items)) return [];
  const seen = new Set();
  const cleaned = [];
  for (const raw of items) {
    const tag = String(raw).trim().toLowerCase().replace(/\s+/g, "_");
    if (tag && !seen.has(tag)) {
      seen.add(tag);
      cleaned.push(tag);
    }
  }
  return cleaned;
}

function cleanOptionalString(val) {
  if (val === null || val === undefined) return null;
  const s = String(val).trim();
  return s || null;
}

function scoreBudget(room, prefs, reasons) {
  if (room.price_per_night <= prefs.max_budget) {
    const headroom = (prefs.max_budget - room.price_per_night) / prefs.max_budget;
    reasons.push(
      `Within budget (INR ${Math.round(room.price_per_night).toLocaleString("en-US")}/night vs INR ${Math.round(prefs.max_budget).toLocaleString("en-US")} limit)`
    );
    return 15.0 + 10.0 * headroom;
  }
  const overRatio = (room.price_per_night - prefs.max_budget) / prefs.max_budget;
  return Math.max(0.0, 12.0 * (1.0 - overRatio / 0.5));
}

function scoreAmenities(room, prefs, reasons) {
  if (!prefs.required_amenities.length) return 25.0;
  const roomSet = new Set(room.amenities.map((a) => a.toLowerCase()));
  const matched = prefs.required_amenities.filter((item) => roomSet.has(item));
  const ratio = matched.length / prefs.required_amenities.length;

  if (matched.length === prefs.required_amenities.length) {
    reasons.push(`Includes all required amenities (${matched.join(", ")})`);
  } else if (matched.length > 0) {
    reasons.push(`Matches ${matched.length}/${prefs.required_amenities.length} required amenities (${matched.join(", ")})`);
  }
  return 25.0 * ratio;
}

function scoreTypeAndView(room, prefs, reasons) {
  const checks = [];
  if (prefs.preferred_view !== null) {
    checks.push([room.view.toLowerCase() === prefs.preferred_view.toLowerCase(), `Matches ${room.view} view`]);
  }
  if (prefs.preferred_room_type !== null) {
    checks.push([room.room_type.toLowerCase() === prefs.preferred_room_type.toLowerCase(), `Matches ${room.room_type} room type`]);
  }
  if (prefs.preferred_bed_type !== null) {
    checks.push([room.bed_type.toLowerCase() === prefs.preferred_bed_type.toLowerCase(), `Matches ${room.bed_type} bed`]);
  }
  if (!checks.length) return 25.0;

  const perCheck = 25.0 / checks.length;
  let score = 0;
  for (const [matched, label] of checks) {
    if (matched) {
      score += perCheck;
      reasons.push(label);
    }
  }
  return score;
}

function scoreComfort(room, prefs, reasons) {
  const quietRatio = room.quiet_score / 10.0;
  if (prefs.needs_workspace && prefs.prefers_quiet) {
    const ws = room.workspace_ready ? 7.5 : 0.0;
    const qt = 7.5 * quietRatio;
    if (room.workspace_ready) reasons.push("Workspace-ready for remote work");
    if (room.quiet_score >= 7) reasons.push(`Quiet environment (${room.quiet_score}/10)`);
    return ws + qt;
  }
  if (prefs.needs_workspace) {
    if (room.workspace_ready) {
      reasons.push("Workspace-ready for remote work");
      return 15.0;
    }
    return 0.0;
  }
  if (prefs.prefers_quiet) {
    if (room.quiet_score >= 7) reasons.push(`Quiet environment (${room.quiet_score}/10)`);
    return 15.0 * quietRatio;
  }
  return 15.0 * (0.5 + 0.5 * quietRatio);
}

function scoreRating(room, reasons) {
  if (room.rating >= 4.4) {
    reasons.push(`Guest rating ${room.rating.toFixed(1)}/5.0`);
  }
  return 10.0 * (room.rating / 5.0);
}

export default async (req) => {
  if (req.method !== "POST") {
    return new Response(JSON.stringify({ detail: "Method not allowed" }), {
      status: 405,
      headers: { "Content-Type": "application/json" },
    });
  }

  let raw;
  try {
    raw = await req.json();
  } catch {
    return new Response(JSON.stringify({ detail: "Invalid JSON payload" }), {
      status: 422,
      headers: { "Content-Type": "application/json" },
    });
  }

  const guests = Number(raw.guests);
  const maxBudget = Number(raw.max_budget);
  const topK = raw.top_k === undefined ? 3 : Number(raw.top_k);

  if (!Number.isInteger(guests) || guests < 1 || guests > 8) {
    return new Response(JSON.stringify({ detail: "guests must be an integer between 1 and 8" }), {
      status: 422,
      headers: { "Content-Type": "application/json" },
    });
  }
  if (!Number.isFinite(maxBudget) || maxBudget <= 0) {
    return new Response(JSON.stringify({ detail: "max_budget must be greater than 0" }), {
      status: 422,
      headers: { "Content-Type": "application/json" },
    });
  }
  if (!Number.isInteger(topK) || topK < 1 || topK > 10) {
    return new Response(JSON.stringify({ detail: "top_k must be an integer between 1 and 10" }), {
      status: 422,
      headers: { "Content-Type": "application/json" },
    });
  }

  const prefs = {
    guests,
    max_budget: maxBudget,
    strict_budget: raw.strict_budget === undefined ? true : Boolean(raw.strict_budget),
    preferred_room_type: cleanOptionalString(raw.preferred_room_type),
    preferred_bed_type: cleanOptionalString(raw.preferred_bed_type),
    preferred_view: cleanOptionalString(raw.preferred_view),
    required_amenities: normalizeAmenities(raw.required_amenities),
    needs_workspace: Boolean(raw.needs_workspace),
    prefers_quiet: Boolean(raw.prefers_quiet),
    top_k: topK,
  };

  const eligible = rooms.filter((room) => {
    if (room.max_guests < prefs.guests) return false;
    if (prefs.strict_budget && room.price_per_night > prefs.max_budget) return false;
    return true;
  });

  const scored = eligible.map((room) => {
    const reasons = [];
    const rawScore =
      scoreBudget(room, prefs, reasons) +
      scoreAmenities(room, prefs, reasons) +
      scoreTypeAndView(room, prefs, reasons) +
      scoreComfort(room, prefs, reasons) +
      scoreRating(room, reasons);
    const bounded = Math.round(Math.min(100.0, Math.max(0.0, rawScore)) * 100) / 100;
    return {
      ...room,
      match_score: bounded,
      match_reasons: reasons,
    };
  });

  scored.sort((a, b) => {
    if (b.match_score !== a.match_score) return b.match_score - a.match_score;
    if (a.price_per_night !== b.price_per_night) return a.price_per_night - b.price_per_night;
    if (b.rating !== a.rating) return b.rating - a.rating;
    return a.room_id.localeCompare(b.room_id);
  });

  const appliedFilters = {
    guests: prefs.guests,
    max_budget: prefs.max_budget,
    strict_budget: prefs.strict_budget,
    top_k: prefs.top_k,
  };
  if (prefs.preferred_room_type) appliedFilters.preferred_room_type = prefs.preferred_room_type;
  if (prefs.preferred_bed_type) appliedFilters.preferred_bed_type = prefs.preferred_bed_type;
  if (prefs.preferred_view) appliedFilters.preferred_view = prefs.preferred_view;
  if (prefs.required_amenities.length) appliedFilters.required_amenities = prefs.required_amenities;
  if (prefs.needs_workspace) appliedFilters.needs_workspace = true;
  if (prefs.prefers_quiet) appliedFilters.prefers_quiet = true;

  return new Response(
    JSON.stringify({
      total_matches: scored.length,
      recommendations: scored.slice(0, prefs.top_k),
      applied_filters: appliedFilters,
    }),
    {
      status: 200,
      headers: { "Content-Type": "application/json" },
    }
  );
};

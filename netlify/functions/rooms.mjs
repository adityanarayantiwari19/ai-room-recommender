import rooms from "../../data/rooms.json" with { type: "json" };

export default async (req) => {
  const url = new URL(req.url);
  const roomType = url.searchParams.get("room_type");
  const maxPriceParam = url.searchParams.get("max_price");
  const minGuestsParam = url.searchParams.get("min_guests");

  const maxPrice = maxPriceParam !== null && maxPriceParam !== "" ? Number(maxPriceParam) : null;
  const minGuests = minGuestsParam !== null && minGuestsParam !== "" ? Number(minGuestsParam) : null;

  if (maxPrice !== null && (!Number.isFinite(maxPrice) || maxPrice <= 0)) {
    return new Response(JSON.stringify({ detail: "max_price must be greater than 0" }), {
      status: 422,
      headers: { "Content-Type": "application/json" },
    });
  }
  if (minGuests !== null && (!Number.isInteger(minGuests) || minGuests < 1)) {
    return new Response(JSON.stringify({ detail: "min_guests must be at least 1" }), {
      status: 422,
      headers: { "Content-Type": "application/json" },
    });
  }

  const filtered = rooms.filter((room) => {
    if (roomType && room.room_type.toLowerCase() !== roomType.trim().toLowerCase()) return false;
    if (maxPrice !== null && room.price_per_night > maxPrice) return false;
    if (minGuests !== null && room.max_guests < minGuests) return false;
    return true;
  });

  return new Response(JSON.stringify(filtered), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
};

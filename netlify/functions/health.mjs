import rooms from "../../data/rooms.json" with { type: "json" };

export default async () => {
  return new Response(
    JSON.stringify({ status: "ok", rooms_loaded: rooms.length }),
    {
      status: 200,
      headers: { "Content-Type": "application/json" },
    }
  );
};

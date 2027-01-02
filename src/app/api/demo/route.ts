// Retired endpoint. Return an explicit 404 for clients that still try to start a demo.
export function POST() {
  return new Response(null, {
    status: 404,
    headers: { "Cache-Control": "private, no-store" },
  });
}

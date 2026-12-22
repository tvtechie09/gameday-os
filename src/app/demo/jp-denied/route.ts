const denied = () => new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });
export const GET = denied;
export const POST = denied;
export const PUT = denied;
export const PATCH = denied;
export const DELETE = denied;
export const OPTIONS = denied;
export const HEAD = denied;

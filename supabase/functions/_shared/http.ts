const appOrigin = Deno.env.get("APP_ORIGIN") || "*";
const allowCredentials = appOrigin !== "*";

export const corsHeaders: Record<string, string> = {
  "Access-Control-Allow-Origin": appOrigin,
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
  ...(allowCredentials ? { "Access-Control-Allow-Credentials": "true" } : {}),
};

export async function withCors(req: Request, handler: () => Promise<Response>) {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  const res = await handler();
  Object.entries(corsHeaders).forEach(([k, v]) => res.headers.set(k, v));
  return res;
}

export function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json", ...corsHeaders },
  });
}

export function error(message: string, status = 400) {
  return json({ error: message }, status);
}
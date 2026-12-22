import Anthropic from "@anthropic-ai/sdk";

export const MODEL = process.env.TRACKER_MODEL || "claude-opus-5-6";
// If Claude ever declines a request, the API retries it on a fallback model.
export const FALLBACK = { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" };

let client;
export function getClient() {
  client ??= new Anthropic(); // reads ANTHROPIC_API_KEY from the server environment
  return client;
}

// Small guard so a public demo can't run up a bill. Per server instance only;
// also set a monthly spend limit in the Claude Console.
const LIMIT = Number(process.env.DAILY_REQUEST_LIMIT || 200);
let day = "";
let count = 0;
export function overLimit() {
  const d = new Date().toISOString().slice(0, 10);
  if (d !== day) { day = d; count = 0; }
  count += 1;
  return count > LIMIT;
}

/** Optional shared secret: set APP_TOKEN on the server and in the app's settings. */
export function authorised(req) {
  const token = process.env.APP_TOKEN;
  return !token || req.headers["x-app-token"] === token;
}

export function errorStatus(err) {
  if (err instanceof Anthropic.RateLimitError) return [429, "Claude is busy, try again in a minute."];
  if (err instanceof Anthropic.APIStatusError) return [502, `Claude API error ${err.status}.`];
  if (err instanceof Anthropic.APIConnectionError) return [502, "Could not reach Claude."];
  return [500, "Something went wrong."];
}

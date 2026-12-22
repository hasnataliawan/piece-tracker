// POST /api/ask  { question, state }
// Answers a plain-English question about the tracker. Claude calls the app's
// own calculation functions as tools, so the numbers come from the code.
import { TOOLS, executeTool } from "../src/tools.js";
import { FALLBACK, MODEL, authorised, errorStatus, getClient, overLimit } from "./_lib/claude.js";

const SYSTEM =
  "You help someone who assembles products at home on a piece-rate basis. Answer their " +
  "question about stock, production and pay in two to four short sentences. Use the tools for " +
  "every number; never estimate a number yourself. Money is in euros. If the data can't answer " +
  "the question, say what is missing.";

const MAX_TURNS = 6;

export async function answer(question, state, client = getClient(), now = new Date()) {
  const messages = [{ role: "user", content: question }];
  for (let turn = 0; turn < MAX_TURNS; turn++) {
    const response = await client.beta.messages.create({
      model: MODEL,
      max_tokens: 4000,
      output_config: { effort: "low" },
      ...FALLBACK,
      system: SYSTEM,
      tools: TOOLS,
      messages,
    });
    if (response.stop_reason === "end_turn") {
      return response.content.filter((b) => b.type === "text").map((b) => b.text).join("\n").trim();
    }
    if (response.stop_reason !== "tool_use") {
      throw new Error(`stopped early: ${response.stop_reason}`);
    }
    messages.push({ role: "assistant", content: response.content });
    const results = response.content
      .filter((b) => b.type === "tool_use")
      .map((b) => ({
        type: "tool_result",
        tool_use_id: b.id,
        content: JSON.stringify(executeTool(b.name, b.input, state, now)),
      }));
    messages.push({ role: "user", content: results });
  }
  throw new Error("too many steps");
}

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "POST only" });
  if (!authorised(req)) return res.status(401).json({ error: "Missing or wrong app token." });
  if (overLimit()) return res.status(429).json({ error: "Daily limit reached." });

  const { question, state } = req.body || {};
  if (typeof question !== "string" || !question.trim() || question.length > 500 || !state?.product) {
    return res.status(400).json({ error: "Send a question (max 500 characters) and the tracker state." });
  }
  try {
    return res.status(200).json({ answer: await answer(question.trim(), state) });
  } catch (err) {
    if (err instanceof Error && /stopped early|too many steps/.test(err.message)) {
      return res.status(422).json({ error: "Couldn't answer that one. Try rephrasing." });
    }
    const [status, message] = errorStatus(err);
    return res.status(status).json({ error: message });
  }
}

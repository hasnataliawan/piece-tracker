import { describe, expect, it } from "vitest";
import { answer } from "../api/ask.js";
import { ScanResult, buildRequest } from "../api/scan.js";
import { TOOLS, executeTool } from "../src/tools.js";
import { demoState } from "../src/sampleData.js";

const NOW = new Date("2027-01-13T12:00:00");

describe("tools", () => {
  const s = demoState(NOW);
  it("every tool returns data without errors", () => {
    for (const t of TOOLS) {
      const out = executeTool(t.name, {}, s, NOW);
      expect(out.error).toBeUndefined();
    }
  });
  it("pay plan uses the given target", () => {
    expect(executeTool("get_pay_plan", { target_eur: 600 }, s, NOW).pieces_needed).toBe(1000);
  });
  it("unknown tool is reported, not thrown", () => {
    expect(executeTool("nope", {}, s, NOW).error).toMatch(/Unknown/);
  });
});

describe("ask loop", () => {
  it("runs the tool Claude asks for and returns the final text", async () => {
    const calls = [];
    const replies = [
      { stop_reason: "tool_use", content: [{ type: "tool_use", id: "t1", name: "get_stock_status", input: {} }] },
      { stop_reason: "end_turn", content: [{ type: "text", text: "Spring clips run out first." }] },
    ];
    const client = { beta: { messages: { create: async (req) => { calls.push(req); return replies.shift(); } } } };
    const text = await answer("What runs out first?", demoState(NOW), client, NOW);
    expect(text).toBe("Spring clips run out first.");
    const toolResult = calls[1].messages[2].content[0];
    expect(toolResult.tool_use_id).toBe("t1");
    expect(JSON.parse(toolResult.content).limiting_part.code).toBe("P-120");
    expect(calls[0].fallbacks).toBe("default");
  });
  it("stops on an unexpected stop reason", async () => {
    const client = { beta: { messages: { create: async () => ({ stop_reason: "max_tokens", content: [] }) } } };
    await expect(answer("hi", demoState(NOW), client, NOW)).rejects.toThrow(/stopped early/);
  });
});

describe("scan request", () => {
  it("sends the photo and the known part codes", () => {
    const req = buildRequest({ image: "AAAA", mediaType: "image/jpeg", parts: [{ code: "P-101", name: "Base frame" }] });
    expect(req.messages[0].content[0].source.media_type).toBe("image/jpeg");
    expect(req.messages[0].content[1].text).toContain("P-101 (Base frame)");
    expect(req.output_config.format).toBeDefined();
  });
  it("schema accepts a typical reading", () => {
    const ok = ScanResult.safeParse({ items: [{ code: "P-101", quantity: 200, confidence: "high" }], note: "" });
    expect(ok.success).toBe(true);
  });
});

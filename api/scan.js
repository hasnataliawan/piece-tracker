// POST /api/scan  { image: base64, mediaType, parts: [{code, name}] }
// Reads a delivery slip or box label photo and returns the part codes and quantities on it.
import { z } from "zod";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { FALLBACK, MODEL, authorised, errorStatus, getClient, overLimit } from "./_lib/claude.js";

export const ScanResult = z.object({
  items: z.array(
    z.object({
      code: z.string().describe("Part code exactly as printed, or the closest known code"),
      quantity: z.number().int().describe("Number of units of this part"),
      confidence: z.enum(["high", "medium", "low"]),
    }),
  ),
  note: z.string().describe("Anything unclear, in one short sentence, or empty"),
});

const MEDIA = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);
const MAX_BYTES = 5_000_000;

export function buildRequest({ image, mediaType, parts }) {
  const known = parts.map((p) => `${p.code} (${p.name})`).join(", ");
  return {
    model: MODEL,
    max_tokens: 4000,
    output_config: { effort: "low", format: betaZodOutputFormat(ScanResult) },
    ...FALLBACK,
    messages: [
      {
        role: "user",
        content: [
          { type: "image", source: { type: "base64", media_type: mediaType, data: image } },
          {
            type: "text",
            text:
              "This is a photo of a parts delivery slip, box label or packing list. " +
              "List each part on it with its quantity in units (if it says boxes or packs and the " +
              "pack size is printed, multiply). Known part codes: " + known + ". " +
              "Only include parts you can actually read; use low confidence when unsure.",
          },
        ],
      },
    ],
  };
}

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "POST only" });
  if (!authorised(req)) return res.status(401).json({ error: "Missing or wrong app token." });
  if (overLimit()) return res.status(429).json({ error: "Daily limit reached." });

  const { image, mediaType, parts } = req.body || {};
  if (!image || !MEDIA.has(mediaType) || !Array.isArray(parts)) {
    return res.status(400).json({ error: "Send image (base64), mediaType and parts." });
  }
  if (image.length * 0.75 > MAX_BYTES) return res.status(413).json({ error: "Photo is too large." });

  try {
    const response = await getClient().beta.messages.parse(buildRequest({ image, mediaType, parts }));
    if (response.stop_reason !== "end_turn" || !response.parsed_output) {
      return res.status(422).json({ error: `Could not read the photo (${response.stop_reason}).` });
    }
    return res.status(200).json(response.parsed_output);
  } catch (err) {
    const [status, message] = errorStatus(err);
    return res.status(status).json({ error: message });
  }
}

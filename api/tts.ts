import type { IncomingMessage, ServerResponse } from "node:http";
import { synthesizeBanterAudio } from "../server/tts.ts";
import { sanitizeHostDuo } from "../src/lib/hosts.ts";
import type { BanterTurn, HostDuo, HostFormat } from "../src/types.ts";

type JsonRequest = IncomingMessage & { body?: unknown };

async function readJsonBody(req: JsonRequest): Promise<Record<string, unknown>> {
  if (req.body && typeof req.body === "object") {
    return req.body as Record<string, unknown>;
  }
  if (typeof req.body === "string" && req.body.trim()) {
    return JSON.parse(req.body) as Record<string, unknown>;
  }

  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += buf.byteLength;
    if (total > 256 * 1024) {
      throw new Error("Request body too large.");
    }
    chunks.push(buf);
  }
  const raw = Buffer.concat(chunks).toString("utf8").trim();
  if (!raw) return {};
  return JSON.parse(raw) as Record<string, unknown>;
}

function sendJson(res: ServerResponse, status: number, payload: unknown) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.end(JSON.stringify(payload));
}

export default async function handler(req: JsonRequest, res: ServerResponse) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    sendJson(res, 405, { error: "Method not allowed." });
    return;
  }

  try {
    const body = (await readJsonBody(req)) as {
      turns?: BanterTurn[];
      hosts?: HostDuo;
      hostFormat?: HostFormat;
    };
    const hosts = sanitizeHostDuo(body?.hosts);
    const hostFormat: HostFormat = body?.hostFormat === "solo" ? "solo" : "duo";
    const turns: BanterTurn[] = Array.isArray(body?.turns)
      ? body.turns
          .filter(
            (t): t is BanterTurn =>
              Boolean(t && typeof t.text === "string" && t.text.trim()),
          )
          .slice(0, 8)
          .map((t) => ({
            host:
              typeof t.host === "string" && t.host.trim()
                ? t.host.trim().slice(0, 40)
                : hosts[0].name,
            slot: t.slot === "B" ? "B" : "A",
            text: t.text.trim().slice(0, 520),
            ...(typeof t.speechText === "string" && t.speechText.trim()
              ? { speechText: t.speechText.trim().slice(0, 600) }
              : {}),
          }))
      : [];

    if (turns.length === 0) {
      sendJson(res, 400, { error: "At least one turn is required." });
      return;
    }

    const result = await synthesizeBanterAudio(
      turns,
      hosts,
      hostFormat === "solo",
    );
    sendJson(res, 200, {
      audio: result.audio,
      mimeType: result.mimeType,
      ...(result.ttsNotice ? { ttsError: result.ttsNotice } : {}),
      ...(result.ttsQuotaExceeded ? { ttsQuotaExceeded: result.ttsQuotaExceeded } : {}),
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Voice synthesis unavailable.";
    sendJson(res, 200, { audio: null, mimeType: null, ttsError: message });
  }
}

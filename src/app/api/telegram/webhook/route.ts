import { timingSafeEqual } from "node:crypto";
import { requiredEnv } from "@/lib/env";
import { processTelegramUpdate } from "@/lib/services/telegram-sales";
import { claimWebhookEvent, finishWebhookEvent } from "@/lib/services/webhook-events";
import type { TelegramUpdate } from "@/lib/telegram/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function hasValidSecret(received: string | null, expected: string): boolean {
  if (!received) return false;
  const left = Buffer.from(received, "utf8");
  const right = Buffer.from(expected, "utf8");
  return left.length === right.length && timingSafeEqual(left, right);
}

export async function POST(request: Request): Promise<Response> {
  let expectedSecret: string;
  try {
    expectedSecret = requiredEnv("TELEGRAM_WEBHOOK_SECRET");
  } catch {
    return Response.json({ error: "Webhook is not configured" }, { status: 503 });
  }

  if (!hasValidSecret(request.headers.get("x-telegram-bot-api-secret-token"), expectedSecret)) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  let update: TelegramUpdate;
  try {
    update = await request.json() as TelegramUpdate;
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }
  if (!Number.isSafeInteger(update?.update_id)) {
    return Response.json({ error: "Invalid Telegram update" }, { status: 400 });
  }

  const eventId = String(update.update_id);
  try {
    const claimed = await claimWebhookEvent("telegram", eventId);
    if (!claimed) return Response.json({ ok: true, duplicate: true });

    try {
      await processTelegramUpdate(update);
      await finishWebhookEvent("telegram", eventId, true);
      return Response.json({ ok: true });
    } catch (error) {
      console.error(
        "telegram_update_processing_failed",
        error instanceof Error ? error.message : "Unknown Telegram update error",
      );
      await finishWebhookEvent("telegram", eventId, false, "telegram_update_processing_failed");
      return Response.json({ error: "Could not process update" }, { status: 503 });
    }
  } catch (error) {
    console.error(
      "telegram_webhook_storage_failed",
      error instanceof Error ? error.message : "Unknown webhook storage error",
    );
    return Response.json({ error: "Webhook temporarily unavailable" }, { status: 503 });
  }
}

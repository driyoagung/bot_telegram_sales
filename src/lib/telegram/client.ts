import { requiredEnv } from "@/lib/env";
import type { InlineKeyboardMarkup, TelegramMessage } from "@/lib/telegram/types";

interface TelegramResponse<T> {
  ok: boolean;
  result?: T;
  description?: string;
}

function botApiUrl(method: string): string {
  return `https://api.telegram.org/bot${requiredEnv("TELEGRAM_BOT_TOKEN")}/${method}`;
}

async function callTelegram<T>(method: string, payload: Record<string, unknown>): Promise<T> {
  const response = await fetch(botApiUrl(method), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload),
    cache: "no-store",
  });

  const body = (await response.json().catch(() => null)) as TelegramResponse<T> | null;
  if (!response.ok || !body?.ok || body.result === undefined) {
    const description = body?.description?.slice(0, 200);
    throw new Error(`Telegram API ${method} failed with HTTP ${response.status}${description ? `: ${description}` : ""}`);
  }
  return body.result;
}

export async function sendTelegramMessage(
  chatId: number,
  businessConnectionId: string | undefined,
  text: string,
  replyMarkup?: InlineKeyboardMarkup,
): Promise<TelegramMessage> {
  return callTelegram<TelegramMessage>("sendMessage", {
    chat_id: chatId,
    ...(businessConnectionId ? { business_connection_id: businessConnectionId } : {}),
    text,
    ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
  });
}

export async function sendTelegramPhoto(
  chatId: number,
  businessConnectionId: string | undefined,
  image: Uint8Array,
  caption: string,
): Promise<TelegramMessage> {
  const form = new FormData();
  form.set("chat_id", String(chatId));
  if (businessConnectionId) form.set("business_connection_id", businessConnectionId);
  form.set("caption", caption);
  const copy = new Uint8Array(image.byteLength);
  copy.set(image);
  form.set("photo", new Blob([copy.buffer], { type: "image/png" }), "qris.png");

  const response = await fetch(botApiUrl("sendPhoto"), {
    method: "POST",
    body: form,
    cache: "no-store",
  });
  const body = (await response.json().catch(() => null)) as TelegramResponse<TelegramMessage> | null;
  if (!response.ok || !body?.ok || !body.result) {
    throw new Error(`Telegram API sendPhoto failed with HTTP ${response.status}`);
  }
  return body.result;
}

export async function answerCallbackQuery(callbackQueryId: string): Promise<void> {
  await callTelegram<boolean>("answerCallbackQuery", { callback_query_id: callbackQueryId });
}

import { getSupabaseAdmin } from "@/lib/supabase/admin";
import type { TelegramBusinessConnection, TelegramUser } from "@/lib/telegram/types";

export async function saveBusinessConnection(connection: TelegramBusinessConnection): Promise<void> {
  const { error } = await getSupabaseAdmin().from("telegram_connections").upsert({
    business_connection_id: connection.id,
    user_chat_id: connection.user_chat_id,
    is_enabled: connection.is_enabled,
    rights: connection.rights ?? {},
    connected_at: new Date(connection.date * 1000).toISOString(),
    updated_at: new Date().toISOString(),
  }, { onConflict: "business_connection_id" });

  if (error) throw new Error("Could not save Telegram Business connection");
}

export async function ensureMessageConnection(connectionId: string): Promise<void> {
  const { error } = await getSupabaseAdmin().from("telegram_connections").upsert({
    business_connection_id: connectionId,
    is_enabled: true,
    rights: {},
    connected_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  }, { onConflict: "business_connection_id", ignoreDuplicates: true });

  if (error) throw new Error("Could not register Telegram Business connection");
}

export async function upsertCustomer(user: TelegramUser, chatId: number): Promise<string> {
  if (!Number.isSafeInteger(user.id) || !Number.isSafeInteger(chatId)) {
    throw new Error("Telegram returned an unsupported identifier");
  }

  const now = new Date().toISOString();
  const { data, error } = await getSupabaseAdmin()
    .from("customers")
    .upsert({
      telegram_user_id: user.id,
      chat_id: chatId,
      first_name: user.first_name ?? null,
      username: user.username ?? null,
      updated_at: now,
    }, { onConflict: "telegram_user_id" })
    .select("id")
    .single();

  if (error || !data?.id) throw new Error("Could not save Telegram customer");
  return data.id as string;
}

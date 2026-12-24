import { getSupabaseAdmin } from "@/lib/supabase/admin";

export async function claimWebhookEvent(provider: string, eventId: string): Promise<boolean> {
  const { data, error } = await getSupabaseAdmin().rpc("claim_webhook_event", {
    p_provider: provider,
    p_event_id: eventId,
  });
  if (error) throw new Error("Could not claim webhook event");
  return data === true;
}

export async function finishWebhookEvent(
  provider: string,
  eventId: string,
  success: boolean,
  errorCode?: string,
): Promise<void> {
  const { error } = await getSupabaseAdmin().rpc("finish_webhook_event", {
    p_provider: provider,
    p_event_id: eventId,
    p_success: success,
    p_error: errorCode ?? null,
  });
  if (error) throw new Error("Could not update webhook event status");
}

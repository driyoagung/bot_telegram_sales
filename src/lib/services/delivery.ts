import { getAdminContactUrl } from "@/lib/env";
import { formatRupiah } from "@/lib/services/orders";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { sendTelegramMessage } from "@/lib/telegram/client";

interface OrderDeliveryContext {
  id: string;
  order_number: string;
  total_amount: number;
  telegram_chat_id: number;
  business_connection_id: string | null;
  sandbox_test: boolean;
}

async function getOrderContext(orderId: string): Promise<OrderDeliveryContext> {
  const { data, error } = await getSupabaseAdmin()
    .from("orders")
    .select("id, order_number, total_amount, telegram_chat_id, business_connection_id, sandbox_test")
    .eq("id", orderId)
    .single();
  if (error || !data) throw new Error("Could not load delivery context");
  return data as OrderDeliveryContext;
}

async function markDeliveryFailed(orderId: string, errorCode: string): Promise<void> {
  const { error } = await getSupabaseAdmin().rpc("mark_order_delivery_failed", {
    p_order_id: orderId,
    p_error_code: errorCode,
  });
  if (error) throw new Error("Could not record delivery failure");
}

async function sendAdminFollowUp(context: OrderDeliveryContext, reason: string): Promise<void> {
  const contactUrl = getAdminContactUrl();
  const message = `${reason}\nPesanan: ${context.order_number}\nNominal: ${formatRupiah(Number(context.total_amount))}\nAdmin akan membantu menindaklanjuti.`;
  try {
    await sendTelegramMessage(context.telegram_chat_id, context.business_connection_id ?? undefined, message, contactUrl
      ? { inline_keyboard: [[{ text: "Hubungi Admin", url: contactUrl }]] }
      : undefined);
  } catch {
    // Order state is already durable; admin can review it in Supabase.
  }
}

export async function deliverPaidOrder(orderId: string): Promise<void> {
  const supabase = getSupabaseAdmin();
  const context = await getOrderContext(orderId);
  if (context.sandbox_test) {
    try {
      await sendTelegramMessage(
        context.telegram_chat_id,
        context.business_connection_id ?? undefined,
        `Pembayaran Sandbox berhasil untuk ${context.order_number}.\n\nIni transaksi prototype tanpa stok, jadi tidak ada produk yang dikirim.`,
      );
    } catch {
      // The payment record remains durable and can be checked in Supabase.
    }
    return;
  }

  const { data, error } = await supabase.rpc("reserve_paid_order_stock", { p_order_id: orderId });
  if (error) throw new Error("Could not reserve paid order stock");

  const result = (Array.isArray(data) ? data[0] : data) as {
    result: string;
    stock_id: string | null;
    delivery_payload: string | null;
  } | null;
  if (!result) throw new Error("Could not reserve paid order stock");

  if (result.result === "no_stock") {
    await sendAdminFollowUp(context, "Pembayaran terverifikasi, tetapi stok perlu ditangani admin.");
    return;
  }
  if (result.result === "expired") {
    await sendAdminFollowUp(context, "Pembayaran diterima setelah batas waktu pesanan. Admin akan membantu.");
    return;
  }
  if (result.result !== "reserved" || !result.stock_id || !result.delivery_payload) return;

  let sentMessageId: number;
  try {
    const sent = await sendTelegramMessage(
      context.telegram_chat_id,
      context.business_connection_id ?? undefined,
      `Pembayaran berhasil untuk ${context.order_number}.\n\nDetail produk:\n${result.delivery_payload}\n\nSimpan informasi ini dengan aman.`,
    );
    sentMessageId = sent.message_id;
  } catch {
    await markDeliveryFailed(orderId, "telegram_send_failed");
    return;
  }

  const { data: marked, error: markError } = await supabase.rpc("mark_order_delivered", {
    p_order_id: orderId,
    p_stock_id: result.stock_id,
    p_telegram_message_id: sentMessageId,
  });
  if (markError || marked !== true) {
    await markDeliveryFailed(orderId, "delivery_status_update_failed");
  }
}

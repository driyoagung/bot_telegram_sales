import {
  getNotificationAmount,
  normalizeMidtransStatus,
  parseMidtransDate,
  verifyMidtransNotification,
  type MidtransNotification,
} from "@/lib/payments/midtrans";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { deliverPaidOrder } from "@/lib/services/delivery";
import { claimWebhookEvent, finishWebhookEvent } from "@/lib/services/webhook-events";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request): Promise<Response> {
  let notification: MidtransNotification;
  try {
    notification = await request.json() as MidtransNotification;
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }

  if (!verifyMidtransNotification(notification)) {
    return Response.json({ error: "Invalid Midtrans signature" }, { status: 401 });
  }

  const orderNumber = notification.order_id;
  const transactionStatus = notification.transaction_status ?? "pending";
  if (!orderNumber) return Response.json({ error: "Missing order id" }, { status: 400 });
  const eventId = [notification.transaction_id ?? orderNumber, notification.status_code ?? "", transactionStatus]
    .join(":")
    .slice(0, 240);

  try {
    const claimed = await claimWebhookEvent("midtrans", eventId);
    if (!claimed) return Response.json({ ok: true, duplicate: true });

    try {
      const { data: order, error: orderError } = await getSupabaseAdmin()
        .from("orders")
        .select("id, total_amount")
        .eq("order_number", orderNumber)
        .maybeSingle();
      if (orderError || !order) throw new Error("payment_order_not_found");

      const notifiedAmount = getNotificationAmount(notification);
      if (notifiedAmount !== BigInt(Number(order.total_amount))) {
        throw new Error("payment_amount_mismatch");
      }

      const status = normalizeMidtransStatus(notification);
      const { data: orderStatus, error: applyError } = await getSupabaseAdmin().rpc("apply_midtrans_notification", {
        p_order_number: orderNumber,
        p_amount: Number(notifiedAmount),
        p_transaction_status: status,
        p_provider_reference: notification.transaction_id ?? null,
        p_paid_at: status === "settlement" || status === "capture"
          ? parseMidtransDate(notification.settlement_time)
          : null,
      });
      if (applyError) throw new Error("payment_update_failed");

      if ((status === "settlement" || status === "capture") && orderStatus === "paid") {
        await deliverPaidOrder(order.id as string);
      }

      await finishWebhookEvent("midtrans", eventId, true);
      return Response.json({ ok: true });
    } catch (error) {
      const errorCode = error instanceof Error && error.message === "payment_amount_mismatch"
        ? "payment_amount_mismatch"
        : "midtrans_notification_processing_failed";
      await finishWebhookEvent("midtrans", eventId, false, errorCode);
      return Response.json({ error: "Could not process notification" }, { status: 503 });
    }
  } catch {
    return Response.json({ error: "Webhook temporarily unavailable" }, { status: 503 });
  }
}

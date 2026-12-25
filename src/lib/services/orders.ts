import { randomBytes } from "node:crypto";
import { getOrderExpiryMinutes } from "@/lib/env";
import { createQrisPayment, downloadQrisImage, isMidtransSandbox } from "@/lib/payments/midtrans";
import { getSupabaseAdmin } from "@/lib/supabase/admin";

interface OrderRow {
  id: string;
  order_number: string;
  product_name_snapshot: string;
  variant_name_snapshot: string;
  total_amount: number;
  expires_at: string;
  status: string;
}

export class OrderUnavailableError extends Error {}
export class QrisCreationError extends Error {}

function makeOrderNumber(): string {
  const date = new Date().toISOString().slice(0, 10).replaceAll("-", "");
  return `JW-${date}-${randomBytes(4).toString("hex").toUpperCase()}`;
}

export function formatRupiah(value: number): string {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(value);
}

export async function createOrderWithQris(input: {
  customerId: string;
  variantId: string;
  chatId: number;
  businessConnectionId?: string;
  telegramUpdateId: number;
  sandboxTest?: boolean;
}): Promise<{ order: OrderRow; qrImageUrl: string; qrImage: Buffer; expiryMinutes: number }> {
  let expiryMinutes: number;
  try {
    expiryMinutes = getOrderExpiryMinutes();
  } catch {
    throw new QrisCreationError("QRIS configuration is invalid");
  }
  if (input.sandboxTest && !isMidtransSandbox()) {
    throw new QrisCreationError("Stock-free test orders are only allowed in Midtrans Sandbox");
  }
  const expiresAt = new Date(Date.now() + expiryMinutes * 60_000).toISOString();
  const supabase = getSupabaseAdmin();
  const orderNumber = makeOrderNumber();

  const { data: created, error: createError } = await supabase.rpc("create_pending_order_v2", {
    p_customer_id: input.customerId,
    p_variant_id: input.variantId,
    p_order_number: orderNumber,
    p_expires_at: expiresAt,
    p_telegram_chat_id: input.chatId,
    p_business_connection_id: input.businessConnectionId ?? null,
    p_source_update_id: input.telegramUpdateId,
    p_sandbox_test: input.sandboxTest ?? false,
  });
  if (createError) {
    if (createError.message.includes("stock_unavailable") || createError.message.includes("variant_unavailable")) {
      throw new OrderUnavailableError("Package is no longer available");
    }
    throw new Error("Could not create order");
  }

  const order = (Array.isArray(created) ? created[0] : created) as OrderRow | null;
  if (!order?.id) throw new Error("Could not create order");
  const orderAmount = Number(order.total_amount);
  if (!Number.isSafeInteger(orderAmount) || orderAmount <= 0) {
    await supabase.from("orders").update({ status: "cancelled", updated_at: new Date().toISOString() }).eq("id", order.id);
    throw new Error("Order contains an invalid amount");
  }

  if (order.status !== "pending_payment") {
    throw new OrderUnavailableError("This Telegram update already has a completed order");
  }

  const { data: previousPayment, error: previousPaymentError } = await supabase
    .from("payments")
    .select("status, payment_url_or_payload")
    .eq("order_id", order.id)
    .maybeSingle();
  if (previousPaymentError) throw new Error("Could not load payment record");

  if (previousPayment) {
    const qrImageUrl = previousPayment.payment_url_or_payload as string | null;
    const remainingMinutes = Math.ceil((new Date(order.expires_at).getTime() - Date.now()) / 60_000);
    if (previousPayment.status !== "pending" || !qrImageUrl || remainingMinutes < 1) {
      throw new QrisCreationError("Existing QRIS payment is no longer available");
    }
    return {
      order,
      qrImageUrl,
      qrImage: await downloadQrisImage(qrImageUrl),
      expiryMinutes: remainingMinutes,
    };
  }

  const { data: payment, error: paymentInsertError } = await supabase
    .from("payments")
    .insert({ order_id: order.id, provider: "midtrans", amount: orderAmount, status: "pending" })
    .select("id")
    .single();

  if (paymentInsertError || !payment?.id) {
    await supabase.from("orders").update({ status: "cancelled", updated_at: new Date().toISOString() }).eq("id", order.id);
    throw new Error("Could not create payment record");
  }

  try {
    const qris = await createQrisPayment({
      orderNumber,
      amount: orderAmount,
      productName: `${order.product_name_snapshot} - ${order.variant_name_snapshot}`,
      expiryMinutes,
    });

    const { error: updateError } = await supabase
      .from("payments")
      .update({
        provider_reference: qris.providerReference,
        payment_url_or_payload: qris.qrImageUrl,
        expires_at: qris.expiresAt,
        updated_at: new Date().toISOString(),
      })
      .eq("id", payment.id);
    if (updateError) throw new Error("Could not save QRIS payment details");

    return { order, qrImageUrl: qris.qrImageUrl, qrImage: qris.qrImage, expiryMinutes };
  } catch (error) {
    console.error(
      "midtrans_qris_creation_failed",
      error instanceof Error ? error.message : "Unknown Midtrans QRIS error",
    );
    await supabase.from("payments").update({ status: "failed", updated_at: new Date().toISOString() }).eq("id", payment.id);
    await supabase.from("orders").update({ status: "cancelled", updated_at: new Date().toISOString() }).eq("id", order.id);
    throw new QrisCreationError("Could not create QRIS payment");
  }
}

export interface CustomerOrderSummary {
  order_number: string;
  product_name_snapshot: string;
  variant_name_snapshot: string;
  total_amount: number;
  status: string;
  expires_at: string;
  created_at: string;
}

export async function listCustomerOrders(customerId: string): Promise<CustomerOrderSummary[]> {
  const supabase = getSupabaseAdmin();
  const { error: expireError } = await supabase.rpc("expire_customer_orders", { p_customer_id: customerId });
  if (expireError) throw new Error("Could not update expired orders");

  const { data, error } = await supabase
    .from("orders")
    .select("order_number, product_name_snapshot, variant_name_snapshot, total_amount, status, expires_at, created_at")
    .eq("customer_id", customerId)
    .order("created_at", { ascending: false })
    .limit(5);

  if (error) throw new Error("Could not load customer orders");
  return (data ?? []) as CustomerOrderSummary[];
}

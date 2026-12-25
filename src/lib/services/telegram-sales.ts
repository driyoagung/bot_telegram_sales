import { getAdminContactUrl } from "@/lib/env";
import { getActiveProductDetails, getActiveVariant, listActiveCategories, listActiveProducts } from "@/lib/services/catalog";
import { isMidtransSandbox } from "@/lib/payments/midtrans";
import { ensureMessageConnection, saveBusinessConnection, upsertCustomer } from "@/lib/services/customers";
import {
  createOrderWithQris,
  formatRupiah,
  listCustomerOrders,
  OrderUnavailableError,
  QrisCreationError,
} from "@/lib/services/orders";
import { answerCallbackQuery, sendTelegramMessage, sendTelegramPhoto } from "@/lib/telegram/client";
import type {
  InlineKeyboardMarkup,
  TelegramCallbackQuery,
  TelegramMessage,
  TelegramUpdate,
} from "@/lib/telegram/types";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function mainMenu(): InlineKeyboardMarkup {
  return {
    inline_keyboard: [
      [{ text: "🛍️ Lihat Produk", callback_data: "menu:catalog" }],
      [{ text: "📦 Pesanan Saya", callback_data: "menu:orders" }],
      [{ text: "🧾 Cara Pembayaran", callback_data: "menu:payment" }],
      [{ text: "👨‍💻 Hubungi Admin", callback_data: "menu:admin" }],
    ],
  };
}

function homeRow(): { text: string; callback_data: string } {
  return { text: "🏠 Menu Utama", callback_data: "menu:home" };
}

function adminKeyboard(): InlineKeyboardMarkup | undefined {
  const url = getAdminContactUrl();
  return url ? { inline_keyboard: [[{ text: "Hubungi Admin", url }], [homeRow()]] } : undefined;
}

function statusLabel(status: string): string {
  const labels: Record<string, string> = {
    pending_payment: "Menunggu pembayaran",
    paid: "Pembayaran diterima",
    processing: "Sedang diproses",
    delivered: "Terkirim",
    expired: "Kedaluwarsa",
    cancelled: "Dibatalkan",
    delivery_failed: "Perlu bantuan admin",
  };
  return labels[status] ?? status;
}

async function sendMenu(chatId: number, connectionId: string | undefined, greeting = "Silakan pilih menu:"): Promise<void> {
  await sendTelegramMessage(chatId, connectionId, greeting, mainMenu());
}

async function showCategories(chatId: number, connectionId: string | undefined): Promise<void> {
  const categories = await listActiveCategories();
  if (categories.length === 0) {
    await sendTelegramMessage(chatId, connectionId, "Katalog sedang disiapkan. Silakan hubungi admin untuk bantuan.", adminKeyboard() ?? mainMenu());
    return;
  }

  const rows = categories.map((category) => [{
    text: category.name,
    callback_data: `cat:${category.id}`,
  }]);
  rows.push([homeRow()]);
  await sendTelegramMessage(chatId, connectionId, "Pilih kategori produk:", { inline_keyboard: rows });
}

async function showProducts(chatId: number, connectionId: string | undefined, categoryId: string): Promise<void> {
  const products = await listActiveProducts(categoryId);
  if (products.length === 0) {
    await sendTelegramMessage(chatId, connectionId, "Belum ada produk aktif di kategori ini.", mainMenu());
    return;
  }

  const rows = products.map((product) => [{
    text: product.name,
    callback_data: `product:${product.id}`,
  }]);
  rows.push([homeRow()]);
  await sendTelegramMessage(chatId, connectionId, "Pilih produk:", { inline_keyboard: rows });
}

async function showProduct(chatId: number, connectionId: string | undefined, productId: string): Promise<void> {
  const details = await getActiveProductDetails(productId);
  if (!details) {
    await sendTelegramMessage(chatId, connectionId, "Produk ini sudah tidak tersedia.", mainMenu());
    return;
  }

  const description = details.product.description.trim();
  const intro = description ? `\n\n${description.slice(0, 1200)}` : "";
  if (details.variants.length === 0) {
    await sendTelegramMessage(chatId, connectionId, `${details.product.name}${intro}\n\nStok saat ini kosong.`, mainMenu());
    return;
  }

  const rows = details.variants.map((variant) => [{
    text: `${variant.name} — ${formatRupiah(variant.price)}${variant.availableStock < 1 ? " (Stok kosong)" : ""}`,
    callback_data: `variant:${variant.id}`,
  }]);
  rows.push([homeRow()]);
  await sendTelegramMessage(chatId, connectionId, `${details.product.name}${intro}\n\nPilih paket:`, { inline_keyboard: rows });
}

async function showVariant(chatId: number, connectionId: string | undefined, variantId: string): Promise<void> {
  const variant = await getActiveVariant(variantId);
  if (!variant) {
    await sendTelegramMessage(chatId, connectionId, "Paket ini sedang tidak tersedia. Silakan pilih paket lain.", mainMenu());
    return;
  }

  const sandboxTest = variant.availableStock < 1 && isMidtransSandbox();
  if (variant.availableStock < 1 && !sandboxTest) {
    await sendTelegramMessage(chatId, connectionId, "Stok paket ini sedang kosong. Silakan pilih paket lain.", mainMenu());
    return;
  }

  await sendTelegramMessage(
    chatId,
    connectionId,
    `${variant.productName}\nPaket: ${variant.name}\nHarga: ${formatRupiah(variant.price)}\nStok tersedia: ${variant.availableStock}${sandboxTest
      ? "\n\nMode prototype Sandbox: Anda bisa menguji QRIS tanpa stok. Pembayaran simulasi tidak mengirim produk."
      : "\n\nLanjutkan untuk membuat pesanan?"}`,
    { inline_keyboard: [[{
      text: sandboxTest ? "Simulasikan QRIS Sandbox" : "Pesan dan Bayar QRIS",
      callback_data: `${sandboxTest ? "testbuy" : "buy"}:${variant.id}`,
    }], [homeRow()]] },
  );
}

async function showOrders(chatId: number, connectionId: string | undefined, customerId: string): Promise<void> {
  const orders = await listCustomerOrders(customerId);
  if (orders.length === 0) {
    await sendTelegramMessage(chatId, connectionId, "Anda belum memiliki pesanan.", mainMenu());
    return;
  }

  const lines = orders.map((order) => {
    const date = new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Jakarta" })
      .format(new Date(order.created_at));
    return `• ${order.order_number}\n  ${order.product_name_snapshot} — ${order.variant_name_snapshot}\n  ${formatRupiah(Number(order.total_amount))} · ${statusLabel(order.status)}\n  ${date}`;
  });
  await sendTelegramMessage(chatId, connectionId, `Pesanan terbaru Anda:\n\n${lines.join("\n\n")}`, mainMenu());
}

async function showPaymentGuide(chatId: number, connectionId: string | undefined): Promise<void> {
  const sandboxNote = isMidtransSandbox()
    ? "\n\nPembayaran Sandbox hanya untuk simulasi. Pesanan prototype tanpa stok tidak mengirim produk; selesaikan lewat simulator Midtrans."
    : "";
  await sendTelegramMessage(
    chatId,
    connectionId,
    `Cara pembayaran:\n1. Pilih produk dan paket.\n2. Tekan tombol QRIS yang tersedia.\n3. Selesaikan pembayaran melalui Midtrans.\n4. Pesanan berstok asli dikirim setelah pembayaran tervalidasi.\n\nBatas waktu pembayaran tercantum pada pesan QRIS. Screenshot pembayaran tidak digunakan sebagai verifikasi.${sandboxNote}`,
    mainMenu(),
  );
}

async function showAdmin(chatId: number, connectionId: string | undefined): Promise<void> {
  const contact = getAdminContactUrl();
  await sendTelegramMessage(
    chatId,
    connectionId,
    contact ? "Silakan hubungi admin melalui tombol berikut." : "Admin dapat melanjutkan percakapan ini secara manual. Silakan tuliskan pertanyaan Anda di chat ini.",
    adminKeyboard() ?? mainMenu(),
  );
}

async function buyVariant(
  chatId: number,
  connectionId: string | undefined,
  customerId: string,
  variantId: string,
  telegramUpdateId: number,
  sandboxTest = false,
): Promise<void> {
  const variant = await getActiveVariant(variantId);
  if (!variant || (variant.availableStock < 1 && !sandboxTest)) {
    await sendTelegramMessage(chatId, connectionId, "Maaf, stok paket ini baru saja habis. Silakan pilih paket lain.", mainMenu());
    return;
  }
  if (sandboxTest && !isMidtransSandbox()) {
    await sendTelegramMessage(chatId, connectionId, "Tes tanpa stok hanya tersedia di environment Midtrans Sandbox.", mainMenu());
    return;
  }

  try {
    const result = await createOrderWithQris({
      customerId,
      variantId,
      chatId,
      businessConnectionId: connectionId,
      telegramUpdateId,
      sandboxTest,
    });
    const caption = `Pesanan ${result.order.order_number}\n${result.order.product_name_snapshot} — ${result.order.variant_name_snapshot}\nNominal: ${formatRupiah(Number(result.order.total_amount))}\nBatas pembayaran: ${result.expiryMinutes} menit.\n\n${sandboxTest ? "Selesaikan melalui simulator Midtrans Sandbox. Ini order prototype tanpa stok; tidak ada produk yang dikirim." : "Selesaikan pembayaran QRIS. Produk dikirim setelah pembayaran tervalidasi."}`;

    try {
      await sendTelegramPhoto(chatId, connectionId, result.qrImage, caption);
    } catch {
      await sendTelegramMessage(chatId, connectionId, `${caption}\n\nQR tidak dapat ditampilkan di chat ini. Silakan hubungi admin agar pembayaran dapat dibantu.`, adminKeyboard() ?? mainMenu());
    }
  } catch (error) {
    if (error instanceof OrderUnavailableError) {
      await sendTelegramMessage(chatId, connectionId, "Pesanan ini sudah tidak dapat dibuat. Silakan lihat Pesanan Saya atau hubungi admin.", mainMenu());
      return;
    }
    if (error instanceof QrisCreationError) {
      await sendTelegramMessage(chatId, connectionId, "QRIS belum dapat dibuat. Pesanan tidak dilanjutkan ke pembayaran. Silakan coba lagi atau hubungi admin.", adminKeyboard() ?? mainMenu());
      return;
    }
    throw error;
  }
}

async function handleCallback(callback: TelegramCallbackQuery, telegramUpdateId: number): Promise<void> {
  await answerCallbackQuery(callback.id).catch(() => undefined);
  const message = callback.message;
  const connectionId = message?.business_connection_id;
  if (!message || message.chat.type !== "private") return;

  const customerId = await upsertCustomer(callback.from, message.chat.id);
  const [action, value] = (callback.data ?? "").split(":", 2);
  if (action === "menu") {
    switch (value) {
      case "home": await sendMenu(message.chat.id, connectionId); return;
      case "catalog": await showCategories(message.chat.id, connectionId); return;
      case "orders": await showOrders(message.chat.id, connectionId, customerId); return;
      case "payment": await showPaymentGuide(message.chat.id, connectionId); return;
      case "admin": await showAdmin(message.chat.id, connectionId); return;
      default: await sendMenu(message.chat.id, connectionId); return;
    }
  }

  if (!value || !UUID_PATTERN.test(value)) {
    await sendMenu(message.chat.id, connectionId);
    return;
  }
  if (action === "cat") return showProducts(message.chat.id, connectionId, value);
  if (action === "product") return showProduct(message.chat.id, connectionId, value);
  if (action === "variant") return showVariant(message.chat.id, connectionId, value);
  if (action === "buy") return buyVariant(message.chat.id, connectionId, customerId, value, telegramUpdateId);
  if (action === "testbuy") return buyVariant(message.chat.id, connectionId, customerId, value, telegramUpdateId, true);
  await sendMenu(message.chat.id, connectionId);
}

async function handleCustomerMessage(message: TelegramMessage): Promise<void> {
  const connectionId = message.business_connection_id;
  const user = message.from;
  if (!user || user.is_bot || message.chat.type !== "private") return;

  if (connectionId) await ensureMessageConnection(connectionId);
  const customerId = await upsertCustomer(user, message.chat.id);
  const text = (message.text ?? "").trim().toLowerCase();

  if (text === "/start" || text === "/menu" || text === "menu") {
    await sendMenu(message.chat.id, connectionId, `Halo${user.first_name ? ` ${user.first_name}` : ""}! Selamat datang. Silakan pilih menu:`);
    return;
  }
  if (text === "produk" || text === "lihat produk" || text.includes("katalog")) {
    await showCategories(message.chat.id, connectionId);
    return;
  }
  if (text === "pesanan" || text === "pesanan saya") {
    await showOrders(message.chat.id, connectionId, customerId);
    return;
  }
  if (text.includes("pembayaran") || text.includes("bayar")) {
    await showPaymentGuide(message.chat.id, connectionId);
    return;
  }
  if (text.includes("admin") || text.includes("bantuan") || text.includes("help")) {
    await showAdmin(message.chat.id, connectionId);
    return;
  }
  await sendMenu(message.chat.id, connectionId, "Maaf, saya belum memahami pesan itu. Pilih menu berikut atau hubungi admin:");
}

export async function processTelegramUpdate(update: TelegramUpdate): Promise<void> {
  if (update.business_connection) {
    await saveBusinessConnection(update.business_connection);
    return;
  }
  if (update.callback_query) {
    await handleCallback(update.callback_query, update.update_id);
    return;
  }
  if (update.business_message) {
    await handleCustomerMessage(update.business_message);
    return;
  }
  if (update.message) {
    await handleCustomerMessage(update.message);
  }
}

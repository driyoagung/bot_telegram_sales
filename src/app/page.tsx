export default function HomePage() {
  const databaseConfigured = Boolean(
    process.env.SUPABASE_URL?.trim()
    && (process.env.SUPABASE_SECRET_KEY?.trim() || process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()),
  );
  const telegramConfigured = Boolean(
    process.env.TELEGRAM_BOT_TOKEN?.trim()
    && process.env.TELEGRAM_WEBHOOK_SECRET?.trim(),
  );
  const midtransConfigured = Boolean(
    process.env.MIDTRANS_SERVER_KEY?.trim()
    && process.env.MIDTRANS_SIGNATURE_SECRET?.trim(),
  );
  const telegramConfiguredForTest = databaseConfigured && telegramConfigured;

  return (
    <main className="page-shell">
      <div className="eyebrow">JAGATWEBSITE · TELEGRAM BUSINESS</div>
      <h1>Telegram Sales Assistant</h1>
      <p className="intro">
        Backend penjualan untuk katalog, order, pembayaran QRIS, dan pengiriman produk digital.
      </p>

      <section className="status-card" aria-labelledby="status-title">
        <div className={`status-dot ${telegramConfiguredForTest ? "is-ready" : "is-pending"}`} aria-hidden="true" />
        <div>
          <h2 id="status-title">{telegramConfiguredForTest ? "Environment Telegram terisi" : "Setup Telegram perlu dilengkapi"}</h2>
          <p>
            {telegramConfiguredForTest
              ? "Jalankan migration Supabase dan pasang webhook Telegram untuk mulai menguji balasan dan menu."
              : "Isi kredensial Supabase dan Telegram di .env.local. Midtrans boleh dikosongkan untuk tahap uji balasan."}
          </p>
        </div>
      </section>

      <section className="readiness-list" aria-label="Status integrasi">
        <div><span>Telegram + Supabase</span><strong className={telegramConfiguredForTest ? "ready-label" : "pending-label"}>{telegramConfiguredForTest ? "Environment terisi" : "Perlu konfigurasi"}</strong></div>
        <div><span>Pembayaran QRIS Midtrans</span><strong className={midtransConfigured ? "ready-label" : "pending-label"}>{midtransConfigured ? "Environment terisi" : "Bisa diisi nanti"}</strong></div>
      </section>

      <section className="endpoint-list" aria-label="Endpoint aplikasi">
        <h2>Endpoint</h2>
        <div><code>POST /api/telegram/webhook</code><span>Telegram Business</span></div>
        <div><code>POST /api/payment/webhook</code><span>Midtrans QRIS</span></div>
        <div><code>GET /api/health</code><span>Status aplikasi</span></div>
      </section>

      <p className="footnote">Tidak ada dashboard toko pada MVP. Katalog dan stok dikelola di Supabase.</p>
    </main>
  );
}

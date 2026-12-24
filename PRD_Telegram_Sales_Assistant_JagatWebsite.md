# PRODUCT REQUIREMENTS DOCUMENT (PRD)
## Telegram Sales Assistant — JagatWebsite

| Informasi | Detail |
|---|---|
| Produk | Telegram Sales Assistant |
| Pengembang | JagatWebsite |
| Versi | 1.0 — Draft untuk konfirmasi |
| Tanggal | 24 Desember 2026 |
| Anggaran pengembangan | Rp2.000.000 |
| Stack | Next.js App Router + TypeScript, Supabase PostgreSQL |
| Deployment | Vercel |
| Kanal customer | Akun Telegram Business milik klien |

---

## 1. Ringkasan Produk

Telegram Sales Assistant adalah sistem otomasi penjualan yang terhubung ke akun Telegram Business milik klien. Customer tetap mengirim pesan ke akun Telegram penjual seperti percakapan biasa. Sistem membantu membalas pesan, menampilkan katalog dan harga, memandu pemesanan, memberikan instruksi pembayaran QRIS, memverifikasi pembayaran melalui webhook payment gateway, lalu mengirimkan detail produk yang tersedia.

Aplikasi menggunakan Next.js sebagai backend berbasis webhook/serverless, Supabase sebagai database PostgreSQL, Telegram Bot API Business Mode untuk interaksi Telegram, dan satu payment gateway yang mendukung QRIS serta notifikasi pembayaran.

### Tujuan
1. Mengurangi balasan manual untuk pertanyaan dan alur order berulang.
2. Memudahkan customer menemukan kategori, produk, variasi, dan harga.
3. Menyediakan proses pemesanan dan pembayaran yang terstruktur.
4. Mengirimkan produk digital secara otomatis setelah pembayaran tervalidasi.
5. Menyimpan riwayat customer, order, pembayaran, dan pengiriman.

### Prinsip utama
- Customer berinteraksi dengan akun Telegram Business penjual, bukan diarahkan ke bot terpisah.
- Bot hanya memproses percakapan yang diizinkan oleh pengaturan dan hak akses Telegram Business.
- Pembayaran diverifikasi melalui payment gateway, bukan screenshot bukti transfer.
- Produk dikirim hanya setelah pembayaran valid dan stok tersedia.
- Pertanyaan/kendala di luar alur otomatis dapat ditangani manual oleh admin.

---

## 2. Pengguna dan Peran

### Customer
- Menghubungi akun Telegram penjual.
- Melihat kategori, produk, variasi paket, dan harga.
- Memilih produk dan membuat pesanan.
- Mendapatkan instruksi pembayaran.
- Menerima konfirmasi dan detail produk setelah pembayaran berhasil.
- Meminta bantuan admin jika mengalami kendala.

### Pemilik toko / Admin
- Menghubungkan akun Telegram Business dengan bot.
- Menyediakan dan memperbarui katalog, harga, serta stok.
- Menyediakan akun payment gateway dan akses deployment.
- Menangani pertanyaan atau kendala yang tidak dapat diselesaikan bot.

### Sistem
Next.js, Supabase, Telegram Bot API, dan payment gateway yang menjalankan alur otomatis sesuai aturan.

---

## 3. Ruang Lingkup MVP

### 3.1 Fitur yang termasuk

| ID | Modul | Deskripsi |
|---|---|---|
| FR-01 | Telegram Business Connection | Menerima update pesan Business dan membalas atas nama akun Business yang terhubung. |
| FR-02 | Auto-reply | Sapaan, menu utama, panduan, dan respons berbasis kata kunci/tombol. |
| FR-03 | Katalog | Menampilkan kategori, produk, variasi/durasi, dan harga. |
| FR-04 | Detail produk | Informasi produk dan pilihan paket yang tersedia. |
| FR-05 | Order | Membuat order dan menyimpan ringkasan pesanan customer. |
| FR-06 | QRIS | Membuat instruksi/QRIS dinamis melalui satu payment gateway. |
| FR-07 | Payment webhook | Menerima dan memvalidasi notifikasi pembayaran. |
| FR-08 | Stok & delivery | Mengalokasikan stok dan mengirim detail produk setelah pembayaran valid. |
| FR-09 | Status transaksi | Menyimpan status order, pembayaran, dan pengiriman. |
| FR-10 | Manual handover | Mengarahkan customer ke admin untuk pertanyaan di luar alur bot. |

### 3.2 Di luar ruang lingkup MVP
- Dashboard admin web khusus dengan CRUD lengkap.
- Multi-admin dan role permission kompleks.
- AI chatbot bebas.
- Sistem tiket komplain/live chat agent.
- Lebih dari satu payment gateway.
- Integrasi API distributor/supplier eksternal.
- Affiliate, referral, voucher kompleks, saldo/deposit, loyalty point.
- Aplikasi Android/iOS dan laporan analitik lanjutan.
- Pengadaan atau sinkronisasi stok otomatis dari supplier.

**Pengelolaan data MVP:** kategori, produk, variasi, dan stok dimasukkan/diperbarui melalui Supabase Dashboard atau mekanisme input sederhana yang disepakati. Supabase Dashboard adalah alat teknis, bukan dashboard toko custom.

---

## 4. Alur Pengguna

### 4.1 Alur customer
1. Customer mengirim pesan ke akun Telegram Business penjual.
2. Telegram meneruskan update Business yang diizinkan ke webhook aplikasi.
3. Sistem mengenali customer dan memeriksa konteks pesan.
4. Bot mengirim sapaan/menu utama.
5. Customer memilih **Lihat Produk**.
6. Bot menampilkan kategori.
7. Customer memilih kategori dan produk.
8. Bot menampilkan variasi, durasi, harga, dan ketersediaan.
9. Customer memilih paket dan menekan **Pesan**.
10. Sistem membuat order berstatus `pending_payment`.
11. Sistem meminta QRIS ke payment gateway.
12. Bot mengirim QRIS/instruksi pembayaran, nominal, dan batas waktu.
13. Customer melakukan pembayaran.
14. Payment gateway mengirim webhook.
15. Sistem memvalidasi signature, referensi, status, dan nominal.
16. Jika valid, pembayaran dan order diperbarui.
17. Sistem mengalokasikan stok secara aman.
18. Bot mengirim detail produk.
19. Sistem mencatat hasil pengiriman.

### 4.2 Menu utama
- 🛍️ Lihat Produk
- 📦 Pesanan Saya
- 🧾 Cara Pembayaran
- 👨‍💻 Hubungi Admin

### 4.3 Katalog awal
Kategori dapat mencakup streaming/hiburan, produktivitas dan AI, Telegram/komunikasi, musik/komunitas, VPN, dan kategori lain sesuai daftar final klien.

Contoh variasi awal dari katalog yang diberikan:

| Produk | Variasi | Harga |
|---|---|---:|
| Netflix Premium | 1 bulan privat | Rp50.000 |
| Netflix Premium | 3 bulan privat | Rp145.000 |
| YouTube Premium | 1 bulan | Rp25.000 |
| YouTube Premium | 3 bulan | Rp70.000 |
| Telegram Premium | 3 bulan | Rp250.000 |
| Telegram Premium | 6 bulan | Rp360.000 |
| Telegram Premium | 12 bulan | Rp550.000 |
| Canva Pro | 1 bulan | Rp20.000 |
| Canva Pro | 1 tahun | Rp95.000 |
| Spotify Premium | 1 bulan | Rp30.000 |
| Spotify Premium | 2 bulan | Rp60.000 |

Daftar lengkap dan harga final dikonfirmasi sebelum input database. Contoh ini bukan verifikasi bahwa penawaran telah disetujui oleh pemilik merek terkait.

---

## 5. Kebutuhan Fungsional

### FR-01 — Telegram Business Connection
- Bot dibuat melalui BotFather dan dikonfigurasi untuk Business Mode.
- Pemilik akun menghubungkan bot serta memberikan izin yang diperlukan.
- Backend menerima update relevan, termasuk `business_connection` dan `business_message`.
- Balasan dikirim menggunakan metode Telegram yang sesuai dan `business_connection_id` yang valid.
- Sistem menyimpan status koneksi dan izin yang tersedia.
- Jika koneksi dicabut/tidak aktif, sistem tidak boleh menganggap pengiriman berhasil.
- Sistem mematuhi cakupan chat, hak akses, dan batas waktu balasan Telegram.

**Prasyarat kritis:** akun klien harus memenuhi persyaratan Telegram Business dan dapat menghubungkan bot. Ketersediaan fitur, izin, jenis akun, dan batasan Telegram harus diuji pada akun klien sebelum membangun fitur lain.

### FR-02 — Auto-reply
- Menangani pesan awal, menu, dan kata kunci yang ditentukan.
- Menyediakan tombol navigasi.
- Menghindari balasan berulang untuk update yang sama.
- Pesan yang tidak dikenali diarahkan ke menu utama atau admin.
- MVP bukan AI chatbot bebas.

### FR-03 — Katalog
- Kategori: nama, deskripsi, urutan, status aktif.
- Produk: nama, deskripsi, kategori, status aktif.
- Variasi: nama paket/durasi, harga rupiah, status aktif.
- Produk nonaktif tidak dapat dipesan.
- Nama dan harga disalin ke snapshot order agar riwayat tidak berubah saat harga diperbarui.

### FR-04 — Order
- Setiap order memiliki ID/nomor unik.
- Menyimpan customer, produk, variasi, jumlah, harga, total, status, dan waktu.
- MVP membatasi satu variasi produk per order.
- Order memiliki batas waktu pembayaran.
- Order kedaluwarsa tidak dapat diproses untuk delivery.

### FR-05 — Pembayaran
- Integrasi satu payment gateway yang mendukung QRIS dinamis atau metode QRIS yang dapat dipetakan secara unik ke order.
- Menyimpan provider reference, nominal, status, dan waktu kedaluwarsa.
- Status pembayaran hanya diperbarui berdasarkan webhook terverifikasi atau pengecekan status server-to-server.
- Screenshot bukti transfer tidak dianggap sebagai bukti pembayaran.
- Callback berulang harus idempotent.

### FR-06 — Stok dan pengiriman
- Stok disediakan dan dimasukkan oleh klien.
- Satu item stok hanya boleh dialokasikan ke satu order.
- Pengambilan stok dilakukan secara atomik/transactional.
- Detail produk dikirim hanya setelah pembayaran valid.
- Stok yang telah dialokasikan tidak boleh digunakan order lain.
- Jika stok kosong, variasi tidak dapat dipesan.
- Jika pembayaran berhasil tetapi delivery gagal, status menjadi `delivery_failed` untuk ditangani admin; sistem tidak boleh mengklaim produk telah terkirim.

### FR-07 — Manual handover
- Bot menampilkan kontak/admin.
- Pertanyaan di luar alur tidak diproses sebagai transaksi.
- Admin dapat melanjutkan percakapan secara manual melalui Telegram.

---

## 6. Status Transaksi

### Status order

| Status | Arti |
|---|---|
| `pending_payment` | Menunggu pembayaran. |
| `paid` | Pembayaran telah tervalidasi. |
| `processing` | Stok sedang dialokasikan dan delivery diproses. |
| `delivered` | Produk berhasil dikirim. |
| `expired` | Batas pembayaran terlewati. |
| `cancelled` | Order dibatalkan. |
| `delivery_failed` | Pembayaran berhasil, tetapi pengiriman gagal dan perlu penanganan admin. |

### Status pembayaran

| Status | Arti |
|---|---|
| `pending` | Menunggu pembayaran. |
| `paid` | Provider mengonfirmasi pembayaran berhasil. |
| `expired` | Tagihan kedaluwarsa. |
| `failed` | Pembayaran gagal. |
| `refunded` | Dana dikembalikan jika provider mendukung dan proses refund dilakukan. |

Status order dan pembayaran disimpan terpisah agar kegagalan pengiriman tidak mengubah fakta bahwa pembayaran berhasil.

---

## 7. Rancangan Database Supabase

Database menggunakan PostgreSQL.

### `categories`
`id uuid PK`, `name text`, `description text nullable`, `sort_order int`, `is_active boolean`, `created_at timestamptz`, `updated_at timestamptz`.

### `products`
`id uuid PK`, `category_id uuid FK`, `name text`, `description text`, `is_active boolean`, `created_at timestamptz`, `updated_at timestamptz`.

### `product_variants`
`id uuid PK`, `product_id uuid FK`, `name text`, `price bigint`, `is_active boolean`, `created_at timestamptz`, `updated_at timestamptz`.

### `product_stocks`
`id uuid PK`, `variant_id uuid FK`, `delivery_payload text`, `status text`, `reserved_order_id uuid nullable`, `delivered_at timestamptz nullable`, `created_at timestamptz`.

Status stok minimal: `available`, `reserved`, `delivered`. `delivery_payload` harus dilindungi dan tidak boleh dibaca melalui endpoint publik.

### `customers`
`id uuid PK`, `telegram_user_id bigint`, `chat_id bigint`, `first_name text nullable`, `username text nullable`, `created_at timestamptz`, `updated_at timestamptz`.

### `telegram_connections`
`id uuid PK`, `business_connection_id text`, `is_enabled boolean`, `rights jsonb`, `connected_at timestamptz`, `updated_at timestamptz`.

Token bot dan secret tidak disimpan sebagai data yang dapat dibaca customer; simpan sebagai environment variable server-side.

### `orders`
`id uuid PK`, `order_number text unique`, `customer_id uuid FK`, `variant_id uuid FK`, `product_name_snapshot text`, `variant_name_snapshot text`, `unit_price bigint`, `quantity int`, `total_amount bigint`, `status text`, `expires_at timestamptz`, `created_at timestamptz`, `updated_at timestamptz`.

### `payments`
`id uuid PK`, `order_id uuid FK`, `provider text`, `provider_reference text`, `amount bigint`, `status text`, `payment_url_or_payload text nullable`, `expires_at timestamptz nullable`, `paid_at timestamptz nullable`, `created_at timestamptz`, `updated_at timestamptz`.

### `webhook_events`
Mencatat event Telegram/payment yang telah diproses untuk deduplikasi. Kolom minimal: `id`, `provider`, `event_id`, `processed_at`, `created_at`. Terapkan unique constraint pada provider + event ID jika tersedia.

### Relasi
- `categories` 1—N `products`
- `products` 1—N `product_variants`
- `product_variants` 1—N `product_stocks`
- `customers` 1—N `orders`
- `product_variants` 1—N `orders`
- `orders` 1—N `payments`

---

## 8. Arsitektur Teknis

### Stack

| Komponen | Teknologi |
|---|---|
| Bahasa | TypeScript |
| Framework | Next.js App Router |
| Runtime | Node.js |
| Database | Supabase PostgreSQL |
| Database client | Supabase JS, server-side |
| Telegram | Telegram Bot API — Business Mode |
| Pembayaran | Satu payment gateway QRIS |
| Hosting | Vercel |
| Version control | GitHub |

### Endpoint aplikasi

| Endpoint | Method | Fungsi |
|---|---|---|
| `/api/telegram/webhook` | POST | Menerima update Telegram. |
| `/api/payment/webhook` | POST | Menerima callback payment gateway. |
| `/api/health` | GET | Pemeriksaan status sederhana (opsional). |

### Struktur folder usulan

```text
telegram-sales-assistant/
├── app/
│   └── api/
│       ├── telegram/webhook/route.ts
│       ├── payment/webhook/route.ts
│       └── health/route.ts
├── lib/
│   ├── supabase/server.ts
│   ├── telegram/client.ts
│   ├── telegram/types.ts
│   ├── payment/provider.ts
│   └── security/webhook.ts
├── services/
│   ├── customer.service.ts
│   ├── catalog.service.ts
│   ├── order.service.ts
│   ├── payment.service.ts
│   └── delivery.service.ts
├── types/
├── supabase/migrations/
├── .env.example
└── package.json
```

### Alur webhook Telegram
1. Telegram mengirim HTTPS POST ke endpoint Vercel.
2. Aplikasi memvalidasi secret token webhook Telegram.
3. Aplikasi memeriksa jenis update dan Business Connection.
4. Aplikasi melakukan deduplikasi berdasarkan `update_id`.
5. Aplikasi memproses pesan dan membaca data dari Supabase.
6. Aplikasi membalas melalui Telegram Bot API dengan Business Connection ID yang sesuai.
7. Hasil pemrosesan dicatat.

Webhook handler harus singkat dan idempotent. Untuk pekerjaan lebih panjang, gunakan job/queue yang sesuai dengan batas runtime platform; jangan mengandalkan proses Node.js yang berjalan selamanya.

### Alur webhook pembayaran
1. Provider mengirim callback ke `/api/payment/webhook`.
2. Aplikasi memvalidasi signature/token resmi provider.
3. Aplikasi mencocokkan referensi, order, dan nominal.
4. Aplikasi mencatat event untuk mencegah pemrosesan ganda.
5. Status pembayaran diperbarui setelah validasi.
6. Sistem mengalokasikan stok dan memproses delivery secara aman.
7. Status pengiriman dicatat dan customer diberi notifikasi.

---

## 9. Keamanan dan Keandalan

1. Simpan token Telegram, Supabase service role key, dan payment secret hanya di environment variables server-side.
2. Aktifkan Supabase Row Level Security pada tabel yang terekspos melalui API.
3. Akses stok dan operasi sensitif hanya melalui backend tepercaya.
4. Validasi secret token webhook Telegram.
5. Validasi signature/token webhook pembayaran dan nominal sesuai dokumentasi provider.
6. Terapkan idempotency untuk update Telegram, event pembayaran, dan pengiriman.
7. Gunakan transaksi/database function untuk alokasi stok agar tidak terjadi double delivery.
8. Jangan menulis token, secret, password, atau payload kredensial produk ke log.
9. Simpan data customer seminimal mungkin.
10. Tentukan strategi backup sesuai kebutuhan dan paket Supabase.

---

## 10. Deployment dan Operasional

### Vercel
- Hubungkan repository GitHub ke Vercel.
- Atur environment variables.
- Konfigurasi domain dan HTTPS.
- Gunakan URL HTTPS Vercel/domain untuk webhook Telegram dan payment gateway.
- Deployment melalui Git push atau mekanisme Vercel.

### Supabase
- Buat project PostgreSQL.
- Jalankan migration dan seed data.
- Konfigurasi RLS/policy.
- Simpan URL dan key sebagai environment variables.
- Tentukan paket sesuai kebutuhan produksi.

### Contoh environment variables

```env
NEXT_PUBLIC_SUPABASE_URL=
SUPABASE_SERVICE_ROLE_KEY=

TELEGRAM_BOT_TOKEN=
TELEGRAM_WEBHOOK_SECRET=

PAYMENT_PROVIDER=
PAYMENT_SERVER_KEY=
PAYMENT_WEBHOOK_SECRET=

APP_BASE_URL=
```

Jangan pernah mengekspos `SUPABASE_SERVICE_ROLE_KEY`, token Telegram, atau payment secret di browser/client bundle.

### Biaya di luar pengembangan
- Vercel Pro jika diperlukan untuk penggunaan komersial.
- Paket Supabase berbayar jika batas free tier tidak mencukupi.
- Domain.
- Biaya transaksi QRIS/payment gateway.
- Biaya/ketentuan akun Telegram Business jika berlaku.
- Layanan pihak ketiga lain yang disetujui klien.

Paket hosting harus mengikuti ketentuan penggunaan komersial provider. Jangan menganggap paket gratis selalu mengizinkan penggunaan komersial atau menjamin operasional tanpa batas.

---

## 11. Kriteria Penerimaan (Acceptance Criteria)

### Telegram
- [ ] Bot dapat dihubungkan ke akun Telegram Business klien.
- [ ] Pesan uji customer diterima oleh webhook.
- [ ] Bot dapat membalas melalui akun Business yang terhubung.
- [ ] Menu utama dan navigasi katalog tampil.
- [ ] Update yang sama tidak membuat balasan/transaksi ganda.

### Katalog dan order
- [ ] Kategori dan produk aktif dapat ditampilkan.
- [ ] Variasi dan harga sesuai data Supabase.
- [ ] Produk nonaktif tidak dapat dipesan.
- [ ] Customer dapat membuat order.
- [ ] Order tersimpan dengan nomor dan total yang benar.

### Pembayaran
- [ ] Sistem membuat instruksi QRIS dari provider yang disepakati.
- [ ] Nominal QRIS sesuai total order.
- [ ] Webhook pembayaran tervalidasi.
- [ ] Callback berulang tidak memproses order lebih dari sekali.
- [ ] Pembayaran gagal/kedaluwarsa tidak memicu delivery.

### Pengiriman
- [ ] Stok hanya dialokasikan ke satu order.
- [ ] Detail produk hanya dikirim setelah pembayaran valid.
- [ ] Pengiriman sukses tercatat.
- [ ] Pengiriman gagal ditandai untuk penanganan admin.

### Deployment
- [ ] Aplikasi dapat diakses melalui HTTPS.
- [ ] Webhook Telegram dan payment gateway terpasang.
- [ ] Secret tidak terekspos di browser/repository.
- [ ] Uji end-to-end dilakukan menggunakan akun dan kredensial uji.

---

## 12. Risiko dan Ketergantungan

| Risiko/ketergantungan | Dampak | Mitigasi |
|---|---|---|
| Akun klien tidak memenuhi syarat Telegram Business | Integrasi utama tidak berjalan sesuai rancangan | Uji koneksi sebelum membangun fitur lain. |
| Izin Business Bot tidak mencukupi | Bot tidak dapat membaca/membalas jenis pesan tertentu | Periksa izin saat koneksi. |
| Akun payment gateway belum aktif | QRIS dan verifikasi tertunda | Klien menyiapkan akun merchant lebih awal. |
| Provider tidak mendukung QRIS dinamis/webhook | Alur pembayaran harus disesuaikan | Verifikasi provider sebelum integrasi. |
| Stok tidak tersedia/tidak valid | Produk tidak dapat dikirim | Validasi stok dan sediakan prosedur admin. |
| Batas paket hosting/database | Gangguan atau biaya tambahan | Pantau penggunaan dan upgrade bila perlu. |
| Perubahan API pihak ketiga | Integrasi dapat terganggu | Uji ulang dan bahas penyesuaian sebagai maintenance/perubahan scope. |

---

## 13. Kepatuhan dan Tanggung Jawab Produk

Klien bertanggung jawab memastikan seluruh produk digital, lisensi, langganan, akun, nomor, dan layanan yang ditawarkan diperoleh serta didistribusikan secara sah dan sesuai ketentuan penyedia layanan serta hukum yang berlaku.

Sistem hanya boleh digunakan untuk mendistribusikan produk atau akses yang dimiliki atau diotorisasi klien. Sistem tidak dirancang untuk:
- Mengirim akun curian atau kredensial yang diperoleh tanpa izin.
- Mengakali pembatasan akses, langganan, atau verifikasi layanan pihak ketiga.
- Menyediakan nomor untuk menghindari proses verifikasi/keamanan platform.
- Mengumpulkan atau menyimpan OTP, password, atau data sensitif customer yang tidak diperlukan.

Produk yang hak distribusinya belum jelas tidak dimasukkan ke katalog produksi sampai klien memastikan otorisasinya.

---

## 14. Estimasi dan Biaya Pengembangan

### Estimasi pengerjaan
**7–10 hari kerja**, dihitung setelah:
- DP diterima.
- Alur final disetujui.
- Akun Telegram Business dapat dihubungkan dan izin diberikan.
- Akun payment gateway tersedia.
- Data katalog, harga, dan stok awal diterima.
- Akses Vercel/Supabase/domain tersedia.

### Biaya pengembangan
**Rp2.000.000 (dua juta rupiah)** sesuai penawaran JagatWebsite.

Skema pembayaran:
- 50% DP: Rp1.000.000.
- 30% setelah fitur utama didemonstrasikan: Rp600.000.
- 20% sebelum serah terima akhir: Rp400.000.

Garansi bug: 14 hari kalender setelah serah terima untuk fitur yang termasuk scope. Penambahan fitur, perubahan alur, gangguan provider, perubahan API pihak ketiga, dan kesalahan data yang dimasukkan klien tidak termasuk garansi bug.

---

## 15. Pertanyaan yang Harus Dikonfirmasi

1. Apakah akun Telegram klien sudah memiliki akses Telegram Business dan dapat menghubungkan bot?
2. Apakah klien bersedia menghubungkan bot dan memberikan izin yang diperlukan?
3. Payment gateway apa yang akan digunakan? Apakah akun merchant sudah aktif?
4. Apakah QRIS harus dinamis dengan nominal otomatis dan callback pembayaran?
5. Bagaimana format produk yang dikirim: kode, credential yang diotorisasi, tautan aktivasi, atau instruksi?
6. Apakah seluruh produk memiliki hak distribusi/otorisasi yang sesuai?
7. Siapa yang memperbarui harga dan stok setelah serah terima?
8. Kontak admin mana yang ditampilkan kepada customer?

---

## 16. Keputusan Produk yang Disarankan

Untuk menjaga MVP sesuai anggaran dan waktu:
- Satu akun Telegram Business dan satu bot.
- Satu payment gateway QRIS.
- Satu variasi produk per order.
- Menu dan auto-reply berbasis alur, bukan AI chatbot.
- Tidak membuat dashboard admin khusus pada tahap pertama.
- Katalog dan stok dikelola melalui Supabase Dashboard/metode input yang disepakati.
- Next.js di Vercel dan Supabase PostgreSQL.
- Proof of concept Telegram Business Connection dilakukan sebelum membangun seluruh sistem.

**Prioritas implementasi pertama:** buktikan pesan customer diterima Next.js melalui webhook dan dapat dibalas melalui Telegram Business Connection. Jika prasyarat ini tidak terpenuhi pada akun klien, rancangan integrasi harus ditinjau ulang sebelum pekerjaan dilanjutkan.

---

*Dokumen ini merupakan PRD awal untuk menyamakan kebutuhan klien dan JagatWebsite. Detail teknis, payment gateway, katalog final, serta alur operasional dapat diperbarui setelah konfirmasi kebutuhan.*

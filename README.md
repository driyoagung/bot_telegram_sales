# Telegram Sales Assistant — JagatWebsite

Backend MVP untuk penjualan melalui Telegram Business, dengan katalog Supabase, pembayaran QRIS Midtrans, dan pengiriman stok digital setelah pembayaran terverifikasi.

## Implementation plan

Urutan ini juga menjadi checklist penyelesaian project:

1. **Pastikan prasyarat akun dan data.** Business Mode opsional jika ingin balasan atas nama akun toko. Untuk transaksi Sandbox tanpa Business, cukup gunakan chat langsung ke bot dan aktifkan QRIS di Midtrans.
2. **Siapkan aplikasi.** Gunakan Node.js 20.9 atau lebih baru, pasang dependency, lalu isi `.env.local`.
3. **Siapkan database.** Buat project Supabase, jalankan migration di `supabase/migrations`, lalu masukkan kategori, produk, variasi, dan stok yang sudah disetujui.
4. **Hubungkan Telegram Business.** Deploy endpoint HTTPS, set webhook, hubungkan bot pada akun Business klien, lalu pastikan update koneksi dan pesan masuk.
5. **Uji auto-reply dan katalog.** Coba menu, kategori, produk, variasi, stok kosong, dan handover admin.
6. **Hubungkan Midtrans sandbox.** Atur QRIS dan URL notifikasi; uji order, nominal QR, signature, callback berulang, callback gagal, dan kedaluwarsa.
7. **Uji delivery.** Pastikan pembayaran valid mengambil satu stok secara atomik, detail terkirim lewat akun Business, dan kondisi gagal tercatat `delivery_failed`.
8. **Siapkan production.** Isi kredensial production, domain HTTPS, environment Vercel, URL notifikasi Midtrans, dan webhook Telegram production.
9. **Serah terima operasional.** Ajarkan admin memperbarui katalog/stok, melihat order, dan menangani order `delivery_failed` di Supabase.

## Yang sudah tersedia di repository

- Next.js 16 App Router + TypeScript.
- Telegram Business webhook, auto-reply menu/katalog/order, dan handover admin.
- Midtrans Core API untuk QRIS dinamis dan webhook pembayaran yang memeriksa signature, order, serta nominal.
- Migration PostgreSQL dengan tabel, RLS, deduplikasi webhook, pembuatan order, serta RPC transaksi untuk alokasi stok dan delivery.
- Order dari callback Telegram menyimpan `update_id`, sehingga pengiriman ulang update yang sama memakai order/QRIS yang sama.
- `.env.example` dan `.env.local` kosong untuk diisi.
- Script `npm run telegram:set-webhook` untuk memasang webhook Telegram setelah aplikasi punya URL HTTPS.

## Environment yang perlu diisi

Isi file `.env.local` yang sudah disiapkan. Jangan kirim nilainya ke chat atau commit file ini. `.env.local` sudah diabaikan Git.

Midtrans boleh dikosongkan saat uji awal. Untuk menguji balasan Telegram, isi variabel Supabase dan Telegram, jalankan migration, lalu pasang webhook. Menu `/start` dan navigasi tetap berjalan; tombol checkout akan memberi tahu bahwa QRIS belum siap sampai kredensial Midtrans diisi.

| Variable | Sumber / catatan |
|---|---|
| `SUPABASE_URL` | Project URL dari Supabase. |
| `SUPABASE_SECRET_KEY` | Secret API key `sb_secret_...` yang disarankan; server-only. Kode juga menerima `SUPABASE_SERVICE_ROLE_KEY` lama sebagai fallback. |
| `TELEGRAM_BOT_TOKEN` | Token dari BotFather. |
| `TELEGRAM_WEBHOOK_SECRET` | Rahasia buatan sendiri, 1–256 karakter; gunakan huruf, angka, `_`, atau `-`. |
| `MIDTRANS_ENVIRONMENT` | `sandbox` saat uji, ubah ke `production` saat live. |
| `MIDTRANS_SERVER_KEY` | Server Key dari environment Midtrans yang sama. |
| `MIDTRANS_SIGNATURE_SECRET` | **Signature Secret Key** dari Midtrans untuk validasi webhook; nilainya berbeda dari Server Key. |
| `MIDTRANS_QRIS_ACQUIRER` | `gopay` atau `airpay_shopee`; pastikan QRIS/acquirer diaktifkan pada akun merchant. Default `gopay`. |
| `ADMIN_CONTACT_URL` | Link HTTPS admin, misalnya `https://t.me/nama_admin`. Boleh kosong; chat tetap bisa diteruskan manual. |
| `ORDER_EXPIRY_MINUTES` | Masa berlaku order. Default 15 menit. Sesuaikan dengan batas acquirer Midtrans. |
| `APP_BASE_URL` | URL aplikasi. Lokal `http://localhost:3000`; untuk memasang webhook harus URL HTTPS publik. |

## Cara mendapatkan kredensial uji

### Supabase

1. Masuk ke [Supabase Dashboard](https://supabase.com/dashboard) dan buat project.
2. Setelah project siap, buka **Connect** atau bagian **Integrations → Data API**, lalu salin **Project URL** ke `SUPABASE_URL`.
3. Buka **Project Settings → API Keys**. Salin **Secret API Key** (`sb_secret_...`) ke `SUPABASE_SECRET_KEY`. Jika project hanya menampilkan key lama, salin `service_role` ke `SUPABASE_SERVICE_ROLE_KEY`; aplikasi mendukung keduanya.
4. Jalankan migration sebelum menguji webhook. Key secret/service role hanya untuk server dan melewati RLS, jadi jangan kirim lewat chat atau masukkan ke browser.

### Telegram

1. Di Telegram, buka **@BotFather**, kirim `/newbot`, lalu ikuti prompt untuk nama bot dan username yang berakhir dengan `bot`.
2. Salin token yang BotFather berikan ke `TELEGRAM_BOT_TOKEN`. Perlakukan token seperti password.
3. Buat secret webhook acak di PowerShell dengan Node.js:

   ```powershell
   node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
   ```

   Salin hasilnya ke `TELEGRAM_WEBHOOK_SECRET`.
4. Di BotFather, buka pengaturan bot melalui `/mybots` dan aktifkan **Business/Secretary Mode** jika tersedia.
5. Setelah aplikasi memiliki URL HTTPS publik, isi `APP_BASE_URL`, lalu jalankan `npm run telegram:set-webhook`. Pemilik akun Telegram Business perlu menghubungkan bot dan memberi hak `can_reply`.

Untuk uji balasan, Midtrans boleh tetap kosong. Telegram Business memerlukan webhook HTTPS publik; `http://localhost:3000` tidak dapat menerima webhook langsung dari Telegram.

## Menjalankan secara lokal

```bash
npm install
npm run dev
```

Buka `http://localhost:3000`. `/api/health` menunjukkan apakah environment inti sudah terisi. Webhook Telegram dan Midtrans tidak dapat diuji dari localhost tanpa URL HTTPS publik.

## Setup Supabase

1. Buat project PostgreSQL di Supabase.
2. Buka SQL Editor dan jalankan `supabase/migrations/202612240001_initial_schema.sql`.
3. Jalankan `supabase/migrations/202612250001_prototype_sandbox_checkout.sql` untuk mengaktifkan checkout chat bot biasa dan order prototype Sandbox tanpa stok.
4. Tinjau lalu jalankan `supabase/catalog_seed.sql` untuk memasukkan nama produk dan harga awal. Semua entri baru tersimpan nonaktif.
5. Aktifkan kategori, produk, dan variasi yang ingin ditampilkan. Untuk checkout sungguhan, isi stok dengan satu `delivery_payload` valid per item. Tabel stok berisi informasi rahasia produk; jangan membuat endpoint publik untuk membacanya.

Migration mengaktifkan RLS pada seluruh tabel dan tidak memberi akses tabel kepada `anon`/`authenticated`. Backend memakai `SUPABASE_SECRET_KEY` (atau key `service_role` lama) di server saja.

## Setup Telegram

1. Buat bot lewat BotFather. Koneksi Business opsional.
2. Jika ingin balasan atas nama akun Telegram toko, aktifkan Business Mode/Secretary Mode dan hubungkan bot dari Telegram Business klien dengan hak `can_reply`.
3. Deploy aplikasi ke URL HTTPS publik.
4. Isi `APP_BASE_URL`, token, dan webhook secret. Jalankan:

   ```bash
   npm run telegram:set-webhook
   ```

   Script mengirim update `message`, `business_connection`, `business_message`, dan `callback_query`.
5. Kirim `/start` ke `@username_bot`. Bot membalas sebagai bot dan checkout dapat berlangsung di chat ini tanpa Telegram Business.
6. Untuk tes mode toko, kirim pesan dari akun Telegram lain ke akun toko yang sudah menghubungkan bot. Pastikan balasan tampil atas nama akun toko.

## Setup Midtrans

1. Aktifkan Core API dan QRIS pada akun merchant.
2. Untuk awal, isi kredensial sandbox dan `MIDTRANS_ENVIRONMENT=sandbox`. Saat stok variasi kosong, tombol prototype Sandbox membuat QRIS simulasi tanpa mengirim produk.
3. Atur HTTP notification URL ke `https://<domain>/api/payment/webhook`.
4. Pastikan notification menggunakan Signature Secret Key yang benar. Aplikasi memvalidasi `signature_key` dengan rumus Midtrans `SHA512(order_id + status_code + gross_amount + Signature Secret Key)`.
5. Jalankan transaksi Sandbox melalui simulator Midtrans. Order prototype tanpa stok hanya mencatat status pembayaran dan tidak mengirim produk.

Saat beralih ke live, ganti seluruh kredensial dengan kredensial production dan ubah `MIDTRANS_ENVIRONMENT=production`.

## Status dan penanganan operasional

- Pembayaran valid yang berhasil memperoleh stok dikirim otomatis dan status order menjadi `delivered`.
- Jika stok habis setelah pembayaran, order menjadi `delivery_failed`; periksa order di tabel `orders` dan lakukan tindak lanjut manual.
- Jika Telegram gagal mengirim produk, order juga menjadi `delivery_failed`, stok tetap reserved untuk order tersebut, dan tidak akan diberikan ke order lain.
- Satu order hanya memiliki satu upaya pengiriman otomatis. Jika server berhenti setelah stok direserve, periksa koneksi Telegram dan order sebelum melakukan tindak lanjut agar payload tidak terkirim dua kali.
- Pembayaran yang masuk setelah order kedaluwarsa tetap dicatat sebagai pembayaran, tetapi tidak memicu pengiriman otomatis.
- Katalog/stock availability yang terlihat customer dapat berubah sebelum pembayaran. Stok dipilih secara atomik setelah pembayaran; jika stok habis pada saat itu, order perlu ditangani admin.

## Pemeriksaan sebelum live

- Chat langsung ke bot dan, bila dipakai, Telegram Business berhasil menerima webhook.
- Variasi nonaktif dan stok kosong tidak dapat dipesan.
- Nominal QRIS sama dengan snapshot order.
- Signature invalid, order tidak ditemukan, dan nominal berbeda tidak memicu delivery.
- Notifikasi Midtrans berulang tidak mengirim stok dua kali.
- Stok satu item tidak dapat dialokasikan ke dua order.
- Delivery gagal tercatat dan tidak diklaim sukses kepada customer.
- Tidak ada secret di repository, log, atau browser bundle.

## Endpoint

| Method | Path | Fungsi |
|---|---|---|
| `POST` | `/api/telegram/webhook` | Update chat langsung, Telegram Business, dan callback menu. |
| `POST` | `/api/payment/webhook` | Notifikasi pembayaran Midtrans. |
| `GET` | `/api/health` | Status aplikasi dan kelengkapan environment inti. |

## Batas MVP

Satu akun Telegram Business, satu variasi per order, pembayaran QRIS Midtrans, katalog dan stok dikelola melalui Supabase, dan tidak ada dashboard admin khusus. Isi katalog hanya setelah hak distribusi produk dipastikan oleh klien.

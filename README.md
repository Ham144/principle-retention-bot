# 🧠 OS Otak: RAM Manager (Spaced Retention Bot)

Aplikasi Next.js App Router & Telegram Bot berbasis SQLite/LibSQL untuk membantu mengelola kapasitas kognitif, mengontrol fokus harian, dan mencegah *Shiny Object Syndrome* menggunakan metode *Spaced Repetition*.

---

## 🛠️ Persiapan & Instalasi

### 1. File Konfigurasi `.env`
Buat berkas `.env` di root direktori dengan isi berikut:
```env
TELEGRAM_BOT_TOKEN=8584977233:AAE67...  # Token Bot Telegram dari BotFather
AUTHORIZED_USER_ID=178533...            # Chat ID Telegram milik Anda
OPENROUTER_API_KEY=sk-or-v1-...         # API Key OpenRouter
CRON_SECRET=be4a...                     # Token pengaman untuk trigger Vercel Cron
```

### 2. Jalankan Dev Server
```bash
npm install
npm run dev
```
Aplikasi dasbor web akan berjalan di `http://localhost:3000`.

---

## ⚡ Fitur Utama & Cara Penggunaan

### 1. Dasbor Web (`http://localhost:3000`)
* **Note Slicing & Categorization:** Masukkan teks riset/curhatan mentah di sidebar kanan. AI akan memilahnya menjadi prinsip/log dan memetakannya otomatis ke thread yang sesuai (`pethalvoid`, `nutra`, `career-search`, atau `personal`).
* **Conflict Guard:** Mencegah prinsip baru yang bertentangan atau duplikat dengan data lama di database. Duplikat akan otomatis dilewati, sementara kontradiksi akan menampilkan panel resolusi *side-by-side*.
* **Konfirmasi Manual:** Jika AI ragu (`confidence: low`) atau mengusulkan thread baru, data ditahan pada panel konfirmasi agar Anda bisa memetakan ulang secara manual sebelum disimpan.
* **Inline Spaced Retention Review:** Pada setiap kartu thread (baik Active, Cold, maupun Sandbox), tombol **"Ulas Prinsip"** akan muncul jika ada prinsip yang jatuh tempo. Klik untuk mereview langsung secara inline tanpa berpindah halaman.
* **Tanya OS Otak (AI Consult):** Panel chat di sidebar kanan untuk berkonsultasi tentang strategi bisnis. AI akan memberikan jawaban dari internet yang disaring ketat di bawah batasan prinsip kustom Anda.
* **Mobile Responsive:** Dasbor ramah seluler, otomatis meramping menjadi satu kolom vertikal saat diakses dari HP.

### 2. Interaksi Bot Telegram
* `/help` - Menampilkan daftar perintah lengkap.
* `/threads` - List semua thread aktif (Hype), standby (On-Demand), dan karantina (Sandbox).
* `/focus` - Membuka inline keyboard untuk mematikan/mengaktifkan thread (Maksimal 3 thread aktif / RAM Slot).
* `/load <id-thread>` - Menghasilkan kontekstual cheat-sheet rangkuman ringkas thread dalam 10 detik.
* `/log <id-thread> <progress>` - Mencatat log kemajuan historis secara instan.
* `/review` atau `/review <id-thread>` - Memulai sesi ulasan hafalan mandiri secara interaktif (bisa `✅ Paham`, `✏️ Edit` balasan langsung, atau `🗑️ Hapus` prinsip).
* `/tanya <pertanyaan>` - Berkonsultasi strategi bisnis dengan AI secara langsung di Telegram.

---

## 🚀 Panduan Deploy & Webhook

### 1. Registrasi Webhook Telegram (Local / Dev)
Karena provider internet di Indonesia memblokir API Telegram (`api.telegram.org`), jalankan VPN di komputer lokal, lalu gunakan `localtunnel` atau `ngrok` untuk expose port `3000`.
Daftarkan webhook dengan memanggil URL Telegram ini di browser:
```
https://api.telegram.org/bot<TELEGRAM_BOT_TOKEN>/setWebhook?url=<URL_TUNNEL_ANDA>/api/telegram-webhook
```

### 2. Deploy ke Vercel (Produksi)
Saat dideploy di Vercel, Telegram Webhook akan berjalan otomatis tanpa VPN.
* Cukup akses endpoint `GET` aplikasi Anda setelah dideploy untuk mendaftarkan webhook otomatis:
  ```
  https://nama-aplikasi-anda.vercel.app/api/telegram-webhook
  ```

### 3. Vercel Cron Scheduler (Daily Repetition)
Vercel secara otomatis membaca file `vercel.json` untuk menjalankan cron job harian pada route `/api/cron/send-principle`.
* Jika ingin trigger manual via Postman/Curl, tambahkan Header `Authorization: Bearer <CRON_SECRET>` atau tambahkan query parameter `?secret=<CRON_SECRET>`.

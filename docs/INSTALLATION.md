# Panduan Instalasi & Deployment

Waktu kira-kira: 20–30 menit. Anda butuh akun Google dan akun GitHub (gratis).

Ringkasan: **Google Sheets** (database) → **Apps Script** (API) → **GitHub Pages** (tampilan).

---

## BAGIAN 1 — BACKEND (Google Sheets + Apps Script)

### STEP 1 — Buat Google Spreadsheet
1. Buka <https://sheets.google.com> → **Kosong (Blank)**.
2. Beri nama **NEO WiFi Analyst DB**. Biarkan kosong; sheet dibuat otomatis nanti.

### STEP 2 — Buat Google Apps Script
1. Di spreadsheet tersebut: **Ekstensi → Apps Script**.
2. Project terbuka (terikat ke spreadsheet). Ubah namanya menjadi **NEO WiFi Analyst API**.

### STEP 3 — Tempel kode backend
Di folder `backend/` ada 5 berkas kode + 1 manifest.

1. Ganti isi `Code.gs` bawaan dengan isi `backend/Code.gs`.
2. Tombol **+** di samping *Files* → **Script**. Buat `Config`, `Database`, `Api`, `Utils` (editor menambah `.gs` sendiri) dan tempel isi berkas yang sesuai.
3. **Project Settings (ikon roda gigi)** → centang **Show "appsscript.json" manifest file in editor**. Kembali ke *Editor*, buka `appsscript.json`, ganti isinya dengan `backend/appsscript.json`. Pada berkas itu ubah `timeZone` bila perlu.
4. Klik **Save**.

### STEP 4 — Jalankan `setupDatabase()`
1. Di editor, pilih fungsi **`setupDatabase`** pada dropdown di atas → **Run**.
2. Pertama kali akan muncul **Authorization required** → *Review permissions* → pilih akun → *Advanced* → *Go to NEO WiFi Analyst API (unsafe)* → **Allow**. (Peringatan ini normal untuk script buatan sendiri; izinnya hanya spreadsheet dan Script Properties.)
3. Buka **Execution log**. Catat dua baris:
   - `Token operator (API_TOKEN): ...`
   - `Token admin (ADMIN_TOKEN): ...`
4. Cek spreadsheet: 9 sheet (CONFIG, USERS, SCANS, NETWORKS, REPORTS, SETTINGS, AUDIT_LOG, DEVICE_INFO, SCAN_SESSIONS) sudah terisi header.

> Simpan kedua token di tempat aman (pengelola kata sandi). Token juga selalu bisa dilihat di *Project Settings → Script Properties*.
>
> Jika script dibuat **dari luar** spreadsheet (script.google.com → New project), tambahkan Script Property `SPREADSHEET_ID` berisi ID spreadsheet (bagian di antara `/d/` dan `/edit` pada URL).

### STEP 5 — Deploy sebagai Web App
1. **Deploy → New deployment**.
2. Ikon roda gigi → **Web app**.
3. **Description:** `v1`
4. **Execute as:** **Me**
5. **Who has access:** **Anyone**
6. **Deploy**.

### STEP 6 — Salin Web App URL
Salin URL berakhiran `/exec`, misalnya
`https://script.google.com/macros/s/AKfy.../exec`.

Cek di browser: `URL?action=ping` → harus tampil
`{"success":true,"data":{"app":"NEO WiFi Analyst","version":"1.0.0",...}}`

> **Setiap kali kode backend diubah**, buat versi baru: *Deploy → Manage deployments → ikon pensil → Version: New version → Deploy*. URL tetap sama.

---

## BAGIAN 2 — FRONTEND (GitHub Pages)

### STEP 7 — Isi `config.js`
Buka `frontend/config.js`:

```js
window.APP_CONFIG = {
  API_URL: 'https://script.google.com/macros/s/XXXX/exec',
  API_TOKEN: '', // biarkan kosong pada situs publik
};
```

Berkas ini **dapat dibaca siapa pun** yang membuka situs. Jangan isi `ADMIN_TOKEN` di sini. Untuk situs privat/intranet, `API_TOKEN` boleh diisi token operator (hak terbatas: simpan/baca scan saja). Cara yang lebih aman: kosongkan dan isi token per perangkat di menu **Pengaturan**.

### STEP 8 — Buat repository GitHub
1. <https://github.com/new> → nama `neo-wifi-analyst` → **Public** (GitHub Pages gratis memerlukan repo publik, kecuali Anda memakai paket berbayar) → **Create**.

### STEP 9 — Unggah proyek
Seluruh isi folder proyek (bukan hanya `frontend/`) perlu diunggah karena workflow ada di `.github/`.

```bash
cd neo-wifi-analyst
git init
git add .
git commit -m "NEO WiFi Analyst"
git branch -M main
git remote add origin https://github.com/USERNAME/neo-wifi-analyst.git
git push -u origin main
```

Tanpa Git: di halaman repo → **Add file → Upload files** → seret semua isi folder (pastikan folder `.github` ikut; jika tidak, buat berkas `.github/workflows/deploy.yml` lewat **Add file → Create new file**).

### STEP 10 — Aktifkan GitHub Pages
1. Repo → **Settings → Pages**.
2. **Build and deployment → Source: GitHub Actions**.
3. Buka tab **Actions** → workflow **Deploy NEO WiFi Analyst** berjalan (tes → deploy). Tunggu hijau (±1 menit).
4. Situs tampil di `https://USERNAME.github.io/neo-wifi-analyst/`.

Setiap `git push` ke `main` otomatis men-deploy ulang; versi cache PWA diganti otomatis dengan SHA commit.

---

## BAGIAN 3 — PENGUJIAN

### STEP 11 — Test API Ping
1. Buka situs → **Pengaturan → Server**.
2. Isi **URL API** (bila belum di `config.js`), **Token operator**, dan opsional **Token admin**, serta nama pengguna.
3. **Tes koneksi (ping)** → muncul *"Server tersambung (versi 1.0.0)"*.
4. **Simpan**.

### STEP 12 — Test Demo Mode
1. **Dashboard → DEMO SCAN**. Muncul progres Scanning → Analyzing → Calculating interference → Generating recommendations → **SCAN SELESAI (14 jaringan)** → **LIHAT HASIL**.
2. Semua halaman memberi banner **DEMO DATA**. Data demo **tidak** dikirim ke Google Sheets (disengaja).
3. **Laporan → EKSPOR PDF** menghasilkan PDF A4 dengan watermark DEMO DATA.

### STEP 13 — Test WiFi scanner pada perangkat yang mendukung

Browser biasa tidak dapat memindai WiFi. Pilih salah satu:

**Opsi 1 — Impor dari laptop (paling mudah)**
- *Windows:* PowerShell → `./tools/scan-windows.ps1` (Windows 11 mungkin meminta *Location services* aktif).
- *Linux:* `sh tools/scan-linux.sh`.
- Di aplikasi: **IMPOR SCAN** → pilih berkas `neo-scan-*.txt`. JSON/CSV juga didukung (lihat `samples/`).
- Data hasil impor disimpan lokal dan, bila token dikonfigurasi, disinkronkan ke Google Sheets.
- Catatan: Windows/Linux memberi sinyal dalam persen. RSSI dihitung sebagai perkiraan dan ditandai `*`.

**Opsi 2 — Aplikasi Android NEO WiFi Scanner (scan langsung)**
1. Instal Android Studio, buka folder `scanner-android/`.
2. Edit `app/src/main/res/values/strings.xml`: ganti `app_url` dengan alamat GitHub Pages Anda (harus `https`, diakhiri `/`).
3. **Build → Build APK(s)** → pasang di ponsel (izinkan *install from unknown sources*).
4. Buka aplikasi → izinkan **Lokasi** (diwajibkan Android untuk membaca hasil scan WiFi) → **SCAN WIFI**.
5. Status berubah menjadi **● Pemindai siap**. Android membatasi frekuensi scan (±4× per 2 menit untuk aplikasi foreground); bila ditolak, hasil cache dipakai dan diberi tanda.

---

## Instal sebagai aplikasi (PWA)

- **Chrome/Edge desktop:** ikon *Install* di address bar.
- **Android Chrome:** menu ⋮ → *Install app* / *Add to Home screen*.
- **iOS Safari:** Share → *Add to Home Screen*.

PWA dapat dibuka offline: dashboard, scan terakhir, dan riwayat tersimpan lokal tetap tersedia.

## Menjalankan lokal

```bash
npm run serve     # http://localhost:8080 (python3 -m http.server)
npm test          # 19 unit test: mesin analisis, backend (tiruan Apps Script), PDF, i18n
npm run test:e2e  # opsional, butuh Playwright + Chromium
```

Service worker dan PWA hanya aktif di `https://` atau `http://localhost`; membuka berkas via `file://` tidak mendukung offline.

## Pembaruan

1. Ubah kode → `git push` → frontend otomatis ter-deploy.
2. Ubah backend → tempel ulang berkas `.gs` → **Deploy → New version**.
3. Pengguna PWA mendapat versi baru pada pembukaan berikutnya (cache baru menggantikan lama).

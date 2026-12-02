# NEO WiFi Analyst

**Professional Wireless Network Analysis**

WiFi Analyzer untuk IT Administrator dan Network Analyst: membaca hasil scan WiFi, menganalisis kepadatan dan interferensi channel di 2.4 / 5 / 6 GHz, memberi rekomendasi channel terbaik, dan membuat laporan PDF A4.

- **Frontend:** HTML5 · CSS3 · JavaScript ES2022 (ES modules, tanpa framework, tanpa build) → **GitHub Pages**
- **Backend:** **Google Apps Script** Web App
- **Database:** **Google Sheets**
- Tanpa Node.js server, Firebase, atau Supabase.

## Project overview

Browser biasa **tidak dapat** memindai WiFi di sekitar perangkat. NEO WiFi Analyst tidak berpura-pura bisa: data nyata datang dari aplikasi pemindai Android, atau dari file hasil scan laptop (impor). Mode demo tersedia untuk uji tampilan dan selalu berlabel **DEMO DATA**. Lihat [WiFi scanning limitations](#wifi-scanning-limitations).

## Features

| Area | Fitur |
|---|---|
| Data | SSID, BSSID, RSSI, channel, frekuensi, band 2.4/5/6 GHz, lebar channel, keamanan, standar 802.11, laju maks, vendor, noise. Data yang tidak ada = `N/A`, tidak pernah dikarang |
| Analisis | Kepadatan channel, overlap (termasuk 40/80/160 MHz), indeks interferensi per AP, kualitas RSSI (ambang dapat diubah), skor kesehatan nirkabel 0–100 |
| Rekomendasi | Skor channel 0–100 per band → **Terbaik, Alternatif, Cadangan** dengan alasan otomatis dari data scan; domain regulasi: Indonesia (bawaan), US, Eropa, Jepang, Custom |
| Visual | Peta channel (kurva per AP), bubble RSSI vs channel, grafik riwayat RSSI, donat skor, badge band |
| Tabel | Cari, filter (band, sinyal, channel), urut, paginasi, modal **Detail WiFi** |
| Laporan | Ekspor PDF A4 profesional, simpan laporan ke Sheets |
| Riwayat | Riwayat scan lokal (IndexedDB) + sinkronisasi ke Google Sheets |
| Perangkat | Info browser/OS/layar/koneksi (tanpa fingerprinting agresif) |
| PWA | Dapat di-install, bekerja offline (dashboard, riwayat, scan terakhir) |
| UI | Responsif (desktop/tablet/ponsel), terang/gelap/sistem, Indonesia + English, aksesibel (keyboard, ARIA, fokus) |

## Architecture

```
GitHub Pages (frontend statis, PWA, IndexedDB) ──POST text/plain──► Apps Script Web App ──► Google Sheets
        ▲
        ├─ Android: NEO WiFi Scanner (WebView + WifiManager)  → scan nyata
        ├─ Impor: netsh / nmcli / CSV / JSON                  → scan nyata dari file
        └─ Demo                                               → berlabel DEMO DATA
```

Rincian: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) · API: [docs/API.md](docs/API.md) · Database: [docs/DATABASE.md](docs/DATABASE.md).

## Requirements

- Akun Google (Sheets + Apps Script) dan akun GitHub
- Browser modern (Chrome/Edge/Firefox/Safari)
- Opsional: Android Studio (membangun aplikasi pemindai), Node.js ≥ 20 (menjalankan tes lokal)

## Struktur proyek

```
frontend/   situs statis (dipublikasikan)      backend/          5 berkas .gs + appsscript.json
scanner-android/  pemindai WiFi Android        tools/            skrip scan Windows/Linux
samples/    contoh berkas impor                tests/            unit + E2E
docs/       dokumentasi                        .github/workflows/deploy.yml
```

## Setup cepat

Panduan lengkap langkah demi langkah: **[docs/INSTALLATION.md](docs/INSTALLATION.md)**.

1. **Google Sheets** — buat spreadsheet kosong.
2. **Google Apps Script** — *Ekstensi → Apps Script*, tempel `backend/*.gs` dan `appsscript.json`.
3. Jalankan **`setupDatabase()`** → catat `API_TOKEN` dan `ADMIN_TOKEN` dari log.
4. **Deploy → New deployment → Web app** · Execute as **Me** · Access **Anyone** → salin URL `/exec`.
5. Isi `frontend/config.js` (`API_URL`).
6. Push ke GitHub (`main`) → **Settings → Pages → Source: GitHub Actions**.
7. Buka `https://USERNAME.github.io/neo-wifi-analyst/` → Pengaturan → *Tes koneksi (ping)*.

Lokal:

```bash
npm run serve       # http://localhost:8080
npm test            # unit test
npm run test:e2e    # E2E (opsional, butuh Playwright)
```

## Configuration

`frontend/config.js`

```js
window.APP_CONFIG = {
  API_URL: 'https://script.google.com/macros/s/XXXX/exec',
  API_TOKEN: '',   // kosong pada situs publik
};
```

> ⚠️ **Rahasia tidak boleh ada di frontend.** Semua yang ada di `config.js` dapat dibaca siapa pun. Jangan taruh `ADMIN_TOKEN` di sana. Jika token harus berada di sisi klien, gunakan **token operator** (hak terbatas: simpan/baca scan) dan lebih baik isi per perangkat lewat menu **Pengaturan**.

Pengaturan pengguna (Pengaturan): URL API, token, mode scanner, regulatory domain, lebar channel target, ambang RSSI, tema (terang/gelap/sistem), auto refresh & interval, demo mode, bahasa.

### Cara kerja skor

- **Skor channel** = `round(100 · e^(−penalti/60))`. Penalti: AP di channel yang sama (×12 · bobot sinyal), channel bertumpang tindih (×18 · bobot · porsi overlap), AP lebar ≥ 40 MHz (×4), kepadatan AP (2 per AP), sinyal tetangga terkuat (×10), noise, dan +3 untuk channel DFS.
  Kategori: ≥ 70 **Baik** · ≥ 50 **Sedang** · ≥ 30 **Padat** · < 30 **Interferensi tinggi**.
- **Interferensi per AP:** jumlah (bobot sinyal tetangga × overlap) pada band yang sama; ≥ 2,5 tinggi, ≥ 1 sedang.
- **Skor kesehatan** = 50% skor channel terbaik tiap band terdeteksi + 30% AP tanpa interferensi tinggi + 20% kekuatan sinyal terkuat. ≥ 85 Excellent · ≥ 70 Good · ≥ 55 Fair · ≥ 35 Poor · < 35 Critical. Ini heuristik untuk membandingkan lingkungan, bukan standar industri.
- **RSSI** (bawaan, dapat diubah): ≥ −50 Excellent · ≥ −60 Good · ≥ −70 Fair · ≥ −80 Weak · lainnya Very Weak.

## Deployment

GitHub Actions (`.github/workflows/deploy.yml`) berjalan pada setiap push ke `main`: jalankan tes → beri versi cache service worker (SHA commit) → publikasikan folder `frontend/` ke GitHub Pages. Backend di-deploy manual di Apps Script (*New version* setiap perubahan).

## API configuration

POST JSON `text/plain` ke URL `/exec` dengan `{ action, token, timestamp, payload }`. Action: `ping`, `saveScan`, `getScans`, `getScan`, `deleteScan`, `saveReport`, `getReports`, `getSettings`, `saveSettings`. Lihat [docs/API.md](docs/API.md).

## Security

- Token di Script Properties (`API_TOKEN` operator, `ADMIN_TOKEN` admin); perbandingan waktu konstan
- Validasi metode, action, JSON, ukuran, ID, tanggal, rentang angka; `timestamp` ≤ 5 menit; rate limit per menit
- Semua teks disimpan sebagai teks murni di Sheets (anti formula injection); SSID di-escape di UI (anti XSS)
- Content-Security-Policy ketat (`script-src 'self'`, tanpa CDN), `referrer: no-referrer`
- Audit log (waktu, action, pengguna, status) tanpa token/isi data; tanpa data sensitif; lokasi hanya disimpan di perangkat
- Data demo tidak pernah dikirim ke server

## PWA

`manifest.json` + `service-worker.js` (cache app shell; jaringan-dulu untuk halaman & `config.js`, cache-dulu untuk aset). Offline: dashboard, scan terakhir, riwayat lokal, halaman `offline.html`. Data disimpan di IndexedDB dan disinkronkan saat online. Hanya aktif di HTTPS/localhost.

## WiFi scanning limitations

- Tidak ada Web API untuk memindai WiFi sekitar. Browser hanya memberi info koneksi (Network Information API, Chromium).
- **Android:** aplikasi `scanner-android` memakai `WifiManager` (butuh izin Lokasi; Android membatasi frekuensi scan).
- **Windows/Linux:** jalankan `tools/scan-windows.ps1` / `tools/scan-linux.sh`, lalu **IMPOR SCAN**. RSSI dari persen adalah perkiraan (ditandai `*`); lebar channel tidak tersedia dari `netsh`.
- **iOS:** tidak ada API scan WiFi untuk aplikasi biasa → gunakan impor.
- Daftar channel per negara dapat berubah; verifikasi ke regulator atau pakai domain *Custom*.
- PDF memakai font standar Latin-1: karakter di luar itu di SSID tampil sebagai `?` di PDF.

## Troubleshooting

Lihat **[docs/TROUBLESHOOTING.md](docs/TROUBLESHOOTING.md)**. Pengujian: **[docs/TESTING.md](docs/TESTING.md)**.

## Catatan versi

Berbeda dari rancangan awal, grafik dan PDF dibuat tanpa Chart.js/jsPDF/html2canvas (SVG dan penulis PDF sendiri) agar offline penuh dan CSP tetap ketat. Berkas CSS/JS berada di `frontend/css` dan `frontend/js`.

---
*Generated by NEO WiFi Analyst*

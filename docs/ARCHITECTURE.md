# Arsitektur NEO WiFi Analyst

*Professional Wireless Network Analysis*

Dokumen ini menjelaskan lima hal: arsitektur, struktur folder, skema database, arsitektur API, serta keterbatasan WiFi scanning beserta solusinya.

## 1. Arsitektur

```
┌──────────────────────────────┐        ┌───────────────────────────────┐
│  Perangkat pengguna          │        │  Google (akun pemilik)        │
│                              │  HTTPS │                               │
│  GitHub Pages  ──► Browser   │ ─────► │  Apps Script Web App (/exec)  │
│  (HTML/CSS/JS statis, PWA)   │  POST  │   ├─ Api.gs   (handler)       │
│   ├─ IndexedDB (cache lokal) │ text/  │   ├─ Code.gs  (routing/auth)  │
│   ├─ Service Worker (offline)│ plain  │   ├─ Utils.gs (validasi,rate) │
│   └─ Mesin analisis (JS)     │        │   └─ Database.gs              │
│                              │        │        │                      │
│  Sumber data scan:           │        │        ▼                      │
│   A  Info browser (terbatas) │        │  Google Sheets (9 sheet)      │
│   B  Jembatan Android native │        │                               │
│   C  Impor file hasil scan   │        │  Script Properties            │
│   D  Demo (berlabel DEMO)    │        │   (API_TOKEN, ADMIN_TOKEN)    │
└──────────────────────────────┘        └───────────────────────────────┘
```

Prinsip utama:

- **Frontend statis.** Tidak ada build step. Folder `frontend/` langsung dipublikasikan oleh GitHub Actions.
- **Backend = Google Apps Script**, **database = Google Sheets**. Tidak memakai Node.js, Firebase, atau Supabase.
- **Offline-first.** Semua scan disimpan di IndexedDB lebih dulu. Sinkronisasi ke server berjalan ketika online dan token tersedia. Bila server tidak terjangkau, data tetap aman secara lokal.
- **Logika dipisah dari UI.** `wifi-analyzer.js`, `channel-engine.js`, dan `recommendation-engine.js` murni (tanpa DOM) sehingga diuji di Node.
- **Tanpa library eksternal saat runtime.** Grafik (SVG) dan PDF (penulis PDF A4 sendiri, font Helvetica standar) dibuat tanpa Chart.js/jsPDF/html2canvas. Alasannya: berjalan offline penuh, tidak ada risiko rantai pasok CDN, dan Content-Security-Policy dapat dikunci ke `script-src 'self'`.

### Modul frontend

| Modul | Tugas |
|---|---|
| `app.js` | Titik masuk: pengaturan, kerangka halaman, status scanner, sinkronisasi |
| `scanner.js` | Deteksi kemampuan scan, jembatan Android, data demo |
| `parsers.js` | Impor JSON / CSV / `netsh` Windows / `nmcli` Linux |
| `wifi-analyzer.js` | Normalisasi data, kualitas RSSI, indeks interferensi per AP, `analyzeNetworks()` |
| `channel-engine.js` | Domain regulasi, band/frekuensi, overlap, skor channel |
| `recommendation-engine.js` | Peringkat channel, alasan otomatis, skor kesehatan |
| `charts.js` | Peta channel, bubble RSSI-vs-channel, grafik garis, donat (SVG) |
| `pdf.js` / `report.js` | Penulis PDF A4 / isi laporan |
| `storage.js` | IndexedDB (scans, reports, kv) dengan cadangan memori |
| `api.js` | Klien Apps Script, antrean sinkronisasi |
| `i18n.js` | Terjemahan Indonesia / English |
| `pages/*.js` | Satu modul per halaman |

## 2. Struktur folder

```
neo-wifi-analyst/
├── frontend/                  ← dipublikasikan ke GitHub Pages
│   ├── index.html             (redirect ke dashboard)
│   ├── dashboard.html  scanner.html  networks.html  channels.html
│   ├── recommendations.html  device.html  history.html  reports.html
│   ├── settings.html  about.html  offline.html
│   ├── config.js              ← URL API (publik)
│   ├── manifest.json  service-worker.js
│   ├── css/    app.css  dashboard.css  scanner.css  responsive.css
│   ├── js/     (modul di atas)  pages/
│   └── assets/icons/
├── backend/                   ← disalin ke Google Apps Script
│   ├── Code.gs  Config.gs  Database.gs  Api.gs  Utils.gs
│   └── appsscript.json
├── scanner-android/           ← aplikasi pembungkus + pemindai WiFi nyata
├── tools/                     ← skrip scan Windows / Linux untuk impor
├── samples/                   ← contoh file impor
├── tests/                     ← unit test (Node) + E2E (Playwright, opsional)
├── docs/                      ← dokumentasi
└── .github/workflows/deploy.yml
```

> Catatan: berkas CSS/JS berada langsung di `frontend/css` dan `frontend/js` (bukan `assets/css`). Halaman tipis (`*.html`) hanya memuat kerangka; konten dirender oleh `js/pages/<halaman>.js`.

## 3. Skema database

Sembilan sheet dibuat otomatis oleh `setupDatabase()`. Rincian kolom ada di [DATABASE.md](DATABASE.md).

`CONFIG` · `USERS` · `SCANS` · `NETWORKS` · `REPORTS` · `SETTINGS` · `AUDIT_LOG` · `DEVICE_INFO` · `SCAN_SESSIONS`

Relasi: `SCANS.id` ← `NETWORKS.scanId`, `SCAN_SESSIONS.scanId`, `REPORTS.scanId`; `SCANS.deviceId` → `DEVICE_INFO.deviceId`.

## 4. Arsitektur API

Satu URL Web App (`.../exec`) menangani `doGet` dan `doPost`.

- **Routing:** `Code.gs` memetakan `action` ke handler di `Api.gs` lewat daftar `ACTIONS` (peran minimum + wajib POST untuk penulisan).
- **Peran:** `public` (hanya `ping`), `operator` (`API_TOKEN`: simpan/baca), `admin` (`ADMIN_TOKEN`: hapus scan, simpan pengaturan server).
- **CORS:** Apps Script tidak melayani preflight `OPTIONS`. Klien memakai `POST` dengan `Content-Type: text/plain` (request sederhana, tanpa preflight) dan `redirect: follow`. Respons selalu JSON `{ success, data }` atau `{ success:false, code, error }`.
- **Pertahanan:** validasi metode, action, ukuran body, JSON, ID, tanggal, rentang angka, token (perbandingan waktu konstan), selisih timestamp ≤ 5 menit, rate limit per menit, penyimpanan teks murni (anti formula injection), `LockService` untuk penulisan, audit log.

Detail: [API.md](API.md).

## 5. Keterbatasan WiFi scanning dan solusinya

**Browser standar tidak bisa memindai WiFi sekitar.** Tidak ada Web API yang memberi daftar SSID/BSSID/RSSI/channel jaringan di sekitar. Yang tersedia hanya Network Information API (di Chromium): tipe koneksi, perkiraan downlink, RTT. Karena itu NEO WiFi Analyst **tidak pernah** memalsukan hasil scan.

Empat mode sumber data:

| Mode | Sumber | Data nyata? | Cara pakai |
|---|---|---|---|
| **A. Info browser** | Network Information API | Hanya info koneksi, bukan daftar jaringan | Halaman *Info Perangkat* |
| **B. Jembatan Android** | Aplikasi `scanner-android` (WebView + `WifiManager`) | **Ya**, lengkap (SSID, BSSID, RSSI, frekuensi, lebar channel, keamanan, standar) | Tombol **SCAN WIFI** |
| **C. Impor** | File JSON/CSV/`netsh`/`nmcli` dari laptop/PC | **Ya**, sesuai isi file | Tombol **IMPOR SCAN** |
| **D. Demo** | 14 jaringan contoh | **Tidak** — selalu berlabel **DEMO DATA** (banner, PDF watermark) | Tombol **DEMO SCAN** |

Jika tombol **SCAN WIFI** ditekan di browser tanpa jembatan, aplikasi menampilkan:
*"Perangkat/browser ini tidak memberikan akses langsung untuk WiFi scanning. Gunakan NEO WiFi Scanner pada perangkat yang mendukung scanning atau import hasil scan."*

Aturan data:

- Nilai yang tidak tersedia ditampilkan `N/A` (disimpan `null`), tidak pernah dikarang.
- RSSI dari persentase (Windows/nmcli) adalah **perkiraan** (`persen/2 − 100`) dan diberi tanda `*`.
- Data demo **tidak** dikirim ke server dan tidak dicampur dengan riwayat nyata.
- Android mewajibkan izin lokasi untuk membaca hasil scan dan membatasi frekuensi scan (hasil cache ditandai).
- iOS tidak menyediakan API scan WiFi untuk aplikasi biasa; gunakan mode impor.

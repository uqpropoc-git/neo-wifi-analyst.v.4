# Skema Database (Google Sheets)

`setupDatabase()` membuat semua sheet berikut beserta header (tebal, latar navy, baris pertama dibekukan). Aman dijalankan ulang: data lama tidak dihapus, header dipulihkan, dan token yang sudah ada tidak diganti.

Seluruh teks ditulis sebagai **teks murni** (diawali apostrof) sehingga SSID seperti `=HYPERLINK(...)` atau `007` tidak dievaluasi/diubah oleh Sheets.

## SCANS
Satu baris per scan.

| Kolom | Keterangan |
|---|---|
| id | ID scan (`scan_...`), unik |
| timestamp | Waktu scan (ISO 8601) |
| deviceId | ID acak perangkat (bukan data pribadi) |
| scanDuration | Durasi scan (ms) |
| networkCount | Jumlah jaringan |
| bestChannel24 / bestChannel5 / bestChannel6 | Channel terbaik per band saat scan |
| createdBy | Nama pengguna (opsional) atau peran |

## NETWORKS
Satu baris per jaringan/BSSID.

| Kolom | Keterangan |
|---|---|
| id | `<scanId>-<nomor>` |
| scanId | Relasi ke SCANS |
| ssid, bssid | BSSID hanya disimpan bila formatnya valid |
| rssi | dBm (−120..0) |
| channel, frequency | Channel dan frekuensi MHz |
| band | `2.4`, `5`, atau `6` |
| width | Lebar channel (MHz) |
| security, standard, maxRate, vendor, noise | Sesuai hasil scan; kosong bila tidak tersedia |
| signalQuality | Persen 0–100 |
| rssiEstimated | `yes` bila RSSI berasal dari persentase |
| centerFrequency | Frekuensi tengah untuk lebar > 20 MHz |

## SCAN_SESSIONS
`scanId, deviceId, source, domain, healthScore, startedAt, durationMs, receivedAt` — metadata sesi: sumber data (`android`, `import`, …), domain regulasi, skor kesehatan.

## DEVICE_INFO
`deviceId, os, browser, deviceType, model, firstSeen, lastSeen` — hanya info umum perangkat. Tidak ada fingerprinting.

## REPORTS
`id, scanId, createdAt, title, summary, recommendation, pdfUrl` — `pdfUrl` hanya diterima bila diawali `https://`.

## SETTINGS
`key, value (JSON), updatedAt, updatedBy` — kunci yang diizinkan: `domain`, `width`, `thresholds`, `custom`.

## CONFIG
`key, value` — `schemaVersion`, `appVersion`.

## USERS
`id, name, role, active, createdAt` — disediakan untuk pencatatan pengguna. Autentikasi saat ini memakai token (lihat [API.md](API.md)); sheet ini tidak dipakai untuk login.

## AUDIT_LOG
`timestamp, action, user, ip, status, detail` — token dan isi data **tidak** dicatat. `ip` berisi `N/A` karena Apps Script tidak menyediakan IP klien. Dibatasi 5.000 baris terakhir.

## Script Properties (bukan di sheet)

| Properti | Isi |
|---|---|
| `API_TOKEN` | Token operator (dibuat otomatis) |
| `ADMIN_TOKEN` | Token admin (dibuat otomatis) |
| `SPREADSHEET_ID` | Opsional; wajib bila script **tidak** dibuat dari dalam spreadsheet |

## Batas

- Satu spreadsheet maksimal 10 juta sel. Dengan 17 kolom × 500 jaringan per scan, kapasitas praktis puluhan ribu scan; hapus scan lama lewat Riwayat Scan (butuh token admin) bila perlu.
- Maksimum 500 jaringan per scan dan 600.000 karakter per request.

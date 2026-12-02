# Referensi API

Base URL: URL Web App Apps Script, diakhiri `/exec`.

## Format respons

```json
{ "success": true,  "data": { } }
{ "success": false, "code": "UNAUTHORIZED", "error": "Token tidak valid untuk action ini" }
```

## Request

**GET** hanya untuk `ping` (dan baca-saja untuk debugging):

```
GET {URL}?action=ping
GET {URL}?action=getScans&token=<API_TOKEN>&timestamp=<epoch ms>&limit=20
```

> Token di URL tercatat di riwayat browser/log. Aplikasi sendiri **selalu memakai POST** untuk semua action selain `ping`.

**POST** (wajib untuk penulisan). Kirim `Content-Type: text/plain;charset=utf-8` agar browser tidak melakukan preflight `OPTIONS` (tidak dilayani Apps Script):

```json
{
  "action": "saveScan",
  "token": "<API_TOKEN>",
  "timestamp": 1764650000000,
  "user": "Budi (opsional)",
  "payload": { }
}
```

Contoh cURL:

```bash
curl -L -X POST "$URL" -H "Content-Type: text/plain" \
  -d "{\"action\":\"getScans\",\"token\":\"$TOKEN\",\"timestamp\":$(date +%s)000,\"payload\":{\"limit\":10}}"
```

## Action

| Action | Peran | Metode | Payload | Hasil `data` |
|---|---|---|---|---|
| `ping` | public | GET/POST | – | `{ app, version, time }` |
| `saveScan` | operator | POST | `{ id, timestamp, deviceId, device, source, scanDuration, domain, healthScore, bestChannel24/5/6, networks[] }` | `{ id, networkCount }` atau `{ id, duplicate:true }` |
| `getScans` | operator | GET/POST | `{ limit? }` (1–200, default 50) | array SCANS, terbaru dulu |
| `getScan` | operator | GET/POST | `{ id }` | scan + `device` + `networks[]` |
| `deleteScan` | **admin** | POST | `{ id }` | `{ id, deleted:true }` |
| `saveReport` | operator | POST | `{ id, scanId, createdAt, title, summary, recommendation, pdfUrl? }` | `{ id }` |
| `getReports` | operator | GET/POST | – | array REPORTS (maks. 200) |
| `getSettings` | operator | GET/POST | – | objek pengaturan |
| `saveSettings` | **admin** | POST | `{ settings: { domain, width, thresholds, custom } }` | `{ saved: [...] }` |

Objek jaringan pada `saveScan.networks[]`:

```json
{ "ssid": "Office-WiFi", "bssid": "02:00:5E:10:00:01", "rssi": -42, "channel": 1,
  "frequency": 2412, "band": "2.4", "channelWidth": 20, "security": "WPA2-Personal",
  "standard": "802.11n", "maxRate": 144, "vendor": null, "noise": null,
  "signalQuality": 100, "rssiEstimated": false, "centerFrequency": null }
```

Aturan: `saveScan` idempoten (kirim ulang aman), menolak `source: "demo"`, dan menulis baris `SCANS` paling akhir sehingga percobaan yang terputus tidak meninggalkan scan setengah jadi.

## Kode error

| Kode | Arti |
|---|---|
| `BAD_REQUEST` | Body bukan JSON valid / terlalu besar / data tidak valid |
| `UNKNOWN_ACTION` | Action tidak dikenal |
| `METHOD_NOT_ALLOWED` | Action penulisan dikirim lewat GET |
| `UNAUTHORIZED` | Token salah atau peran tidak cukup |
| `STALE` | `timestamp` meleset > 5 menit (jam perangkat salah / replay) |
| `RATE_LIMITED` | > 120 permintaan/menit per peran, atau > 30 token salah/menit |
| `BUSY` | Gagal mendapat kunci tulis dalam 20 dtk; coba lagi |
| `NOT_FOUND` | Scan tidak ada |
| `SERVER_ERROR` | Kesalahan internal (detail hanya di log Apps Script) |

## Keamanan token

- Token disimpan di **Script Properties**, bukan di kode.
- `config.js` pada situs publik dapat dibaca siapa saja. **Jangan** menaruh `ADMIN_TOKEN` di sana. Biarkan `API_TOKEN` kosong pada situs publik dan isi token operator per perangkat lewat **Pengaturan**.
- Token operator hanya bisa menyimpan/membaca scan; menghapus data dan mengubah pengaturan server butuh token admin.
- Rotasi token: ubah nilai di *Project Settings → Script Properties*, lalu perbarui di perangkat pengguna.
- Rate limit per peran (Apps Script tidak memberi IP klien).

# Troubleshooting

## Backend / Apps Script

| Gejala | Penyebab & solusi |
|---|---|
| `Sheet X belum ada. Jalankan setupDatabase().` | Fungsi setup belum dijalankan, atau script tidak terikat ke spreadsheet. Jalankan `setupDatabase()`; bila script dibuat dari luar spreadsheet, isi Script Property `SPREADSHEET_ID`. |
| `Spreadsheet tidak ditemukan` | Sama seperti di atas: `SPREADSHEET_ID` belum diisi atau salah. |
| `ping` di browser tampil halaman login Google | Deploy belum **Who has access: Anyone**. *Deploy → Manage deployments → edit → Anyone*. |
| Perubahan kode tidak berpengaruh | Web App memakai **versi** yang di-deploy. *Deploy → Manage deployments → ikon pensil → New version → Deploy*. |
| `Authorization required` / izin ditolak | Jalankan fungsi sekali dari editor dan setujui izin (Advanced → Go to … → Allow). |
| `UNAUTHORIZED` | Token salah, spasi ikut tersalin, atau memakai token operator untuk `deleteScan`/`saveSettings` (butuh token admin). Lihat token di *Project Settings → Script Properties*. |
| `STALE` ("Timestamp tidak valid") | Jam perangkat meleset > 5 menit. Aktifkan sinkronisasi waktu otomatis. |
| `RATE_LIMITED` | Lebih dari 120 permintaan/menit. Tunggu semenit. Cek apakah ada perulangan di klien lain. |
| `BUSY` | Penulisan lain sedang berjalan. Coba lagi beberapa detik. |
| Kuota harian Apps Script habis | Akun Google gratis dibatasi (mis. waktu eksekusi dan jumlah panggilan per hari). Kurangi auto refresh; sinkronisasi hanya terjadi saat ada scan baru. |
| Scan tidak muncul di Sheets | Data demo sengaja tidak dikirim. Pastikan token operator terisi dan lihat sheet `AUDIT_LOG` untuk status OK/FAIL. |

## Frontend / GitHub Pages

| Gejala | Solusi |
|---|---|
| Halaman 404 setelah deploy | Settings → Pages → Source harus **GitHub Actions** (bukan "Deploy from a branch"). Periksa tab Actions. |
| Workflow gagal di langkah test | Jalankan `npm test` lokal; perbaiki tes yang gagal. Deploy sengaja diblokir bila tes merah. |
| Workflow gagal "pages not enabled" | Aktifkan Pages (di atas), lalu *Re-run jobs*. |
| Tampilan lama muncul setelah update | Cache PWA. Muat ulang keras (Ctrl+Shift+R), atau tutup semua tab lalu buka lagi. DevTools → Application → Service Workers → *Unregister*. |
| "Server tidak dapat dihubungi. Data disimpan secara lokal." | URL API salah/kosong, tidak ada internet, atau deployment tidak "Anyone". Tes dengan `URL?action=ping` di tab baru. Data tidak hilang; akan tersinkron kemudian. |
| Kesalahan CORS di console | URL API harus berakhiran `/exec` (bukan `/dev`). Pastikan permintaan berupa POST `text/plain` (sudah default aplikasi). |
| `config.js` tidak terbaca | Periksa tanda kutip dan koma. Berkas harus mengisi `window.APP_CONFIG`. |
| Aplikasi tidak bisa di-install (PWA) | Harus lewat `https://`. Pastikan `manifest.json` dan ikon termuat (DevTools → Application → Manifest). |
| "Penyimpanan browser diblokir: data hilang saat halaman ditutup." | Mode privat/penyimpanan diblokir; data hanya di memori sampai tab ditutup. Gunakan jendela biasa. |

## WiFi scanning

| Gejala | Penjelasan & solusi |
|---|---|
| SCAN WIFI → "Perangkat/browser ini tidak memberikan akses langsung…" | Normal: browser tidak punya API scan WiFi. Pakai aplikasi Android NEO WiFi Scanner atau **IMPOR SCAN**. |
| Scan Android gagal "izin" | Beri izin **Lokasi** (presisi) pada aplikasi dan aktifkan layanan Lokasi di sistem. Android mensyaratkannya untuk membaca hasil scan. |
| Scan Android lambat / hasil sama | Android membatasi scan (±4× per 2 menit). Aplikasi menampilkan banner "Sistem membatasi frekuensi scan: ini hasil tersimpan terakhir dari perangkat." Opsi Pengembang → matikan *Wi-Fi scan throttling* untuk pengujian. |
| 6 GHz kosong | Perangkat/AP tidak mendukung 6 GHz, atau domain regulasi tidak mengizinkannya. |
| `netsh` kosong di Windows 11 | Aktifkan *Location services* untuk aplikasi desktop, lalu jalankan ulang skrip. |
| `nmcli` kosong di Linux | Pastikan NetworkManager aktif dan adaptor WiFi hidup. |
| RSSI bertanda `*` | Windows/nmcli hanya memberi persen; dBm dihitung sebagai perkiraan (`persen/2 − 100`). |
| Lebar channel `N/A` | Format sumber tidak memuatnya (mis. `netsh`). Hanya Android/JSON/CSV yang memberi lebar channel. |
| SSID kosong | Jaringan tersembunyi; ditampilkan sebagai "(SSID tersembunyi)". |
| Channel yang direkomendasikan tidak sesuai aturan negara | Pilih Regulatory Domain yang benar di Pengaturan, atau *Custom* dan isi daftar channel. Aturan radio dapat berubah — verifikasi ke regulator setempat. |

## PDF

| Gejala | Solusi |
|---|---|
| Karakter SSID menjadi `?` | Penulis PDF memakai font standar Latin-1. Emoji/aksara non-Latin di SSID diganti `?` (di aplikasi tetap tampil utuh). |
| Di Android WebView PDF tidak terunduh | Pakai aplikasi NEO WiFi Scanner terbaru: PDF disimpan lewat jembatan ke folder *Download*. |

## Reset

- Hapus data lokal: DevTools → Application → Storage → *Clear site data* (IndexedDB `neo-wifi-analyst`).
- Reset backend: hapus isi sheet (kecuali baris header) atau jalankan ulang `setupDatabase()` setelah menghapus sheet. Token tidak berubah kecuali Script Properties dihapus.

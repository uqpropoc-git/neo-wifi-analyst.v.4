# Menyimpan hasil scan WiFi Windows untuk diimpor ke NEO WiFi Analyst.
# Windows 11 mungkin meminta Location services aktif agar netsh bisa membaca jaringan.
param([string]$Out = "neo-scan-$(Get-Date -Format 'yyyyMMdd-HHmm').txt")
netsh wlan show networks mode=bssid | Out-File -FilePath $Out -Encoding utf8
Write-Host "Tersimpan: $Out  (impor lewat menu IMPORT SCAN)"

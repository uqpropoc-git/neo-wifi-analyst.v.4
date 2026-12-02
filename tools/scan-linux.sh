#!/bin/sh
# Menyimpan hasil scan WiFi Linux (NetworkManager) untuk diimpor ke NEO WiFi Analyst.
out="${1:-neo-scan-$(date +%Y%m%d-%H%M).txt}"
LC_ALL=C nmcli -t -f SSID,BSSID,SIGNAL,CHAN,FREQ,RATE,SECURITY dev wifi list --rescan yes > "$out" &&
  echo "Tersimpan: $out  (impor lewat menu IMPORT SCAN)"

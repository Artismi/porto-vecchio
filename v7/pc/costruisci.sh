#!/bin/bash
# Costruisce l'installabile per PC: copia il gioco (già costruito con build.py) in gioco/ e fa l'installatore.
#   ./costruisci.sh          Windows (setup .exe + zip portatile)
#   ./costruisci.sh linux    Linux (AppImage)
set -e
cd "$(dirname "$0")"
V7=..
rm -rf gioco && mkdir -p gioco
cp "$V7/index.html" "$V7/mondo_cotto.js" "$V7/server.js" "$V7/tag_firme.json" gioco/
cp -r "$V7/assets" gioco/
[ -d node_modules ] || npm install --no-audit --no-fund
if [ "$1" = "linux" ]; then npx electron-builder --linux; else
  npx electron-builder --win
  # l'installatore: NSIS di Linux (quello che electron-builder ha scaricato), niente wine
  N=$(ls -d ~/.cache/electron-builder/nsis/nsis-3* | head -1); chmod +x "$N/linux/makensis"
  NSISDIR="$N" "$N/linux/makensis" -V2 installatore.nsi
fi
ls -la dist

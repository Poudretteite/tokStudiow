#!/usr/bin/env bash
# Budowa APK w kontenerze z Android SDK i NDK (reactnativecommunity/react-native-android), bez niczego
# instalowanego w systemie. Repozytorium jest podłączone tylko do odczytu pod /src, wynik trafia do /out.
# Polecenie: README.md, sekcja „Plik APK (Android)”
set -euo pipefail

rm -rf /build && mkdir -p /build/apps /build/packages
cd /src
# tylko to, czego potrzebuje aplikacja mobilna (bez node_modules z Windowsa i bez plików .env z sekretami serwera)
cp package.json package-lock.json /build/
cp -r packages/shared /build/packages/shared
mkdir -p /build/apps/web && cp apps/web/package.json /build/apps/web/
tar --exclude=node_modules --exclude=android --exclude=ios --exclude=dist -cf - -C apps mobile | tar -xf - -C /build/apps
rm -rf /build/packages/shared/node_modules

cd /build
npm ci --workspace mobile --workspace @tokstudiow/shared --no-audit --no-fund

cd apps/mobile
npx expo prebuild --platform android --no-install --clean
cd android
./gradlew assembleRelease --no-daemon -q

cp app/build/outputs/apk/release/app-release.apk /out/tokstudiow.apk
echo "APK: /out/tokstudiow.apk"

#!/bin/sh
# Builds the website and puts it where Hostinger serves it from.
set -e
cd "$(dirname "$0")/.."
cp frontend/src/catalog.json backend/config/catalog.json
(cd frontend && npm install --legacy-peer-deps --no-audit --no-fund && GENERATE_SOURCEMAP=false npm run build)
rm -rf backend/build && cp -R frontend/build backend/build

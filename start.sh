#!/bin/sh
cd "$(dirname "$0")"
# Build the content (assets/content.js and the Product pages) first. After changing content/, run: node scripts/build.mjs
node scripts/build.mjs || exit 1
(sleep 2; (xdg-open http://localhost:5173 || open http://localhost:5173) >/dev/null 2>&1) &
npx --yes serve -l 5173 .

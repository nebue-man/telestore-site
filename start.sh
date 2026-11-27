#!/bin/sh
cd "$(dirname "$0")"
(sleep 2; (xdg-open http://localhost:5173 || open http://localhost:5173) >/dev/null 2>&1) &
npx --yes serve -l 5173 .

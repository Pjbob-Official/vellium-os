#!/bin/bash
# Preview Vellium Home on the Mac (mock backend): http://localhost:4960/ui/
# Served from the repo root so the brand symlink (ui/brand -> design/lib) resolves.
cd "$(dirname "$0")/.." || exit 1
echo "Vellium Home preview: http://localhost:4960/home/ui/"
exec /usr/bin/python3 -m http.server 4960 --bind 127.0.0.1

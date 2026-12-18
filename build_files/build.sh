#!/bin/bash
# Runs inside the image build, after system_files/ and Vellium Home are copied in.
set -euxo pipefail

# Vellium Home: launcher command + Electron's sandbox helper needs to be setuid root
ln -sf /usr/lib/vellium-home/vellium-home /usr/bin/vellium-home
chown root:root /usr/lib/vellium-home/chrome-sandbox
chmod 4755 /usr/lib/vellium-home/chrome-sandbox
chmod 0755 /usr/libexec/vellium/*

# Name shown in the boot menu and About screens. ID stays Bazzite's so its update tools keep working.
sed -i 's/^NAME=.*/NAME="Vellium OS"/; s/^PRETTY_NAME=.*/PRETTY_NAME="Vellium OS"/' /usr/lib/os-release
grep -q '^VARIANT_ID=' /usr/lib/os-release || echo 'VARIANT_ID=vellium' >> /usr/lib/os-release

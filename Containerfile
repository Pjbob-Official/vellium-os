# Vellium OS image: Bazzite (Fedora Atomic gaming base: Steam, Proton, gamemode,
# MangoHud, drivers) + the Vellium layer. Built in GitHub Actions, not on the Mac.

# --- Vellium Home: package the Electron app for Linux x64 ---
FROM docker.io/library/node:22-bookworm AS home
WORKDIR /src/home
COPY home/ ./
# ui/brand/vellium.js is a symlink into design/ in the repo; put the real file there
RUN rm -f ui/brand/vellium.js
COPY design/lib/vellium.js ui/brand/vellium.js
RUN npm install --no-audit --no-fund \
 && npx --yes @electron/packager@20.3.1 . vellium-home --platform=linux --arch=x64 \
      --out=/out --overwrite --prune=true --ignore='^/test' \
 && mv /out/vellium-home-linux-x64 /out/vellium-home

# --- The OS ---
FROM ghcr.io/ublue-os/bazzite:stable
COPY system_files/ /
COPY --from=home /out/vellium-home /usr/lib/vellium-home
COPY build_files/build.sh /tmp/build.sh
RUN /tmp/build.sh && rm /tmp/build.sh
# checks the image is a valid bootable container (replaces the old ostree container commit)
RUN bootc container lint

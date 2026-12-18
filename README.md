# Vellium OS

A gaming OS for regular PCs that sits next to Windows. Pick Vellium or Windows every time
you turn the computer on, or jump between them from the power menu.

Vellium is built on [Bazzite](https://bazzite.gg) (Fedora Atomic), so Steam, Proton,
gamemode, MangoHud and graphics drivers come ready to go. On top of that it adds its own
layer:

- **Vellium Home**: a controller-friendly launcher with your Steam games, apps and
  emulators in one place, plus Performance Mode and live CPU/GPU stats (`home/`)
- **7 themes**, all dark (Obsidian Chrome by default)
- **Restart into Windows** straight from the power menu
- The VM boot, shutdown and update screens, with a startup jingle (`design/`)

> Status: early. The image builds in GitHub Actions; it has not been installed on real hardware yet.

## Layout

| Path | What |
| --- | --- |
| `Containerfile` | The OS image: Bazzite + Vellium Home + `system_files/` |
| `home/` | Vellium Home (Electron). Preview on any computer: `bash home/dev.sh`, then open http://localhost:4960/home/ui/ |
| `system_files/` | Files copied into the OS (autostart, wallpaper, icons, Windows reboot helper) |
| `design/` | Brand kit (`lib/vellium.js`), boot animations, jingles, themes |
| `.github/workflows/` | `build.yml` builds the image, `iso.yml` makes the USB installer |

## Building

Push to `main` and GitHub Actions builds `ghcr.io/<owner>/vellium-os:latest`. Run
**Build installer ISO** from the Actions tab to get a USB installer.

Some games with kernel anti-cheat (for example Fortnite and Valorant) don't run on any Linux.

// Browser stand-in for the Linux backend, so Vellium Home can be previewed on the Mac.
// Only used when Electron's preload hasn't provided window.vellium.
if (!window.vellium) {
  const now = Date.now() / 1000;
  const h = n => now - n * 3600;
  const GAMES = [
    { id: 'steam:322170', name: 'Geometry Dash', source: 'steam', lastPlayed: h(5), hours: 412 },
    { id: 'app:org.prismlauncher.PrismLauncher', name: 'Minecraft', source: 'app', lastPlayed: h(2), hours: 148, note: 'Prism Launcher' },
    { id: 'app:org.vinegarhq.Sober', name: 'Roblox', source: 'app', lastPlayed: h(30), hours: 96, note: 'Sober' },
    { id: 'steam:960090', name: 'Bloons TD 6', source: 'steam', lastPlayed: h(52), hours: 77 },
    { id: 'steam:105600', name: 'Terraria', source: 'steam', lastPlayed: h(140), hours: 61 },
    { id: 'steam:391540', name: 'Undertale', source: 'steam', lastPlayed: h(300), hours: 22 },
    { id: 'steam:1671210', name: 'Deltarune', source: 'steam', lastPlayed: h(200), hours: 18 },
    { id: 'steam:945360', name: 'Among Us', source: 'steam', lastPlayed: h(600), hours: 9 },
    { id: 'steam:1145360', name: 'Hades', source: 'steam', lastPlayed: h(900), hours: 31 },
    { id: 'steam:413150', name: 'Stardew Valley', source: 'steam', lastPlayed: h(1500), hours: 44 },
    { id: 'steam:367520', name: 'Hollow Knight', source: 'steam', lastPlayed: h(2000), hours: 27 },
    { id: 'steam:1794680', name: 'Vampire Survivors', source: 'steam', lastPlayed: h(2600), hours: 15 },
  ];
  const APPS = [
    { id: 'app:com.valvesoftware.Steam', name: 'Steam', kind: 'quick', color: ['#1b2838', '#2a475e'] },
    { id: 'app:com.discordapp.Discord', name: 'Discord', kind: 'quick', color: ['#5865f2', '#404eed'] },
    { id: 'app:com.obsproject.Studio', name: 'OBS', kind: 'quick', color: ['#302e31', '#151416'] },
    { id: 'app:org.mozilla.firefox', name: 'Browser', kind: 'quick', color: ['#ff7139', '#a8329e'] },
    { id: 'emu:retroarch', name: 'Handheld', kind: 'emulator', count: 36, color: ['#8bac0f', '#306230'] },
    { id: 'emu:snes', name: '16-bit', kind: 'emulator', count: 52, color: ['#6a4bd8', '#2b1b6b'] },
    { id: 'emu:n64', name: '64-bit', kind: 'emulator', count: 18, color: ['#e0a020', '#7a3e00'] },
    { id: 'emu:disc', name: 'Disc era', kind: 'emulator', count: 41, color: ['#5b6b80', '#1d2430'] },
  ];
  let perf = true, cpu = 30, gpu = 60, t0 = performance.now();
  const wobble = (v, lo, hi, s) => Math.max(lo, Math.min(hi, v + (Math.random() - 0.5) * s));
  const load = () => { try { return JSON.parse(localStorage.getItem('vellium-settings')) || {}; } catch (e) { return {}; } };
  window.vellium = {
    mock: true,
    async getSystem() { return { user: 'Player', hostname: 'vellium-preview', version: '0.1.0 (preview on Mac)' }; },
    async getLibrary() { return { games: GAMES.map(g => ({ ...g, art: null })), apps: APPS }; },
    async getMade() {
      return [['Patchwork', 'Windows games on your Mac, instant replay and more', 'mac', ['#1f8f8a', '#0b3b39']],
        ['Breakbox', 'Make beats, chop breaks, Teto sings', 'mac', ['#ff5a36', '#5c1406']],
        ['Soundboard', 'Hotkey sounds straight into Discord', 'mac', ['#7b5cff', '#24126b']],
        ['Keyfall', 'Piano tiles synced to real songs', 'web', ['#38bdf8', '#0c2a4a']],
        ['Phonk Forge', 'Turn any song into a phonk edit', 'web', ['#a855f7', '#2a0b4a']]]
        .map(([name, blurb, type, color]) => ({ id: type + ':' + name, name, blurb, type, color, installed: true, icon: null }));
    },
    async launch(item) { return { ok: true, msg: `Would launch ${item.name} here (Mac preview)` }; },
    async getStats() {
      cpu = wobble(cpu, 8, 95, 14); gpu = wobble(gpu, 10, 99, 16);
      return { cpu, gpu, cpuTemp: 40 + cpu * 0.3, gpuTemp: 45 + gpu * 0.25, ram: { used: 9.2e9 + Math.random() * 2e8, total: 16e9 },
        disk: { used: 412e9, total: 1000e9 }, uptime: (performance.now() - t0) / 1000 + 5400, gpuName: 'Preview GPU', cpuName: 'Preview CPU' };
    },
    async getPerf() { return perf; },
    async setPerf(on) { perf = on; return perf; },
    async getSettings() { return load(); },
    async saveSettings(s) { try { localStorage.setItem('vellium-settings', JSON.stringify(s)); } catch (e) {} return true; },
    async power(action) { return { ok: true, msg: action === 'desktop' ? 'Would close Home and show the desktop (Mac preview)' : `Would ${action} here (Mac preview)` }; },
  };
}

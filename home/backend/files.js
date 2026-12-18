// Vellium Files engine (Mac + Linux): list, search, recent, detected categories and file actions.
// Writes are only allowed inside the home folder and external drives; removing = Move to Trash.
const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const os = require('os');
const { execFile } = require('child_process');

const HOME = () => process.env.HOME || os.homedir();
const isMac = process.platform === 'darwin';
const run = (cmd, args, opts = {}) => new Promise((res, rej) => execFile(cmd, args, { timeout: 120000, ...opts }, (e, out, err) => (e ? rej(new Error(String(err || e.message).trim())) : res(String(out)))));

// ---------- what kind of file is this ----------
const KINDS = {
  image: /\.(png|jpe?g|gif|webp|heic|heif|bmp|tiff?|svg|avif)$/i,
  video: /\.(mp4|mov|m4v|mkv|webm|avi)$/i,
  audio: /\.(mp3|m4a|aac|wav|flac|ogg|aiff?)$/i,
  doc: /\.(pdf|docx?|pages|key|numbers|pptx?|xlsx?|rtf|odt|ods|odp|txt|md|csv)$/i,
  code: /\.(js|mjs|ts|jsx|tsx|json|html?|css|py|java|kt|lua|luau|cpp|c|h|hpp|m|mm|swift|rs|go|sh|zsh|toml|ya?ml|xml|gradle|mcfunction|ini|cfg|log)$/i,
  archive: /\.(zip|7z|rar|tar|gz|tgz|bz2|xz|dmg|pkg|jar|geode|mrpack|mcpack|mcworld|mcaddon)$/i,
};
function kindOf(name, isDir) {
  if (isDir) return /\.app$/i.test(name) ? 'app' : 'folder';
  for (const [k, re] of Object.entries(KINDS)) if (re.test(name)) return k;
  return 'other';
}
const TEXTY = /\.(txt|md|csv|json|js|mjs|ts|jsx|tsx|html?|css|py|java|kt|lua|luau|cpp|c|h|hpp|m|mm|swift|rs|go|sh|zsh|toml|ya?ml|xml|gradle|mcfunction|ini|cfg|log|properties)$/i;

async function entry(full, name) {
  try {
    const st = await fsp.stat(full);
    const isDir = st.isDirectory();
    return { name: name || path.basename(full), path: full, isDir, size: isDir ? null : st.size, mtime: st.mtimeMs, kind: kindOf(name || path.basename(full), isDir) };
  } catch (e) { return null; }
}

// ---------- safety ----------
function canWrite(p) {
  const r = path.resolve(p), h = HOME();
  const inHome = r === h || r.startsWith(h + path.sep);
  const onDrive = isMac ? r.startsWith('/Volumes/') : (r.startsWith('/media/') || r.startsWith('/run/media/') || r.startsWith('/mnt/'));
  // never the app's own Library internals or the Trash itself
  const blocked = [path.join(h, 'Library', 'Containers'), path.join(h, '.Trash')].some(b => r === b || r.startsWith(b + path.sep));
  return (inHome || onDrive) && !blocked;
}
function guard(...paths) { for (const p of paths.flat()) if (!canWrite(p)) throw new Error(`Vellium Files can't change ${p}`); }

// ---------- reading ----------
async function list(dir, opts = {}) {
  const names = await fsp.readdir(dir);
  const out = [];
  await Promise.all(names.filter(n => opts.hidden || !n.startsWith('.')).map(async n => { const e = await entry(path.join(dir, n), n); if (e) out.push(e); }));
  return out;
}
const SKIP_DIRS = new Set(['node_modules', '.git', 'Library', '.Trash', '.cache', '.npm', '.gradle', '.m2', '.toolchain', 'dist', 'build', '__pycache__', '.venv', 'venv', 'Caches']);
// walk a folder tree, calling visit(full, name, dirent) for files; stops at limits
async function walk(root, visit, { maxDepth = 6, maxEntries = 150000, deadline = Date.now() + 8000, hidden = false } = {}) {
  let seen = 0;
  const go = async (dir, depth) => {
    if (depth > maxDepth || seen > maxEntries || Date.now() > deadline) return;
    let ds; try { ds = await fsp.readdir(dir, { withFileTypes: true }); } catch (e) { return; }
    for (const d of ds) {
      if (seen++ > maxEntries || Date.now() > deadline) return;
      if (!hidden && d.name.startsWith('.')) continue;
      const full = path.join(dir, d.name);
      if (d.isDirectory()) {
        if (await visit(full, d.name, d, true) === 'skip') continue;
        if (!SKIP_DIRS.has(d.name) && !/\.app$/i.test(d.name)) await go(full, depth + 1);
      } else if (d.isFile()) await visit(full, d.name, d, false);
    }
  };
  await go(root, 0);
}
async function search(root, q, opts = {}) {
  const needle = q.toLowerCase(), hits = [];
  await walk(root, async (full, name, d, isDir) => { if (hits.length < 300 && name.toLowerCase().includes(needle)) hits.push(full); }, { maxDepth: 8, hidden: opts.hidden });
  return (await Promise.all(hits.map(p => entry(p)))).filter(Boolean);
}
const RECENT_ROOTS = () => ['Desktop', 'Documents', 'Downloads', 'Music', 'Movies', 'Pictures', 'Videos'].map(d => path.join(HOME(), d));
async function recent(limit = 24) {
  const all = [];
  for (const r of RECENT_ROOTS()) {
    await walk(r, async (full, name, d, isDir) => { if (!isDir) all.push(full); }, { maxDepth: 3, maxEntries: 20000, deadline: Date.now() + 2500 });
  }
  // real files only: skip app internals like Apple Music's library database
  const es = (await Promise.all(all.filter(p => !/\/Music\/Music\//.test(p)).map(p => entry(p)))).filter(e => e && e.kind !== 'other');
  return es.sort((a, b) => b.mtime - a.mtime).slice(0, limit);
}
async function readText(p) {
  const fh = await fsp.open(p, 'r');
  try { const buf = Buffer.alloc(64 * 1024); const { bytesRead } = await fh.read(buf, 0, buf.length, 0); return buf.subarray(0, bytesRead).toString('utf8'); } finally { await fh.close(); }
}
async function biggest(root = HOME(), limit = 60) {
  const big = [];
  await walk(root, async (full, name, d, isDir) => {
    if (isDir) return;
    try { const st = await fsp.stat(full); if (st.size > 20e6) big.push({ full, size: st.size }); } catch (e) {}
  }, { maxDepth: 10, maxEntries: 300000, deadline: Date.now() + 15000, hidden: true });
  big.sort((a, b) => b.size - a.size);
  return (await Promise.all(big.slice(0, limit).map(b => entry(b.full)))).filter(Boolean);
}

// ---------- detected categories (only what the user actually has) ----------
const CATEGORY_INFO = {
  clips: 'Screenshots & clips', music: 'Music', pictures: 'Pictures', videos: 'Videos', downloads: 'Downloads',
  mods: 'Mods', saves: 'Game worlds & saves', documents: 'Documents & school', projects: 'Projects', archives: 'Installers & archives',
};
let catCache = null, catRunning = null;
const cacheFile = () => path.join(HOME(), isMac ? 'Library/Caches/Vellium/files-categories.json' : '.cache/vellium/files-categories.json');
async function scanCategories() {
  const h = HOME(), cats = Object.fromEntries(Object.keys(CATEGORY_INFO).map(k => [k, []]));
  const add = (k, p) => cats[k].push(p);
  const isShot = n => /^(Screen ?Shot|Screenshot|CleanShot|Screen Recording)/i.test(n);
  // general sweep of the home folder
  await walk(h, async (full, name, d, isDir) => {
    if (isDir) {
      // a project = a folder with notes or code metadata, near the top of home
      const depth = path.relative(h, full).split(path.sep).length;
      if (depth <= 2 && ['CLAUDE.md', 'package.json', '.git', 'build.gradle', 'pom.xml', 'Cargo.toml'].some(f => fs.existsSync(path.join(full, f)))) { add('projects', full); return 'skip'; }
      if (fs.existsSync(path.join(full, 'level.dat'))) { add('saves', full); return 'skip'; }
      return;
    }
    const inDownloads = full.startsWith(path.join(h, 'Downloads') + path.sep);
    if (inDownloads && path.dirname(full) === path.join(h, 'Downloads')) add('downloads', full);
    if (isShot(name) || full.startsWith(path.join(h, 'Movies', 'Patchwork') + path.sep)) return add('clips', full);
    if (/\.(geode|mrpack|mcpack|mcaddon|mcworld)$/i.test(name) || (/\.jar$/i.test(name) && /[/\\]mods[/\\]/i.test(full))) return add('mods', full);
    if (KINDS.audio.test(name)) return add('music', full);
    if (KINDS.image.test(name)) return add('pictures', full);
    if (KINDS.video.test(name)) return add(full.startsWith(path.join(h, 'Movies') + path.sep) ? 'clips' : 'videos', full);
    if (KINDS.doc.test(name) && !/\.(md|txt|csv|log)$/i.test(name)) return add('documents', full);
    if (/\.(zip|7z|rar|dmg|pkg)$/i.test(name)) add('archives', full);
  }, { maxDepth: 6, maxEntries: 250000, deadline: Date.now() + 20000 });
  // game folders the sweep skips (they live in Library / AppData-style places)
  const extra = isMac
    ? [['Library/Application Support/minecraft/mods', 'mods'], ['Library/Application Support/minecraft/saves', 'saves'], ['Library/Application Support/minecraft/screenshots', 'clips'], ['Library/Application Support/ModrinthApp/profiles', 'mods']]
    : [['.minecraft/mods', 'mods'], ['.minecraft/saves', 'saves'], ['.minecraft/screenshots', 'clips'], ['.local/share/PrismLauncher/instances', 'mods']];
  for (const [rel, k] of extra) {
    const root = path.join(h, rel);
    if (!fs.existsSync(root)) continue;
    await walk(root, async (full, name, d, isDir) => {
      if (k === 'saves' && isDir && fs.existsSync(path.join(full, 'level.dat'))) { add('saves', full); return 'skip'; }
      if (k === 'mods' && !isDir && /\.(jar|geode|mrpack)$/i.test(name)) add('mods', full);
      if (k === 'clips' && !isDir && KINDS.image.test(name)) add('clips', full);
    }, { maxDepth: 4, maxEntries: 30000, deadline: Date.now() + 4000 });
  }
  const out = [];
  for (const [k, paths] of Object.entries(cats)) {
    const uniq = [...new Set(paths)];
    if (!uniq.length) continue;
    out.push({ id: k, name: CATEGORY_INFO[k], count: uniq.length, paths: uniq });
  }
  catCache = { at: Date.now(), cats: out };
  try { await fsp.mkdir(path.dirname(cacheFile()), { recursive: true }); await fsp.writeFile(cacheFile(), JSON.stringify(catCache)); } catch (e) {}
  return catCache;
}
async function categories() {
  if (!catCache) { try { catCache = JSON.parse(await fsp.readFile(cacheFile(), 'utf8')); } catch (e) {} }
  const stale = !catCache || Date.now() - catCache.at > 10 * 60 * 1000;
  if (stale && !catRunning) catRunning = scanCategories().finally(() => { catRunning = null; });
  if (!catCache) await catRunning;
  return { scanning: !!catRunning, cats: catCache.cats.map(c => ({ id: c.id, name: c.name, count: c.count })) };
}
async function categoryItems(id) {
  if (!catCache) await categories();
  const c = catCache.cats.find(x => x.id === id);
  if (!c) return [];
  const es = (await Promise.all(c.paths.slice(0, 4000).map(p => entry(p)))).filter(Boolean);
  return es.sort((a, b) => b.mtime - a.mtime);
}

// ---------- actions ----------
async function freeName(dir, name) {
  const ext = path.extname(name), base = ext ? name.slice(0, -ext.length) : name;
  let n = name, i = 1;
  while (fs.existsSync(path.join(dir, n))) n = `${base} copy${i > 1 ? ' ' + i : ''}${ext}`, i++;
  return n;
}
async function rename(p, newName) {
  if (!newName || /[/\\]/.test(newName)) throw new Error('That name has a slash in it');
  const dest = path.join(path.dirname(p), newName);
  guard(p, dest);
  if (fs.existsSync(dest)) throw new Error(`${newName} already exists here`);
  await fsp.rename(p, dest);
  return dest;
}
async function newFolder(dir, name = 'untitled folder') {
  guard(dir);
  const n = await freeName(dir, name);
  await fsp.mkdir(path.join(dir, n));
  return path.join(dir, n);
}
async function copy(srcs, destDir) {
  guard(destDir);
  const out = [];
  for (const s of srcs) {
    const dest = path.join(destDir, await freeName(destDir, path.basename(s)));
    await fsp.cp(s, dest, { recursive: true, errorOnExist: true, force: false, preserveTimestamps: true });
    out.push(dest);
  }
  return out;
}
async function move(srcs, destDir) {
  guard(srcs, destDir);
  const out = [];
  for (const s of srcs) {
    if (path.resolve(destDir) === path.dirname(path.resolve(s))) continue;
    if ((path.resolve(destDir) + path.sep).startsWith(path.resolve(s) + path.sep)) throw new Error("Can't move a folder into itself");
    const dest = path.join(destDir, await freeName(destDir, path.basename(s)));
    try { await fsp.rename(s, dest); } catch (e) {
      if (e.code !== 'EXDEV') throw e;
      // different drive: copy, and only then remove the original (to the Trash, not deleted)
      await fsp.cp(s, dest, { recursive: true, errorOnExist: true, force: false, preserveTimestamps: true });
      await require('electron').shell.trashItem(s);
    }
    out.push(dest);
  }
  return out;
}
async function trash(paths) {
  guard(paths);
  const { shell } = require('electron');
  for (const p of paths) await shell.trashItem(p);
  return true;
}
async function zip(paths) {
  guard(paths);
  const dir = path.dirname(paths[0]);
  const name = await freeName(dir, paths.length === 1 ? path.basename(paths[0]) + '.zip' : 'Archive.zip');
  const dest = path.join(dir, name);
  if (isMac && paths.length === 1) await run('ditto', ['-c', '-k', '--sequesterRsrc', '--keepParent', paths[0], dest]);
  else await run('zip', ['-r', '-q', dest, ...paths.map(p => path.basename(p))], { cwd: dir });
  return dest;
}
async function unzip(p) {
  guard(p);
  const dir = path.dirname(p);
  const out = path.join(dir, await freeName(dir, path.basename(p).replace(/\.zip$/i, '')));
  await fsp.mkdir(out);
  if (isMac) await run('ditto', ['-x', '-k', p, out]); else await run('unzip', ['-q', p, '-d', out]);
  return out;
}
async function openTerminal(dir) {
  if (isMac) await run('open', ['-a', 'Terminal', dir]);
  else for (const [cmd, args] of [['kgx', ['--working-directory', dir]], ['konsole', ['--workdir', dir]], ['gnome-terminal', ['--working-directory', dir]], ['x-terminal-emulator', []]]) {
    try { await run(cmd, args, { cwd: dir }); break; } catch (e) {}
  }
  return true;
}
async function openPath(p) { const err = await require('electron').shell.openPath(p); if (err) throw new Error(err); return true; }
async function folderSize(p) {
  let total = 0;
  await walk(p, async (full, name, d, isDir) => { if (!isDir) try { total += (await fsp.stat(full)).size; } catch (e) {} }, { maxDepth: 30, maxEntries: 400000, deadline: Date.now() + 10000, hidden: true });
  return total;
}
function places() {
  const h = HOME();
  const base = [['Home', h], ['Desktop', 'Desktop'], ['Documents', 'Documents'], ['Downloads', 'Downloads'], ['Music', 'Music'], ['Pictures', 'Pictures'], [isMac ? 'Movies' : 'Videos', isMac ? 'Movies' : 'Videos']]
    .map(([n, p]) => ({ name: n, path: path.isAbsolute(p) ? p : path.join(h, p) })).filter(x => fs.existsSync(x.path));
  if (isMac) base.push({ name: 'Applications', path: '/Applications' });
  const vols = [];
  const vroot = isMac ? '/Volumes' : '/media/' + os.userInfo().username;
  try { for (const n of fs.readdirSync(vroot)) { const p = path.join(vroot, n); if (!isMac || !fs.lstatSync(p).isSymbolicLink()) vols.push({ name: n, path: p }); } } catch (e) {}
  return { home: h, places: base, drives: vols };
}

// one entry point for IPC: files(op, ...args)
const OPS = { list, search, recent, readText, biggest, categories, categoryItems, rename, newFolder, copy, move, trash, zip, unzip, openTerminal, openPath, folderSize, places, entry };
async function files(op, ...args) {
  if (!OPS[op]) throw new Error('unknown files op ' + op);
  return OPS[op](...args);
}
module.exports = { files, canWrite, kindOf };

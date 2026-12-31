// What the web version of HexaMail needs from the browser. Called from src/web.rs.

export const less_motion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

// ---------- What stays on this device ----------
const db = new Promise((ok, no) => {
  const r = indexedDB.open("hexamail", 1);
  r.onupgradeneeded = () => r.result.createObjectStore("all");
  r.onsuccess = () => ok(r.result);
  r.onerror = () => no(r.error);
});
async function work(mode, run) {
  const t = (await db).transaction("all", mode), out = run(t.objectStore("all"));
  await new Promise((ok, no) => { t.oncomplete = ok; t.onerror = t.onabort = () => no(t.error); });
  return out;
}
const warn = (e) => console.warn("This browser keeps nothing:", e);
export async function store_all() {
  try {
    const [k, v] = await work("readonly", (s) => [s.getAllKeys(), s.getAll()]);
    // Without this the browser may throw it away when it needs room.
    if (k.result.length) navigator.storage?.persist?.().catch(() => {});
    return k.result.flatMap((key, i) => [key, v.result[i]]);
  } catch (e) { warn(e); return []; }
}
export const store_put = (key, bytes) => { const b = bytes.slice(); work("readwrite", (s) => s.put(b, key)).catch(warn); };
export const store_drop = (key) => { work("readwrite", (s) => s.delete(key)).catch(warn); };

// ---------- Connections, which only the Android app has ----------
// One thing at a time on each line; the app answers through hexaWire.
const lines = new Map();
let turn = 0;
globalThis.hexaWire = (id, bad, data) => {
  const l = lines.get(id);
  lines.delete(id);
  if (l) bad ? l.no(bad) : l.ok(data);
};
const ask = (id, run) => new Promise((ok, no) => { lines.set(id, { ok, no }); run(); });
const pack = (b) => {
  let t = "";
  for (let i = 0; i < b.length; i += 8192) t += String.fromCharCode(...b.subarray(i, i + 8192));
  return btoa(t);
};
export const wire_can = () => !!globalThis.Droid?.wireOpen;
export async function wire_open(host, port, tls) {
  const id = ++turn;
  await ask(id, () => Droid.wireOpen(id, host, port, tls));
  return id;
}
export const wire_secure = (id) => ask(id, () => Droid.wireSecure(id));
export async function wire_write(id, bytes) {
  const all = bytes.slice(), step = 3 << 17;
  for (let at = 0; at < all.length; at += step) await ask(id, () => Droid.wireWrite(id, pack(all.subarray(at, at + step))));
}
export async function wire_read(id) {
  const t = atob(await ask(id, () => Droid.wireRead(id)));
  return Uint8Array.from(t, (c) => c.charCodeAt(0));
}
export const wire_close = (id) => {
  hexaWire(id, "The connection was closed");
  globalThis.Droid?.wireClose(id);
};
export async function fetch_file(url) {
  let r;
  try {
    r = await fetch(globalThis.Droid ? "/net?u=" + encodeURIComponent(url) : url, { cache: "no-store" });
  } catch { throw globalThis.Droid ? "the server cannot be reached" : "this server does not let websites read it. The app can."; }
  if (!r.ok) throw `the server says ${r.status}`;
  return new Uint8Array(await r.arrayBuffer());
}

// Keys only count while the canvas has the focus. After a pause or another app it may have lost it.
const awake = () => {
  const on = document.activeElement;
  if (!on || on === document.body || on === document.documentElement) document.getElementById("app")?.focus({ preventScroll: true });
};
addEventListener("keydown", awake, true);
addEventListener("focus", awake);

export const can_back = (on) => { globalThis.hexaCanBack = on };

export function pick_files(done) {
  const i = document.createElement("input");
  i.type = "file";
  i.multiple = true;
  i.style.display = "none";
  i.onchange = async () => {
    const all = [...i.files];
    i.remove();
    for (const f of all) {
      const b = await f.arrayBuffer().catch(() => undefined);
      if (b) done(f.name, new Uint8Array(b));
    }
  };
  i.oncancel = () => i.remove();
  document.body.append(i);
  i.click();
}
export function download(name, bytes) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([bytes], { type: "application/octet-stream" }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}

// Shortcuts that belong to the app and not to the browser.
addEventListener("keydown", (e) => { if ((e.ctrlKey || e.metaKey) && ["f", "n", "r", "1", "2", "3", "Enter"].includes(e.key)) e.preventDefault(); }, true);
addEventListener("contextmenu", (e) => e.preventDefault());

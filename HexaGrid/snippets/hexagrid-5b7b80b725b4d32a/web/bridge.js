// What the web version of HexaGrid needs from the browser. Called from src/ui/web.rs.
// Files never leave the computer: they are read and written in the page itself.

export function pick_file(done) {
  const i = document.createElement("input");
  i.type = "file";
  i.accept = ".hexagrid,.hexa,.xlsx,.xlsm,.xls,.xlsb,.ods,.csv,.tsv,.json,.txt";
  i.style.display = "none";
  i.onchange = async () => {
    const f = i.files[0];
    i.remove();
    if (!f) return;
    // Without content, the app says that the file cannot be opened.
    const b = await f.arrayBuffer().catch(() => undefined);
    done(f.name, b && new Uint8Array(b));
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

export function print_page(html) {
  // Set by the Android app, where pages cannot print.
  if (globalThis.Droid?.print) return void globalThis.Droid.print(html);
  document.getElementById("print")?.remove();
  const f = document.createElement("iframe");
  f.id = "print";
  // No scripts can run in the printed page.
  f.sandbox = "allow-same-origin allow-modals";
  f.style.cssText = "position:fixed;right:0;bottom:0;width:1px;height:1px;border:0;opacity:0";
  f.srcdoc = html;
  f.onload = () => f.contentWindow.print();
  document.body.append(f);
}

export function read_clipboard(done) {
  const p = navigator.clipboard?.readText ? navigator.clipboard.readText() : Promise.reject();
  p.then((t) => done(t), () => done(undefined));
}

export const is_mac = () => /Mac|iPhone|iPad/.test(navigator.userAgent);

export const less_motion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

export function get_setting(key) {
  try { return localStorage.getItem(key) ?? undefined; } catch { return undefined; }
}
export function set_setting(key, value) {
  try { localStorage.setItem(key, value); } catch { /* private window or full */ }
}

// Title, and a warning before a tab with unsaved work closes.
let dirty = false;
export function set_state(title, unsaved) {
  document.title = title;
  dirty = unsaved;
}
addEventListener("beforeunload", (e) => {
  if (dirty) e.preventDefault();
});

// Unsaved work, one entry per tab. Each open tab holds a lock with its name, so
// an entry without a lock was left by a tab that did not close normally.
const id = crypto.randomUUID();
const db = new Promise((ok, no) => {
  const r = indexedDB.open("hexagrid", 1);
  r.onupgradeneeded = () => r.result.createObjectStore("work");
  r.onsuccess = () => ok(r.result);
  r.onerror = () => no(r.error);
});
async function work(mode, run) {
  try {
    const s = (await db).transaction("work", mode).objectStore("work");
    return await new Promise((ok, no) => {
      const r = run(s);
      r.onsuccess = () => ok(r.result);
      r.onerror = () => no(r.error);
    });
  } catch (e) {
    console.warn("Crash recovery is not available:", e);
  }
}
export const store_work = (bytes) => void work("readwrite", (s) => s.put({ time: Date.now(), bytes }, id));
export const clear_work = () => void work("readwrite", (s) => s.delete(id));
export const discard_work = (key) => void work("readwrite", (s) => s.delete(key));

/** Returns [key, time, bytes, key, time, bytes, ...] for work left behind. */
export async function left_work() {
  if (!navigator.locks) return [];
  navigator.locks.request("hexagrid-" + id, () => new Promise(() => {}));
  const held = new Set((await navigator.locks.query()).held.map((l) => l.name));
  const out = [];
  for (const key of (await work("readonly", (s) => s.getAllKeys())) ?? []) {
    if (held.has("hexagrid-" + key)) continue;
    const w = await work("readonly", (s) => s.get(key));
    if (w) out.push(key, new Date(w.time).toLocaleString(), w.bytes);
  }
  return out;
}

// Shortcuts that belong to the spreadsheet and not to the browser.
// Copy, cut and paste are left alone, since they need the browser's own events.
addEventListener("keydown", (e) => {
  const k = e.key.toLowerCase();
  const ctrl = e.ctrlKey || e.metaKey;
  const own = ctrl
    ? (e.shiftKey ? "lsz;:=+" : "abdfghiloprsuyz015;=+-").includes(k) || k === "enter" || k === " "
    : ["f1", "f3", "f9"].includes(k) || (e.altKey && ["=", "arrowdown", "enter"].includes(k));
  if (own) e.preventDefault();
}, true);

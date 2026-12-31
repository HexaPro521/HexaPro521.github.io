// What the app needs from its surroundings: storage, file dialogs and a text field.
//
// In a browser, notes are kept in IndexedDB. In the Android app, `HexaAndroid`
// (see MainActivity.java) keeps them in the app's private files instead.

const android = globalThis.HexaAndroid;

// ---- storage ----

let idb;
let db;
const files = new Map();
let error;
let writing = 0;

const toBase64 = (bytes) => {
  let text = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    text += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  }
  return btoa(text);
};

const fromBase64 = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

const request = (r) =>
  new Promise((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });

export async function init() {
  if (android) return;
  if (navigator.locks) {
    // Each tab holds all notes in memory, so two tabs would overwrite each other.
    const alone = await new Promise((resolve) => {
      navigator.locks.request("hexanotes", { ifAvailable: true }, (lock) => {
        resolve(!!lock);
        return lock ? new Promise(() => {}) : undefined;
      });
    });
    if (!alone) {
      throw new Error("HexaNotes is already open in another tab. Close it, then reload this page.");
    }
  }
  const open = indexedDB.open("hexanotes", 1);
  open.onupgradeneeded = () => {
    open.result.createObjectStore("state");
    open.result.createObjectStore("files");
  };
  idb = await request(open);
  const tx = idb.transaction(["state", "files"]);
  const names = request(tx.objectStore("files").getAllKeys());
  const contents = request(tx.objectStore("files").getAll());
  db = await request(tx.objectStore("state").get("db"));
  const loaded = await contents;
  (await names).forEach((name, i) => files.set(name, loaded[i]));
  // Ask the browser not to clear the notes when the disk gets full.
  navigator.storage?.persist?.().catch(() => {});
}

function put(store, key, value) {
  writing += 1;
  const done = (e) => {
    writing -= 1;
    if (e) {
      error = `Your changes could not be saved in this browser: ${e.message ?? e}`;
      wake();
    }
  };
  try {
    const tx = idb.transaction(store, "readwrite", { durability: "strict" });
    tx.objectStore(store).put(value, key);
    tx.oncomplete = () => done();
    tx.onabort = () => done(tx.error ?? "storage is full");
  } catch (e) {
    done(e);
  }
}

export function read_db() {
  if (!android) return db;
  const text = android.read("notes.db");
  return text ? fromBase64(text) : undefined;
}

export function write_db(bytes) {
  // `bytes` is a view into the app's memory, so it has to be copied.
  if (android) androidWrite("notes.db", bytes);
  else put("state", "db", bytes.slice());
}

export function read_file(name) {
  if (!android) return files.get(name);
  const text = android.read(`attachments/${name}`);
  return text ? fromBase64(text) : undefined;
}

export function write_file(name, bytes) {
  if (android) {
    androidWrite(`attachments/${name}`, bytes);
  } else {
    files.set(name, bytes.slice());
    put("files", name, files.get(name));
  }
}

function androidWrite(name, bytes) {
  const problem = android.write(name, toBase64(bytes));
  if (problem) error = `Your changes could not be saved: ${problem}`;
}

export function take_error() {
  const e = error;
  error = undefined;
  return e;
}

// ---- picking and saving files ----

const incoming = [];
let current;
// Kept here because the browser may discard an unused element while its dialog is open.
let input;

export function pick(accept) {
  input = document.createElement("input");
  input.type = "file";
  input.multiple = true;
  input.accept = accept;
  input.onchange = async (e) => {
    for (const file of e.target.files) {
      try {
        incoming.push({ name: file.name, bytes: new Uint8Array(await file.arrayBuffer()) });
      } catch (e) {
        error = `Could not read ${file.name}: ${e.message}`;
      }
    }
    wake();
  };
  input.click();
}

export function next_incoming() {
  current = incoming.shift();
  return !!current;
}

export const incoming_name = () => current.name;
export const incoming_bytes = () => current.bytes;

export function save_file(name, mime, bytes) {
  if (android) {
    android.saveAs(name, mime, toBase64(bytes));
    return;
  }
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([bytes.slice()], { type: mime }));
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}

// ---- text field for touch screens ----

const area = document.getElementById("editor");
let changed = false;
let place = "";

area.addEventListener("input", () => {
  changed = true;
  wake();
});

export function editor_place(x, y, w, h, size, color, caret) {
  const next =
    `display:block;left:${x}px;top:${y}px;width:${w}px;height:${h}px;` +
    `font-size:${size}px;color:${color};caret-color:${caret}`;
  if (next !== place) area.style.cssText = place = next;
}

export function editor_hide() {
  if (place) area.style.cssText = place = "";
}

export function editor_set(text) {
  area.value = text;
  changed = false;
}

export function editor_changed() {
  const was = changed;
  changed = false;
  return was;
}

export function editor_fade(ms) {
  area.animate([{ opacity: 0 }, { opacity: 1 }], { duration: ms, easing: "ease-out" });
}

export const editor_text = () => area.value;
export const editor_start = () => area.selectionStart;
export const editor_end = () => area.selectionEnd;
export const editor_select = (start, end) => area.setSelectionRange(start, end);
export const editor_focus = () => area.focus({ preventScroll: true });

// ---- page ----

let wake = () => {};

const forced = new URLSearchParams(location.search).has("touch");
export const is_touch = () => forced || matchMedia("(pointer: coarse)").matches;

export const reduced_motion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

export function set_page_color(color, dark) {
  document.documentElement.style.background = color;
  document.querySelector("meta[name=theme-color]").content = color;
  android?.setBars(color, dark);
}

export function listen(onWake, flush, back) {
  wake = onWake;
  // The page may be closed without further notice once it is hidden.
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") flush();
  });
  addEventListener("pagehide", flush);
  addEventListener("beforeunload", (e) => {
    flush();
    if (writing) e.preventDefault();
  });
  // Shortcuts the browser would otherwise act on as well.
  addEventListener("keydown", (e) => {
    const key = e.code.replace(/^(Key|Digit)/, "");
    const command = e.ctrlKey || e.metaKey;
    const ours =
      key === "F1" ||
      (command && !e.altKey && ["B", "I", "E", "K", "F", "M", "Backslash"].includes(key)) ||
      (command && e.shiftKey && ["X", "7", "8", "9"].includes(key)) ||
      (e.altKey && !command && ["N", "1", "2", "3", "ArrowUp", "ArrowDown"].includes(key));
    if (ours) e.preventDefault();
  }, { capture: true });
  globalThis.hexaFlush = flush;
  globalThis.hexaBack = back;
}

export function ready() {
  document.getElementById("status").remove();
}

export function failed(message) {
  document.getElementById("status").textContent = message;
}

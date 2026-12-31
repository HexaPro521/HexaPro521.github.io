"use strict";
// Opens the app in the link: "#1." and the app as JSON, compressed and written in the letters of a link,
// or "#2.", its length, and the same as digits, which make a smaller QR code. src/link.rs makes it.
const note = document.getElementById("note");
function bytes(t) {
  if (t.startsWith("#1.")) return Uint8Array.from(atob(t.slice(3).replaceAll("-", "+").replaceAll("_", "/")), (c) => c.charCodeAt(0));
  const [, length, digits] = /^#2\.(\d{1,6})\.(\d+)$/.exec(t) ?? [];
  if (!digits || Math.ceil(length * 8 / 13) * 4 !== digits.length) throw new Error("no app");
  const b = new Uint8Array(Number(length));
  for (let i = 0, at = 0, all = 0, n = 0; i < digits.length; i += 4) {
    all = all << 13 | Number(digits.slice(i, i + 4)); n += 13;
    while (n >= 8 && at < b.length) { n -= 8; b[at++] = all >> n; all &= (1 << n) - 1; }
  }
  return b;
}
async function unpack(t) {
  const b = bytes(t);
  const r = new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream("deflate"))).body.getReader();
  // A short link could unpack into something endless.
  const parts = [];
  for (let n = 0; ;) { const { done, value } = await r.read(); if (done) break; if ((n += value.length) > 2e7) throw new Error("too large"); parts.push(value); }
  return JSON.parse(await new Blob(parts).text());
}
// The first letter of the app in its colour, for the Home Screen.
function icon(name, color) {
  const c = document.createElement("canvas"), g = c.getContext("2d");
  c.width = c.height = 180;
  [g.fillStyle, g.font, g.textAlign, g.textBaseline] = [color, "600 104px system-ui, sans-serif", "center", "middle"];
  g.fillRect(0, 0, 180, 180);
  g.fillStyle = "#fff";
  g.fillText(([...name.trim()][0] ?? "A").toUpperCase(), 90, 96);
  return c.toDataURL();
}
async function start() {
  const app = await unpack(location.hash), name = String(app.id || "App"), store = "hexamaker:" + name;
  let kept = null;
  try { kept = localStorage.getItem(store); } catch { /* private window */ }
  const page = await (await fetch("page.html")).text();
  const safe = (v) => JSON.stringify(v).replaceAll("<", "\\u003c");
  // The frame has no storage of its own, so the page around it keeps what the app remembers.
  const shim = `<script>Object.defineProperty(window, "localStorage", { value: { getItem: () => ${safe(kept)}, setItem: (k, v) => parent.postMessage({ keep: v }, "*") } })<\/script>`;
  const [head, rest] = page.split("@TITLE@"), [middle, end] = rest.split("@APP@");
  const f = document.createElement("iframe");
  f.title = name;
  f.setAttribute("sandbox", "allow-scripts allow-popups allow-popups-to-escape-sandbox");
  f.allow = "clipboard-write; autoplay";
  f.srcdoc = [head, "App", middle.replace("<body>", "<body>" + shim), safe(app), end].join("");
  addEventListener("message", (e) => {
    if (e.source !== f.contentWindow || typeof e.data?.keep !== "string" || e.data.keep.length > 2e6) return;
    try { localStorage.setItem(store, e.data.keep); } catch { /* private window or full */ }
  });
  f.onload = () => { note.hidden = true; note.style.display = "none"; f.focus(); };
  document.title = name;
  const meta = document.createElement("meta");
  [meta.name, meta.content] = ["apple-mobile-web-app-title", name];
  document.head.append(meta);
  const c = /^#[0-9a-f]{6}$/i.test(app.accent) ? app.accent : "#4f7fd0";
  document.querySelector("link[rel=apple-touch-icon]").href = document.querySelector("link[rel=icon]").href = icon(name, c);
  document.body.style.background = app.dark ? "#1e1e20" : "#fff";
  document.body.append(f);
}
start().catch((e) => { console.warn(e); note.textContent = "This link holds no app, or part of it is missing. Ask for the link again."; });
addEventListener("hashchange", () => location.reload());
// Keeps this page, so that the app also starts without the internet.
if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("run-sw.js", { scope: "run.html" }).catch((e) => console.warn(e));

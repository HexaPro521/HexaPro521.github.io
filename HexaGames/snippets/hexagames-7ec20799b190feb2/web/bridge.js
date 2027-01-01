// What the web version of HexaGames needs from the browser. Called from src/web.rs.

// Five numbers for each tone: start, pitch at its start and end, length, wave.
let ac = null, voices = 0;
export function play_tones(all) {
  try { ac ??= new AudioContext() } catch { return }
  ac.resume();
  for (let i = 0; i + 4 < all.length && voices < 24; i += 5) {
    const o = ac.createOscillator(), g = ac.createGain(), at = ac.currentTime + all[i], end = at + all[i + 3];
    o.type = ["sine", "triangle", "square", "sawtooth"][all[i + 4]];
    o.frequency.setValueAtTime(all[i + 1], at);
    o.frequency.linearRampToValueAtTime(all[i + 2], end);
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime([0.4, 0.4, 0.12, 0.2][all[i + 4]], at + 0.005);
    g.gain.linearRampToValueAtTime(0, end);
    o.connect(g).connect(ac.destination);
    voices++;
    o.onended = () => { voices-- };
    o.start(at);
    o.stop(end);
  }
}

export const less_motion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

export function get_setting(key) {
  try { return localStorage.getItem(key) ?? undefined; } catch { return undefined; }
}
export function set_setting(key, value) {
  try { localStorage.setItem(key, value); } catch { /* private window or full */ }
}

// The right button sets flags.
addEventListener("contextmenu", (e) => e.preventDefault());

// ---------- Turning the phone to steer ----------
// How far it leans to the right, in degrees, whichever way it is held. NaN until the sensor says something.
let leaning = NaN, listening = false, asked = false, awake_lock;
const leans = (e) => {
  if (e.beta == null || e.gamma == null) return;
  const b = e.beta * Math.PI / 180, g = e.gamma * Math.PI / 180;
  // Where "up" is, seen from the phone, and which way the right side of the picture is.
  const up = [-Math.cos(b) * Math.sin(g), Math.sin(b)];
  const a = (screen.orientation?.angle ?? globalThis.orientation ?? 0) * Math.PI / 180;
  const side = -(up[0] * Math.cos(a) - up[1] * Math.sin(a));
  leaning = Math.asin(Math.max(-1, Math.min(1, side))) * 180 / Math.PI;
};
export const tilt_lean = () => leaning;
export const tilt_can = () => navigator.maxTouchPoints > 0 && "DeviceOrientationEvent" in globalThis;
// iPhones only let a touch ask for the sensor.
const ask = () => {
  if (!listening || asked) return;
  asked = true;
  globalThis.DeviceOrientationEvent?.requestPermission?.().then((a) => {
    asked = a !== "default";
    // Who listened before the permission hears nothing.
    removeEventListener("deviceorientation", leans);
    if (listening) addEventListener("deviceorientation", leans);
  }).catch(() => { asked = false });
};
addEventListener("touchend", ask, true);
addEventListener("click", ask, true);
const stay = () => {
  globalThis.Droid?.awake?.(listening);
  if (!listening || document.hidden) return;
  // Nobody touches the screen all the time, and it must not go dark.
  navigator.wakeLock?.request("screen").then((l) => { listening ? awake_lock = l : l.release() }).catch(() => {});
};
document.addEventListener("visibilitychange", stay);
export function tilt_want(on) {
  if (on === listening) return;
  listening = on;
  (on ? addEventListener : removeEventListener)("deviceorientation", leans);
  if (on) { stay(); return }
  leaning = NaN;
  stay();
  awake_lock?.release().catch(() => {});
  awake_lock = undefined;
}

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

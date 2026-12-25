// The audio thread: runs the engine and passes its output to the speakers.
const FRAMES = 4096; // MAX in platform/engine/src/lib.rs

class Hexa extends AudioWorkletProcessor {
  constructor(options) {
    super();
    const module = new WebAssembly.Module(options.processorOptions.wasm);
    this.w = new WebAssembly.Instance(module, { env: { progress: () => 1 } }).exports;
    this.w.start(sampleRate);
    this.seen = 0; // commands carried out
    this.blocks = 0;
    this.busy = 0; // milliseconds spent since the last report
    this.load = 0;
    this.mic = null; // interleaved samples waiting to be sent
    this.peak = 0;
    this.port.onmessage = (e) => {
      try {
        this.receive(e.data);
      } catch (err) {
        this.port.postMessage({ error: String(err) });
      }
    };
  }
  put(data) {
    const p = this.w.alloc(data.byteLength);
    new Uint8Array(this.w.memory.buffer, p, data.byteLength).set(new Uint8Array(data));
    return [p, data.byteLength];
  }
  receive(m) {
    if (m.t === 'command') {
      this.w.command(m.kind, m.a, m.b, m.c);
      this.seen++;
    } else if (m.t === 'project') {
      this.w.project(...this.put(m.data));
    } else if (m.t === 'source') {
      this.w.source(m.id, m.sr, m.channels, ...this.put(m.data));
    } else if (m.t === 'font') {
      const name = this.put(m.name);
      this.w.font(...name, ...this.put(m.data));
    }
  }
  process(inputs, outputs) {
    const t = Date.now();
    const out = outputs[0], n = out[0].length;
    const beat = this.w.beat();
    const p = this.w.process(n);
    const memory = this.w.memory.buffer;
    out[0].set(new Float32Array(memory, p, n));
    if (out[1]) out[1].set(new Float32Array(memory, p + FRAMES * 4, n));
    this.record(inputs[0], n, beat);

    this.busy += Date.now() - t;
    this.blocks++;
    const every = Math.max(1, Math.round((sampleRate / n) / 60));
    if (this.blocks % every === 0) {
      // Clock ticks are whole milliseconds, so only an average means anything.
      const span = (every * n * 1000) / sampleRate;
      this.load += (this.busy / span - this.load) * 0.03;
      this.busy = 0;
      const at = this.w.state(), len = this.w.state_len();
      const s = new Float64Array(this.w.memory.buffer, at, len);
      const state = new Float64Array(len + 2);
      state.set([this.seen, s[0], s[1], s[2], this.load]);
      state.set(s.subarray(3), 5);
      this.port.postMessage({ state }, [state.buffer]);
    }
    return true;
  }
  record(input, n, beat) {
    if (!input || !input.length) return;
    const ch = Math.min(input.length, 2);
    for (let c = 0; c < ch; c++) for (const s of input[c]) this.peak = Math.max(this.peak, Math.abs(s));
    const on = this.w.rolling() === 3;
    if (on) {
      if (!this.mic) this.mic = { beat, ch, data: [] };
      // The channel count may change while recording; the first one is kept.
      const m = this.mic;
      for (let i = 0; i < n; i++) for (let c = 0; c < m.ch; c++) m.data.push(input[Math.min(c, ch - 1)][i]);
    }
    if (this.blocks % 8 === 0 || !on) {
      const m = this.mic;
      if (m && m.data.length) {
        this.port.postMessage({ mic: Float32Array.from(m.data), beat: m.beat, ch: m.ch, peak: this.peak });
        m.data = [];
      } else if (this.peak) {
        this.port.postMessage({ peak: this.peak });
      }
      this.peak = 0;
      if (!on) this.mic = null;
    }
  }
}
registerProcessor('hexa', Hexa);

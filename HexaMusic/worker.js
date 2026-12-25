// One background job: importing, exporting or processing audio.
onmessage = async ({ data: { wasm, fonts, task } }) => {
  try {
    const progress = (x) => (postMessage({ progress: x }), 1);
    const { instance } = await WebAssembly.instantiate(wasm, { env: { progress } });
    const w = instance.exports;
    const put = (d) => {
      const p = w.alloc(d.byteLength);
      new Uint8Array(w.memory.buffer, p, d.byteLength).set(d);
      return [p, d.byteLength];
    };
    for (const [name, data] of fonts) w.font(...put(new TextEncoder().encode(name)), ...put(data));
    const n = w.run(...put(task));
    const done = new Uint8Array(w.memory.buffer, w.result(), n).slice();
    postMessage({ done }, [done.buffer]);
  } catch (e) {
    postMessage({ error: String(e) });
  }
};

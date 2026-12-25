// What the program asks of the browser. The other half is src/platform/web.rs.
const hexa = (() => {
  let app = null; // functions exported by the program
  let engine = null; // bytes of engine.wasm
  const wake = () => app && app.hexa_wake();
  const say = (kind, text) => app && app.hexa_message(kind, text);

  // ------------------------------------------------------------- storage
  let db = null;
  let names = new Set();
  let writing = 0;
  let second = false; // another tab already looks after the session
  const files = (mode) => db.transaction('files', mode).objectStore('files');
  const session = (key) => second && key === 'session.hexa';
  const done = (r) => new Promise((ok, no) => ((r.onsuccess = () => ok(r.result)), (r.onerror = () => no(r.error))));
  async function openStorage() {
    try {
      const r = indexedDB.open('hexamusic', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('files');
      db = await done(r);
      names = new Set(await done(files('readonly').getAllKeys()));
    } catch (e) {
      console.warn('No storage:', e);
    }
  }
  const claimSession = () =>
    new Promise((ok) => {
      if (!navigator.locks) return ok();
      navigator.locks.request('hexamusic-session', { ifAvailable: true }, (lock) => {
        second = !lock;
        ok();
        return lock && new Promise(() => {}); // held until the tab closes
      });
    });

  function store(key, data) {
    if (session(key)) return;
    if (!db) return say(3, 'Not saved: this browser does not allow storage here. Use "Save a copy as a file" instead.');
    if (key.startsWith('projects/')) navigator.storage?.persist?.();
    writing++;
    const t = db.transaction('files', 'readwrite');
    t.objectStore('files').put(data, key);
    t.oncomplete = () => (writing--, names.add(key));
    t.onabort = () => {
      writing--;
      say(3, `Not saved: ${t.error?.name === 'QuotaExceededError' ? 'the browser is out of storage space' : t.error}. Use "Save a copy as a file" instead.`);
    };
  }
  async function fetchFile(id, key) {
    if (session(key)) return app.hexa_files(id, [], []);
    try {
      const d = db && (await done(files('readonly').get(key)));
      if (!d && key.startsWith('projects/')) say(2, `${key.slice(9)} is no longer stored in this browser`);
      app.hexa_files(id, d ? [key.split('/').pop()] : [], d ? [d] : []);
    } catch (e) {
      say(2, `Cannot read ${key}: ${e}`);
      app.hexa_files(id, [], []);
    }
  }
  function getText(key) {
    const t = localStorage.getItem('hexamusic.' + key);
    if (!t || !second) return t ?? undefined;
    const v = JSON.parse(t);
    delete v.session;
    return JSON.stringify(v);
  }
  function setText(key, v) {
    if (second) return;
    try {
      localStorage.setItem('hexamusic.' + key, v);
    } catch (e) {
      console.warn(e);
    }
  }
  let dirty = false;
  addEventListener('beforeunload', (e) => {
    app?.hexa_hidden();
    if (writing || (dirty && (second || !db))) e.preventDefault();
  });
  document.addEventListener('visibilitychange', () => document.hidden && app?.hexa_hidden());

  // --------------------------------------------------------------- files
  function pick(id, accept, many) {
    const i = document.createElement('input');
    i.type = 'file';
    i.multiple = many;
    // Phones grey out types they do not know, so there everything is offered.
    if (!matchMedia('(pointer: coarse)').matches) i.accept = accept;
    i.onchange = async () => {
      const list = [...i.files];
      app.hexa_files(id, list.map((f) => f.name), await Promise.all(list.map(async (f) => new Uint8Array(await f.arrayBuffer()))));
    };
    i.click();
  }
  function deliver(name, data) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([data]));
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    say(1, `Downloaded ${name}`);
  }

  // ---------------------------------------------------------------- jobs
  const fonts = new Map();
  const jobs = new Map();
  function runTask(id, task) {
    const w = new Worker('worker.js');
    const end = (data, error) => {
      cancelTask(id);
      app.hexa_done(id, data, error);
    };
    w.onmessage = ({ data: m }) => (m.progress !== undefined ? app.hexa_progress(id, m.progress) : end(m.done ?? new Uint8Array(), m.error));
    w.onerror = (e) => end(new Uint8Array(), e.message || 'failed');
    w.postMessage({ wasm: engine, fonts: [...fonts], task }, [task.buffer]);
    jobs.set(id, w);
  }
  function cancelTask(id) {
    jobs.get(id)?.terminate();
    jobs.delete(id);
  }

  // --------------------------------------------------------------- sound
  let ctx = null;
  let node = null;
  let queue = [];
  let error = '';
  let last = null; // newest report from the engine
  let devs = [];
  const send = (m) => (node ? node.port.postMessage(m) : queue.push(m));

  function audioOpen(output, buffer) {
    audioClose();
    try {
      ctx = new AudioContext({ latencyHint: buffer ? buffer / 48000 : 'balanced' });
    } catch (e) {
      error = `The browser cannot play sound: ${e.message}`;
      return -1;
    }
    if (!ctx.audioWorklet) {
      error = 'Browsers only allow sound for pages opened over https';
      return -1;
    }
    const mine = ctx;
    const sink = devs.find((d) => d.kind === 'audiooutput' && d.label === output);
    if (sink && ctx.setSinkId) ctx.setSinkId(sink.deviceId).catch((e) => say(2, `Cannot use ${output}: ${e.message}`));
    ctx.audioWorklet
      .addModule('worklet.js')
      .then(() => {
        if (ctx !== mine) return;
        node = new AudioWorkletNode(ctx, 'hexa', { numberOfInputs: 1, outputChannelCount: [2], processorOptions: { wasm: engine } });
        node.onprocessorerror = () => {
          error = 'The sound engine stopped';
          wake();
        };
        node.port.onmessage = ({ data }) => heard(data);
        node.connect(ctx.destination);
        for (const [name, data] of fonts) sendFont(name, data);
        queue.forEach((m) => node.port.postMessage(m));
        queue = [];
      })
      .catch((e) => {
        error = `The sound engine did not start: ${e.message}`;
        wake();
      });
    resume();
    return ctx.sampleRate;
  }
  function audioClose() {
    micStop();
    ctx?.close();
    ctx = node = last = null;
    queue = [];
    error = '';
  }
  // Browsers keep pages silent until the user does something.
  const resume = () => ctx?.state === 'suspended' && ctx.resume();
  for (const e of ['pointerdown', 'pointerup', 'touchend', 'keydown']) addEventListener(e, resume, true);

  function heard(m) {
    if (m.state) {
      if (last && last.length === m.state.length) for (let i = 6; i < last.length; i++) if ((i - 5) % 3) m.state[i] = Math.max(m.state[i], last[i]);
      last = m.state;
    }
    if (m.mic) {
      if (!mic.beatSet) Object.assign(mic, { beat: m.beat, ch: m.ch, beatSet: true });
      mic.data.push(m.mic);
    }
    if (m.peak) mic.peak = Math.max(mic.peak, m.peak);
    if (m.error) say(2, `Sound engine: ${m.error}`);
  }
  const sendFont = (name, data) => send({ t: 'font', name: new TextEncoder().encode(name).buffer, data: data.slice().buffer });

  async function scanDevices() {
    devs = (await navigator.mediaDevices?.enumerateDevices?.().catch(() => [])) ?? [];
    devs = devs.filter((d) => d.label);
    wake();
  }
  navigator.mediaDevices?.addEventListener?.('devicechange', scanDevices);

  // ---------------------------------------------------------- microphone
  const noMic = () => ({ state: 0, error: '', stream: null, data: [], beat: 0, ch: 1, beatSet: false, peak: 0, latency: 0.01 });
  let mic = noMic();
  async function micStart(label) {
    micStop();
    const mine = (mic = noMic());
    try {
      if (!navigator.mediaDevices) throw new Error('this page was not opened over https');
      const dev = devs.find((d) => d.kind === 'audioinput' && d.label === label);
      const want = { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: { ideal: 2 } };
      if (dev) want.deviceId = { exact: dev.deviceId };
      const stream = await navigator.mediaDevices.getUserMedia({ audio: want });
      if (mic !== mine || !node) return stream.getTracks().forEach((t) => t.stop());
      mine.stream = stream;
      mine.latency = stream.getAudioTracks()[0].getSettings().latency || 0.01;
      mine.source = ctx.createMediaStreamSource(stream);
      mine.source.connect(node);
      mine.state = 1;
      scanDevices(); // names are visible now
    } catch (e) {
      mine.state = 2;
      mine.error = e.name === 'NotAllowedError' ? 'The browser was not allowed to use the microphone' : `Audio input: ${e.message}`;
    }
    wake();
  }
  function micStop() {
    mic.source?.disconnect();
    mic.stream?.getTracks().forEach((t) => t.stop());
    mic = noMic();
  }
  function micTake() {
    if (!mic.data.length) return undefined;
    const all = new Float32Array(mic.data.reduce((n, d) => n + d.length, 0));
    let at = 0;
    for (const d of mic.data) all.set(d, at), (at += d.length);
    mic.data = [];
    return all;
  }

  // ---------------------------------------------------------------- MIDI
  let midi = null;
  let ports = [];
  let notes = [];
  function listen() {
    ports = [...midi.inputs.values()].filter((p) => p.state === 'connected');
    ports.forEach((p, i) => {
      p.onmidimessage = ({ data: [status, pitch, vel] }) => {
        if ((status & 0xe0) === 0x80) notes.push(i, status, pitch, vel ?? 0), wake();
      };
    });
    wake();
  }
  async function midiOpen(ask) {
    if (midi) return listen();
    if (!navigator.requestMIDIAccess) return ask && say(2, 'This browser does not support MIDI keyboards');
    try {
      if (!ask && (await navigator.permissions.query({ name: 'midi' })).state !== 'granted') return;
      midi = await navigator.requestMIDIAccess();
      midi.onstatechange = listen;
      listen();
      if (ask) say(1, ports.length ? `Connected: ${ports.map((p) => p.name).join(', ')}` : 'No MIDI keyboard found');
    } catch (e) {
      if (ask) say(2, `MIDI: ${e.message}`);
    }
  }

  // Keys the browser would otherwise use itself.
  addEventListener(
    'keydown',
    (e) => {
      const k = e.key.toLowerCase();
      if (((e.ctrlKey || e.metaKey) && 'soiedj'.includes(k)) || /^f[1-4]$/.test(k)) e.preventDefault();
    },
    true,
  );

  return {
    pick, deliver, store, fetch: fetchFile, getText, setText, runTask, cancelTask,
    remove: (key) => !session(key) && db && (files('readwrite').delete(key), names.delete(key)),
    keys: () => [...names],
    title: (t) => (document.title = t),
    unsaved: (on) => (dirty = on),
    audioOpen, audioClose, scanDevices,
    audioError: () => error,
    project: (d) => send({ t: 'project', data: d.buffer }),
    source: (id, sr, channels, d) => send({ t: 'source', id, sr, channels, data: d.buffer }),
    font: (name, data) => (fonts.set(name, data), sendFont(name, data)),
    command: (kind, a, b, c) => send({ t: 'command', kind, a, b, c }),
    state: () => { const s = last; last = null; return s ?? undefined; },
    latency: () => (ctx ? (ctx.baseLatency || 0) + (ctx.outputLatency || 0) : 0),
    devices: (input) => devs.filter((d) => d.kind === (input ? 'audioinput' : 'audiooutput') && d.deviceId !== 'default').map((d) => d.label),
    micStart, micStop, micTake,
    micState: () => mic.state,
    micError: () => mic.error,
    micLatency: () => mic.latency,
    micBeat: () => mic.beat,
    micChannels: () => mic.ch,
    micPeak: () => { const p = mic.peak; mic.peak = 0; return p; },
    midiOpen,
    midiNames: () => ports.map((p) => p.name || 'MIDI input'),
    midiTake: () => { const n = Uint8Array.from(notes); notes = []; return n; },

    // Used by index.html.
    async start(load) {
      const [bytes] = await Promise.all([fetch('engine.wasm').then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error('engine.wasm is missing')))), openStorage(), claimSession(), scanDevices()]);
      engine = bytes;
      app = await load();
      if (second) say(1, 'HexaMusic is open in another tab. Save your work here yourself: only the first tab is backed up.');
    },
  };
})();
window.hexa = hexa;

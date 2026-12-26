// Keeps a copy of the app, so that it starts without the internet.
if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch((e) => console.warn("Not available offline:", e));

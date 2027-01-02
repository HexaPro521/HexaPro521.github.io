// What iPhones and iPads need, and files that HexaHub hands over. It runs before the app starts, so it is not deferred.
{
  // iPads call themselves Macs.
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  // An app on the Home Screen has no place for downloads. The window for sharing can save to Files and send to others.
  if (ios && navigator.standalone && navigator.canShare) {
    const blobs = new Map(), make = URL.createObjectURL, drop = URL.revokeObjectURL, click = HTMLAnchorElement.prototype.click;
    URL.createObjectURL = (b) => { const u = make.call(URL, b); if (b instanceof Blob) blobs.set(u, b); return u; };
    URL.revokeObjectURL = (u) => { blobs.delete(u); drop.call(URL, u); };
    HTMLAnchorElement.prototype.click = function () {
      const b = this.download && blobs.get(this.href);
      if (!b) return click.call(this);
      const files = [new File([b], this.download, { type: b.type || "application/octet-stream" })];
      if (!navigator.canShare({ files })) return click.call(this);
      // Closing the window without choosing is no mistake.
      navigator.share({ files }).catch((e) => {
        if (e.name === "AbortError") return;
        // The app may have dropped its address by now.
        this.href = make.call(URL, b);
        click.call(this);
      });
    };
  }
}
// HexaHub's website keeps a file in the browser and opens the app with "#hub". The file then arrives as if it were dropped
// on the page. Only pages of the same address can put something there.
if (location.hash === "#hub" && globalThis.indexedDB) (async () => {
  history.replaceState(null, "", location.pathname + location.search);
  const db = await new Promise((ok, no) => { const r = indexedDB.open("hexahub", 1); r.onupgradeneeded = () => r.result.createObjectStore("files"); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  const store = db.transaction("files", "readwrite").objectStore("files");
  const file = await new Promise((ok) => { const r = store.get("next"); r.onsuccess = () => ok(r.result); r.onerror = () => ok(); });
  store.delete("next");
  if (!file) return;
  const data = new DataTransfer();
  data.items.add(file);
  const send = (type) => {
    const to = document.getElementById("app") ?? document.querySelector("canvas") ?? document.body;
    return to && !to.dispatchEvent(new DragEvent(type, { dataTransfer: data, bubbles: true, cancelable: true }));
  };
  // An app that is ready takes files, and says so by stopping what the browser would do.
  for (let i = 0; i < 300; i++) {
    await new Promise((r) => setTimeout(r, 200));
    if (send("dragover")) return void send("drop");
  }
})().catch((e) => console.warn("The file did not arrive:", e));

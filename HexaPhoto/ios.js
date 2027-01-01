// What iPhones and iPads need. It runs before the app starts, so it is not deferred.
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

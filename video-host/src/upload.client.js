// Shared by the video studio and the writing page: checks a video file, takes stills from it, and uploads it in pieces.
window.NPUpload = (function () {
  'use strict';
  const PARALLEL = 3;
  const TRIES = 6;
  const wait = (ms) => new Promise((done) => setTimeout(done, ms));
  const isVideo = (file) => /^video\//.test(file.type) || /\.(mp4|m4v|mov|webm)$/i.test(file.name);
  const niceName = (name) => name.replace(/\.\w+$/, '').replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
  const clock = (seconds) => {
    if (!isFinite(seconds)) return '';
    const s = Math.round(seconds), pad = (n) => String(n).padStart(2, '0');
    return s >= 3600 ? Math.floor(s / 3600) + ':' + pad(Math.floor(s / 60) % 60) + ':' + pad(s % 60) : Math.floor(s / 60) + ':' + pad(s % 60);
  };

  // ---------- Checking a file ----------

  // An MP4 or MOV keeps its list of formats in a part named moov, at the start or the end of the file.
  async function formats(file) {
    let at = 0;
    for (let i = 0; i < 200 && at + 8 <= file.size; i++) {
      const head = new DataView(await file.slice(at, at + 16).arrayBuffer());
      let size = head.getUint32(0);
      const name = String.fromCharCode(head.getUint8(4), head.getUint8(5), head.getUint8(6), head.getUint8(7));
      if (size === 1 && head.byteLength >= 16) size = Number(head.getBigUint64(8));
      if (size === 0) size = file.size - at;
      if (size < 8) break;
      if (name === 'moov') {
        const text = new TextDecoder('latin1').decode(await file.slice(at, at + Math.min(size, 64e6)).arrayBuffer());
        return [...text.matchAll(/stsd[\s\S]{12}([\s\S]{4})/g)].map((m) => m[1]);
      }
      at += size;
    }
    return [];
  }

  function moment(target, name, ms) {
    return new Promise((resolve, reject) => {
      const stop = () => { clearTimeout(timer); target.removeEventListener(name, good); target.removeEventListener('error', bad); };
      const good = () => { stop(); resolve(); };
      const bad = () => { stop(); reject(new Error('unplayable')); };
      const timer = setTimeout(() => { stop(); reject(new Error('slow')); }, ms);
      target.addEventListener(name, good);
      target.addEventListener('error', bad);
    });
  }

  // Opens a video off screen, ready for stills. Works with a file or an address on this site.
  async function open(src) {
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.preload = 'auto';
    const ready = moment(video, 'loadeddata', 20000);
    video.src = src;
    video.load();
    // iPhones only load the picture once playback has been asked for.
    const nudge = setTimeout(() => { video.play().then(() => video.pause(), () => {}); }, 1500);
    try { await ready; } finally { clearTimeout(nudge); }
    if (!video.videoWidth) throw new Error('unplayable');
    return video;
  }

  async function seek(video, time) {
    if (Math.abs(video.currentTime - time) < 0.01) return;
    const arrived = moment(video, 'seeked', 8000);
    video.currentTime = time;
    await arrived;
  }

  function draw(video, longest) {
    const scale = Math.min(1, longest / Math.max(video.videoWidth, video.videoHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
    canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
    canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);
    return canvas;
  }
  const jpeg = (canvas, quality) => new Promise((done) => canvas.toBlob(done, 'image/jpeg', quality || 0.82));

  function brightness(canvas) {
    const small = document.createElement('canvas');
    small.width = small.height = 16;
    const pen = small.getContext('2d');
    pen.drawImage(canvas, 0, 0, 16, 16);
    const data = pen.getImageData(0, 0, 16, 16).data;
    let sum = 0;
    for (let i = 0; i < data.length; i += 4) sum += data[i] + data[i + 1] + data[i + 2];
    return sum / (256 * 3);
  }

  // The first frame that is not close to black, so a fade-in does not become the thumbnail.
  async function goodStill(video) {
    const length = isFinite(video.duration) ? video.duration : 0;
    let best = null, light = -1;
    for (const time of [Math.min(1, length / 4), length * 0.25, length * 0.5, length * 0.75]) {
      await seek(video, time);
      const canvas = draw(video, 1600), found = brightness(canvas);
      if (found > light) { best = canvas; light = found; }
      if (found > 28) break;
    }
    return jpeg(best);
  }

  // Evenly spaced frames to pick a thumbnail from.
  async function strip(video, count, each) {
    for (let i = 0; i < count; i++) {
      const time = (video.duration || 0) * (i + 0.5) / count;
      await seek(video, time);
      each(draw(video, 240), time);
    }
  }

  // Everything known about a file before it is sent. Throws, in plain words, when it cannot be used.
  async function inspect(file) {
    if (!file.size) throw new Error('This file is empty.');
    const webm = /\.webm$/i.test(file.name) || file.type === 'video/webm';
    const inside = webm ? [] : await formats(file);
    if (inside.some((f) => /^(ap[a-z0-9]{2}|AVdn|CFHD)$/.test(f))) throw new Error('This is an editing master (such as ProRes), which browsers cannot play. Export it as MP4 (H.264).');
    const url = URL.createObjectURL(file);
    try {
      const video = await open(url).catch((err) => {
        throw new Error(err.message === 'slow' ? 'This video took too long to open. Please try again.' : 'This browser cannot play that file, so visitors may not be able to either. Export it as MP4 (H.264).');
      });
      const info = {
        type: webm ? 'video/webm' : 'video/mp4', title: niceName(file.name), width: video.videoWidth, height: video.videoHeight,
        shape: video.videoHeight > video.videoWidth ? 'vertical' : 'landscape', duration: clock(video.duration), notes: [], still: null,
      };
      if (inside.some((f) => /^(hvc1|hev1|dvh1|dvhe)$/.test(f))) info.notes.push('Uses HEVC, which some browsers cannot play. An H.264 export is safer.');
      if (inside.some((f) => /^(sowt|twos|lpcm|in24|in32|fl32|fl64)$/.test(f))) info.notes.push('The sound is uncompressed and may not play in browsers. Export with AAC sound.');
      info.still = await goodStill(video).catch(() => null);
      video.removeAttribute('src');
      video.load();
      return info;
    } finally { URL.revokeObjectURL(url); }
  }

  // ---------- Sending ----------

  async function call(method, path, body) {
    const isFile = body instanceof Blob;
    let res;
    try {
      res = await fetch('/api/' + path, { method, headers: body && !isFile ? { 'Content-Type': 'application/json' } : {}, body: body && !isFile ? JSON.stringify(body) : body });
    } catch { throw Object.assign(new Error('No connection.'), { offline: true }); }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw Object.assign(new Error(data.error || 'Something went wrong. Please try again.'), { status: res.status, data });
    return data;
  }

  function sendPart(path, blob, signal, onSent) {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      const stop = () => xhr.abort();
      xhr.open('PUT', '/api/' + path);
      xhr.upload.onprogress = (e) => onSent(e.loaded);
      xhr.onload = () => {
        if (xhr.status === 200) { onSent(blob.size); resolve(JSON.parse(xhr.responseText)); return; }
        let message = '';
        try { message = JSON.parse(xhr.responseText).error; } catch { /* not from the video host */ }
        reject(Object.assign(new Error(message || 'Upload interrupted.'), { status: xhr.status }));
      };
      xhr.onerror = xhr.onabort = () => reject(new Error('Upload interrupted.'));
      xhr.onloadend = () => signal.removeEventListener('abort', stop);
      signal.addEventListener('abort', stop);
      xhr.send(blob);
    });
  }

  // Finished pieces are remembered on this device, so choosing the same file again carries on where it stopped.
  const memory = (file) => 'np-upload-' + [file.name, file.size, file.lastModified].join('|');
  function recall(file) {
    try {
      const kept = JSON.parse(localStorage.getItem(memory(file)));
      return kept && Date.now() - kept.at < 6 * 864e5 ? kept : null; // Cloudflare drops unfinished uploads after 7 days.
    } catch { return null; }
  }
  function remember(file, job) { try { localStorage.setItem(memory(file), JSON.stringify(job)); } catch { /* private mode */ } }
  function forget(file) { try { localStorage.removeItem(memory(file)); } catch { /* private mode */ } }

  // Sends the file and its still. Returns the video's record, ready for POST /api/videos.
  async function send(file, info, { signal, onProgress }) {
    let job = recall(file);
    const resumed = !!job;
    if (!job) {
      job = { ...(await call('POST', 'uploads', { title: info.title, size: file.size, type: info.type })), parts: [], at: Date.now() };
      remember(file, job);
    }
    const count = Math.ceil(file.size / job.partSize);
    const done = new Map(job.parts.map((p) => [p.partNumber, p]));
    const sent = Array.from({ length: count }, (_, i) => (done.has(i + 1) ? Math.min(job.partSize, file.size - i * job.partSize) : 0));
    const report = () => onProgress(sent.reduce((a, b) => a + b, 0), file.size);
    const stop = new AbortController();
    const cancel = () => stop.abort();
    signal.addEventListener('abort', cancel);
    if (signal.aborted) cancel();
    let next = 0, lost = false;
    report();

    async function worker() {
      while (next < count && !stop.signal.aborted) {
        const i = next++;
        if (done.has(i + 1)) continue;
        const blob = file.slice(i * job.partSize, (i + 1) * job.partSize);
        const path = 'uploads/part?' + new URLSearchParams({ key: job.key, uploadId: job.uploadId, part: i + 1 });
        for (let tries = 1; ; tries++) {
          try {
            job.parts.push(await sendPart(path, blob, stop.signal, (n) => { sent[i] = n; report(); }));
            remember(file, job);
            break;
          } catch (err) {
            sent[i] = 0;
            if (stop.signal.aborted) return;
            if (err.status === 401 || tries === TRIES) { if (err.status === 500) lost = true; stop.abort(); throw err; }
            if (navigator.onLine === false) { tries = 0; await new Promise((back) => { window.addEventListener('online', back, { once: true }); stop.signal.addEventListener('abort', back, { once: true }); }); }
            else await wait(800 * 2 ** (tries - 1));
          }
        }
      }
    }
    try {
      const results = await Promise.allSettled(Array.from({ length: PARALLEL }, worker));
      if (signal.aborted) throw Object.assign(new Error('Cancelled'), { cancelled: true });
      const failed = results.find((r) => r.status === 'rejected');
      if (failed) throw failed.reason;
      const parts = [...job.parts].sort((a, b) => a.partNumber - b.partNumber);
      await call('POST', 'uploads/finish', { key: job.key, uploadId: job.uploadId, parts }).catch((err) => { lost = !err.offline; throw err; });
      forget(file);
    } catch (err) {
      if (err.cancelled) call('POST', 'uploads/cancel', { key: job.key, uploadId: job.uploadId }).catch(() => {});
      if (err.cancelled || lost) forget(file);
      // An upload that was picked up again but is no longer there starts over once.
      if (lost && resumed) return send(file, info, { signal, onProgress });
      throw err;
    } finally { signal.removeEventListener('abort', cancel); }

    let still = '';
    if (info.still) still = (await call('PUT', 'stills?video=' + encodeURIComponent(job.key), info.still).catch(() => ({ key: '' }))).key;
    return { key: job.key, still, title: info.title, type: info.shape, duration: info.duration, width: info.width, height: info.height };
  }

  return { isVideo, inspect, send, call, open, seek, draw, jpeg, strip, clock, canResume: (file) => !!recall(file) };
})();

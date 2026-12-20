// Ondine web client. Created by Harikrishnan Rajaram. Plain JavaScript, no build step.
// In this demo the catalog is local (data.js) and audio is generated with the Web Audio API.
// In production, API_BASE points at the Ondine API and audio streams from the CDN (HLS).
{
  const D = window.ONDINE_DATA;
  const API_BASE = null; // e.g. "https://api.ondine.example.com" — null keeps the demo fully offline
  const $ = s => document.querySelector(s);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const byId = (arr, id) => arr.find(x => x.id === id);
  const artistOf = t => byId(D.artists, t.artistId);
  const albumOf = t => byId(D.albums, t.albumId);
  const fmt = s => { s = Math.max(0, Math.floor(s)); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); };
  const genreHue = { Indie: 14, Folk: 38, Electronic: 172, Soul: 340, Ambient: 200, Jazz: 222, "Lo-fi": 96 };

  // ---------- icons ----------
  const I = {
    play: '<svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>',
    pause: '<svg viewBox="0 0 24 24"><path d="M6 5h4v14H6zM14 5h4v14h-4z"/></svg>',
    next: '<svg viewBox="0 0 24 24"><path d="M6 6l8.5 6L6 18zM16 6h2v12h-2z"/></svg>',
    prev: '<svg viewBox="0 0 24 24"><path d="M18 6L9.5 12 18 18zM6 6h2v12H6z"/></svg>',
    shuffle: '<svg viewBox="0 0 24 24"><path d="M17 3l4 4-4 4V8h-2.6l-3 3.4-1.3-1.5L13.5 6H17zM3 6h4.5l9.9 11H17v-3l4 4-4 4v-3h-.6L6.6 8H3zm0 10h3.6l2.3-2.6 1.3 1.5L7.5 18H3z"/></svg>',
    repeat: '<svg viewBox="0 0 24 24"><path d="M7 7h10v3l4-4-4-4v3H5v6h2zm10 10H7v-3l-4 4 4 4v-3h12v-6h-2z"/></svg>',
    heart: '<svg viewBox="0 0 24 24"><path d="M12 21l-1.4-1.3C5.4 15 2 12 2 8.4 2 5.4 4.4 3 7.4 3c1.7 0 3.4.8 4.6 2.1C13.2 3.8 14.9 3 16.6 3 19.6 3 22 5.4 22 8.4c0 3.6-3.4 6.6-8.6 11.3z"/></svg>',
    heartO: '<svg viewBox="0 0 24 24"><path d="M16.6 3c-1.7 0-3.4.8-4.6 2.1C10.8 3.8 9.1 3 7.4 3 4.4 3 2 5.4 2 8.4c0 3.6 3.4 6.6 8.6 11.3L12 21l1.4-1.3C18.6 15 22 12 22 8.4 22 5.4 19.6 3 16.6 3zm-4.5 15.2l-.1.1-.1-.1C7.1 14 4 11.2 4 8.4 4 6.5 5.5 5 7.4 5c1.5 0 2.9 1 3.5 2.3h2.2C13.6 6 15.1 5 16.6 5 18.5 5 20 6.5 20 8.4c0 2.8-3.1 5.6-7.9 9.8z"/></svg>',
    more: '<svg viewBox="0 0 24 24"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg>',
    queue: '<svg viewBox="0 0 24 24"><path d="M3 6h13v2H3zm0 5h13v2H3zm0 5h8v2H3zm14-2v-3l5 4-5 4z"/></svg>'
  };

  // ---------- generated cover art ----------
  const coverCache = {};
  function cover(albumId) {
    if (coverCache[albumId]) return coverCache[albumId];
    const al = byId(D.albums, albumId), h = al.hue, n = parseInt(albumId.slice(2), 10);
    const shapes = [];
    for (let i = 0; i < 5; i++) {
      const r = 18 + ((n * 13 + i * 29) % 40), x = (n * 37 + i * 53) % 200, y = (n * 61 + i * 41) % 200;
      shapes.push(`<circle cx="${x}" cy="${y}" r="${r}" fill="hsl(${(h + i * 24) % 360} 80% ${55 + i * 5}%)" opacity="${0.35 + i * 0.1}"/>`);
    }
    const wave = `<path d="M0 ${130 + n * 3} C50 ${100 + n * 4} 100 ${170 - n * 2} 200 ${120 + n}" stroke="#fff" stroke-width="5" fill="none" opacity=".8"/>`;
    const svg = `<svg viewBox="0 0 200 200" role="img" aria-label="Cover of ${esc(al.title)}"><defs><linearGradient id="g${albumId}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${h} 70% 38%)"/><stop offset="1" stop-color="hsl(${(h + 40) % 360} 75% 22%)"/></linearGradient></defs><rect width="200" height="200" fill="url(#g${albumId})"/>${shapes.join("")}${wave}</svg>`;
    return (coverCache[albumId] = svg);
  }

  // ---------- saved state (one viewer's browser only) ----------
  const store = {
    get(k, d) { try { const v = localStorage.getItem("ondine." + k); return v ? JSON.parse(v) : d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem("ondine." + k, JSON.stringify(v)); } catch { /* storage unavailable */ } }
  };
  const S = {
    liked: new Set(store.get("liked", ["t2", "t13", "t21"])),
    playlists: store.get("playlists", D.playlists),
    volume: store.get("volume", 0.7),
    recent: store.get("recent", []),
    queue: [], qi: -1, shuffle: false, repeat: false, playing: false, offset: 0,
    mix: { moods: ["calm"], energy: 40, seed: "" }
  };
  const save = () => {
    store.set("liked", [...S.liked]); store.set("playlists", S.playlists);
    store.set("volume", S.volume); store.set("recent", S.recent.slice(0, 12));
  };

  // ---------- audio engine: original generated music per track ----------
  const SCALES = {
    major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10], dorian: [0, 2, 3, 5, 7, 9, 10], penta: [0, 2, 4, 7, 9, 12, 14]
  };
  const STYLE = {
    Indie: { scale: "major", wave: "triangle", kick: [0, 8], hat: true, root: 57 },
    Folk: { scale: "major", wave: "triangle", kick: [0], hat: false, root: 55 },
    Electronic: { scale: "minor", wave: "sawtooth", kick: [0, 4, 8, 12], hat: true, root: 53 },
    Soul: { scale: "dorian", wave: "sine", kick: [0, 10], hat: true, root: 52 },
    Ambient: { scale: "penta", wave: "sine", kick: [], hat: false, root: 60, pad: true },
    Jazz: { scale: "dorian", wave: "sine", kick: [0, 6], hat: true, root: 55 },
    "Lo-fi": { scale: "penta", wave: "triangle", kick: [0, 7, 10], hat: true, root: 54 }
  };
  const hash = (a, b) => { let x = (a * 374761393 + b * 668265263) | 0; x = (x ^ (x >>> 13)) * 1274126177; return ((x ^ (x >>> 16)) >>> 0) / 4294967296; };
  const freq = m => 440 * 2 ** ((m - 69) / 12);

  const A = { ctx: null, master: null, an: null, timer: null, startAt: 0, step: 0, noise: null };
  function ensureCtx() {
    if (A.ctx) return true;
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) { toast("Audio isn't available in this browser"); return false; }
    A.ctx = new C();
    A.master = A.ctx.createGain(); A.master.gain.value = S.volume;
    A.an = A.ctx.createAnalyser(); A.an.fftSize = 64;
    A.master.connect(A.an); A.an.connect(A.ctx.destination);
    const len = A.ctx.sampleRate * 0.1, buf = A.ctx.createBuffer(1, len, A.ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    A.noise = buf;
    return true;
  }
  function tone(f, t, dur, type, vol) {
    const o = A.ctx.createOscillator(), g = A.ctx.createGain();
    o.type = type; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.02, dur / 4));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(A.master); o.start(t); o.stop(t + dur + 0.05);
  }
  function kick(t) {
    const o = A.ctx.createOscillator(), g = A.ctx.createGain();
    o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(45, t + 0.15);
    g.gain.setValueAtTime(0.5, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
    o.connect(g); g.connect(A.master); o.start(t); o.stop(t + 0.25);
  }
  function hat(t) {
    const s = A.ctx.createBufferSource(), f = A.ctx.createBiquadFilter(), g = A.ctx.createGain();
    s.buffer = A.noise; f.type = "highpass"; f.frequency.value = 7000;
    g.gain.setValueAtTime(0.06, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
    s.connect(f); f.connect(g); g.connect(A.master); s.start(t); s.stop(t + 0.06);
  }
  function scheduleStep(tr, st, i, t, sd) {
    const sc = SCALES[st.scale], prog = [0, 4, 5, 3].map(p => (p + Math.floor(hash(tr.seed, 1) * 3)) % 7);
    const bar = Math.floor(i / 16), pos = i % 16, chord = prog[bar % 4];
    const note = deg => st.root + sc[deg % 7] + 12 * Math.floor(deg / 7);
    if (st.pad && pos === 0) [0, 2, 4].forEach(k => tone(freq(note(chord + k)), t, sd * 16, "sine", 0.05));
    if (pos % 4 === 0 && !st.pad) tone(freq(note(chord) - 24), t, sd * 3.5, "triangle", 0.18);
    const phrase = i % 32, section = Math.floor(i / 128);
    if (hash(tr.seed + section, phrase) < (st.pad ? 0.18 : 0.45)) {
      const deg = chord + Math.floor(hash(tr.seed, phrase + 100 + section) * 7);
      tone(freq(note(deg) + 12), t, sd * (st.pad ? 6 : 1.8), st.wave, st.wave === "sawtooth" ? 0.05 : 0.09);
    }
    if (st.kick.includes(pos)) kick(t);
    if (st.hat && pos % 2 === 1) hat(t);
  }
  function startAudio(offset) {
    stopAudio();
    const tr = cur(); if (!tr || !ensureCtx()) return;
    A.ctx.resume().catch(() => {});
    const st = STYLE[tr.genre], sd = 60 / tr.bpm / 4;
    A.startAt = A.ctx.currentTime + 0.05 - offset;
    A.step = Math.ceil(offset / sd);
    A.timer = setInterval(() => {
      const now = A.ctx.currentTime;
      while (A.startAt + A.step * sd < now + 0.25 && A.step * sd < tr.duration) {
        scheduleStep(tr, st, A.step, Math.max(now, A.startAt + A.step * sd), sd); A.step++;
      }
      if (now - A.startAt >= tr.duration) ended();
    }, 50);
  }
  function stopAudio() { if (A.timer) clearInterval(A.timer); A.timer = null; }
  const position = () => (S.playing && A.ctx) ? A.ctx.currentTime - A.startAt : S.offset;

  // ---------- playback ----------
  const cur = () => byId(D.tracks, S.queue[S.qi]);
  function playList(ids, start = 0) {
    S.queue = ids.slice(); S.qi = start;
    if (S.shuffle) shuffleRest();
    begin();
  }
  function shuffleRest() {
    const head = S.queue.slice(0, S.qi + 1), rest = S.queue.slice(S.qi + 1);
    for (let i = rest.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [rest[i], rest[j]] = [rest[j], rest[i]]; }
    S.queue = head.concat(rest);
  }
  function begin() {
    S.offset = 0; S.playing = true; startAudio(0);
    const t = cur(); if (t) { S.recent = [t.id, ...S.recent.filter(x => x !== t.id)]; save(); }
    paintPlayer(); markRows(); paintQueue();
  }
  function toggle() {
    if (!cur()) { playList(D.tracks.slice().sort((a, b) => b.plays - a.plays).map(t => t.id)); return; }
    if (S.playing) { S.offset = position(); S.playing = false; stopAudio(); }
    else { S.playing = true; startAudio(S.offset); }
    paintPlayer();
  }
  function next() { if (S.qi < S.queue.length - 1) { S.qi++; begin(); } else if (S.queue.length) { S.qi = 0; begin(); } }
  function prev() { if (position() > 3 || S.qi === 0) { S.offset = 0; if (S.playing) startAudio(0); paintPlayer(); } else { S.qi--; begin(); } }
  function ended() {
    stopAudio();
    if (S.repeat) { begin(); return; }
    if (S.qi < S.queue.length - 1) { S.qi++; begin(); } else { S.playing = false; S.offset = 0; paintPlayer(); }
  }
  function addNext(id) {
    if (!cur()) { playList([id]); return; }
    S.queue.splice(S.qi + 1, 0, id); paintQueue(); toast("Playing next");
  }

  // ---------- player UI ----------
  function paintPlayer() {
    const t = cur();
    $("#play").innerHTML = S.playing ? I.pause : I.play;
    $("#play").setAttribute("aria-label", S.playing ? "Pause" : "Play");
    if (!t) return;
    $("#pcover").innerHTML = cover(t.albumId);
    $("#ptitle").textContent = t.title;
    $("#partist").textContent = artistOf(t).name;
    $("#tdur").textContent = fmt(t.duration);
    $("#seek").max = t.duration;
    const liked = S.liked.has(t.id);
    $("#plike").innerHTML = liked ? I.heart : I.heartO;
    $("#plike").setAttribute("aria-pressed", liked);
  }
  function tick() {
    const t = cur();
    if (t) {
      const p = Math.min(position(), t.duration);
      if (document.activeElement !== $("#seek")) $("#seek").value = p;
      $("#tcur").textContent = fmt(p);
    }
    const cv = $("#viz"), c = cv.getContext("2d"), col = "#ff5a3c";
    c.clearRect(0, 0, cv.width, cv.height);
    if (A.an && S.playing) {
      const d = new Uint8Array(A.an.frequencyBinCount); A.an.getByteFrequencyData(d);
      const w = cv.width / 16;
      c.fillStyle = col;
      for (let i = 0; i < 16; i++) { const h = Math.max(2, d[i + 2] / 255 * cv.height); c.fillRect(i * w + 1, cv.height - h, w - 2, h); }
    }
    requestAnimationFrame(tick);
  }
  function paintQueue() {
    $("#qlist").innerHTML = S.queue.map((id, i) => {
      const t = byId(D.tracks, id);
      return `<li data-qi="${i}" class="${i === S.qi ? "cur" : ""}">${esc(t.title)} <small>${esc(artistOf(t).name)}</small></li>`;
    }).join("") || "<li>Nothing queued yet</li>";
  }
  function markRows() {
    const id = cur()?.id;
    document.querySelectorAll(".tr").forEach(r => r.classList.toggle("cur", r.dataset.id === id));
  }

  // ---------- shared renderers ----------
  function trackRows(ids, opts = {}) {
    if (!ids.length) return `<div class="empty">${esc(opts.empty || "No songs here yet.")}</div>`;
    const list = esc(ids.join(","));
    return `<ol class="tracks">${ids.map((id, i) => {
      const t = byId(D.tracks, id), al = albumOf(t), liked = S.liked.has(id);
      return `<li class="tr" data-id="${id}">
        <span class="num">${i + 1}</span>
        <button class="main" data-play="${list}" data-i="${i}" aria-label="Play ${esc(t.title)}">
          <span class="cover">${cover(t.albumId)}</span>
          <span class="tt"><b>${esc(t.title)}</b><span>${esc(artistOf(t).name)}${opts.why ? `<i class="why">${esc(opts.why[i])}</i>` : ""}</span></span>
          <span class="al">${esc(al.title)}</span>
          <span class="dur">${fmt(t.duration)}</span>
        </button>
        <button class="icon" data-like="${id}" aria-label="Like ${esc(t.title)}" aria-pressed="${liked}">${liked ? I.heart : I.heartO}</button>
        <button class="icon" data-more="${id}" aria-label="More options for ${esc(t.title)}">${I.more}</button>
      </li>`;
    }).join("")}</ol>`;
  }
  const albumCard = al => `<a class="card" href="#album-${al.id}"><span class="cover">${cover(al.id)}</span><b>${esc(al.title)}</b><small>${esc(byId(D.artists, al.artist).name)} · ${al.year}</small></a>`;
  const plCover = pl => cover(byId(D.tracks, pl.tracks[0] || "t1").albumId);
  const albumTracks = id => D.tracks.filter(t => t.albumId === id).map(t => t.id);

  // ---------- views ----------
  const V = {};
  V.home = () => {
    const al = byId(D.albums, "al3"), top = D.tracks.slice().sort((a, b) => b.plays - a.plays).slice(0, 8).map(t => t.id);
    const recent = S.recent.filter(id => byId(D.tracks, id)).slice(0, 5);
    return `<section class="band hero">
      <div>
        <p class="kicker">New this week</p>
        <h1>${esc(al.title)}</h1>
        <p>${esc(byId(D.artists, al.artist).name)} built this record from late night synth sketches. Four tracks, all bright edges and slow builds.</p>
        <div class="row"><button class="btn" data-play="${albumTracks(al.id).join(",")}" data-i="0">Play album</button><a class="btn ghost" href="#album-${al.id}">See tracks</a></div>
      </div>
      <div class="cover">${cover(al.id)}</div>
    </section>
    <section class="band"><div class="head"><h2>New releases</h2><a href="#browse">Browse all</a></div>
      <div class="shelf">${D.albums.filter(a => a.year === 2026).concat(D.albums.filter(a => a.year !== 2026)).map(albumCard).join("")}</div></section>
    <section class="band grid2">
      <div><div class="head"><h2>Trending now</h2></div>${trackRows(top)}</div>
      <div><div class="head"><h2>Made for you</h2><a href="#ai-mix">AI mix</a></div>
        <div class="shelf" style="flex-direction:column">${S.playlists.map(pl => `<a class="card" style="flex:none;flex-direction:row;align-items:center" href="#playlist-${pl.id}"><span class="cover" style="width:64px;flex:none">${plCover(pl)}</span><span><b>${esc(pl.name)}</b><br><small>${pl.tracks.length} songs</small></span></a>`).join("")}</div>
        ${recent.length ? `<div class="head" style="margin-top:20px"><h3>Played recently</h3></div>${trackRows(recent)}` : ""}
      </div>
    </section>`;
  };
  V.browse = () => `<section class="band"><h1>Browse</h1></section>
    <section class="band" style="padding-top:0"><div class="genres">${Object.keys(genreHue).map(g => `<a class="genre" href="#genre-${g}" style="background:hsl(${genreHue[g]} 60% 36%)"><i></i>${esc(g)}</a>`).join("")}</div></section>
    <section class="band"><div class="head"><h2>All albums</h2></div><div class="shelf">${D.albums.map(albumCard).join("")}</div></section>`;
  V.genre = g => {
    const ids = D.tracks.filter(t => t.genre === g).map(t => t.id);
    if (!ids.length) return V.notfound();
    const als = D.albums.filter(a => byId(D.artists, a.artist).genre === g);
    return `<section class="band hero" style="background:hsl(${genreHue[g]} 55% 26%)"><div><p class="kicker">Genre</p><h1>${esc(g)}</h1><div class="row" style="margin-top:14px"><button class="btn" data-play="${ids.join(",")}" data-i="0">Play all</button></div></div><div class="cover">${cover(als[0].id)}</div></section>
      <section class="band"><div class="shelf">${als.map(albumCard).join("")}</div></section>
      <section class="band" style="padding-top:0">${trackRows(ids)}</section>`;
  };
  V.album = id => {
    const al = byId(D.albums, id); if (!al) return V.notfound();
    const ids = albumTracks(id), mins = Math.round(ids.reduce((s, x) => s + byId(D.tracks, x).duration, 0) / 60);
    return `<section class="band"><div class="pl-head"><span class="cover">${cover(id)}</span><div><p class="kicker">Album · ${al.year}</p><h1>${esc(al.title)}</h1><p>${esc(byId(D.artists, al.artist).name)} · ${ids.length} songs · ${mins} min</p><div class="row"><button class="btn" data-play="${ids.join(",")}" data-i="0">Play</button><button class="btn ghost" data-saveall="${id}">Like all</button></div></div></div></section>
      <section class="band" style="padding-top:0">${trackRows(ids)}</section>`;
  };
  V.search = () => `<section class="band"><h1>Search</h1><div style="margin-top:16px"><label for="q" class="sr">Search songs, artists and albums</label><input id="q" class="searchbox" type="search" placeholder="Try harbor, jazz or Odessa" autocomplete="off" value="${esc(S.q || "")}"></div></section><section class="band" id="results" style="padding-top:0"></section>`;
  function runSearch() {
    const q = (S.q || "").trim().toLowerCase(), box = $("#results"); if (!box) return;
    if (!q) { box.innerHTML = `<div class="head"><h2>Popular searches</h2></div><div class="chips">${["harbor", "night", "jazz", "rain", "Juniper Static"].map(s => `<button class="chip" data-q="${esc(s)}">${esc(s)}</button>`).join("")}</div>`; return; }
    const ids = D.tracks.filter(t => [t.title, artistOf(t).name, albumOf(t).title, t.genre, ...t.moods].join(" ").toLowerCase().includes(q)).map(t => t.id);
    const als = D.albums.filter(a => (a.title + " " + byId(D.artists, a.artist).name).toLowerCase().includes(q));
    box.innerHTML = (als.length ? `<div class="head"><h2>Albums</h2></div><div class="shelf">${als.map(albumCard).join("")}</div>` : "")
      + `<div class="head" style="margin-top:18px"><h2>Songs</h2></div>${trackRows(ids, { empty: `Nothing matches "${q}". Try a genre or a mood like calm.` })}`;
    markRows();
  }
  V.library = () => `<section class="band"><h1>Your library</h1></section>
    <section class="band" style="padding-top:0">
      <div class="shelf">
        <a class="card" href="#liked"><span class="cover" style="background:var(--coral);display:grid;place-items:center;color:#fff">${I.heart.replace("<svg", '<svg width="64" height="64" fill="#fff"')}</span><b>Liked songs</b><small>${S.liked.size} songs</small></a>
        ${S.playlists.map(pl => `<a class="card" href="#playlist-${pl.id}"><span class="cover">${plCover(pl)}</span><b>${esc(pl.name)}</b><small>${pl.tracks.length} songs</small></a>`).join("")}
      </div>
      <form id="newpl" class="panel" style="margin-top:18px;max-width:520px">
        <label for="plname">New playlist</label>
        <div class="row"><input id="plname" type="text" maxlength="40" placeholder="Sunday cleanup" style="flex:1"><button class="btn" type="submit">Create</button></div>
      </form>
    </section>`;
  V.liked = () => `<section class="band"><div class="pl-head"><span class="cover" style="background:var(--coral);display:grid;place-items:center">${I.heart.replace("<svg", '<svg width="90" height="90" fill="#fff"')}</span><div><p class="kicker">Playlist</p><h1>Liked songs</h1><p>${S.liked.size} songs</p>${S.liked.size ? `<button class="btn" data-play="${[...S.liked].join(",")}" data-i="0">Play</button>` : ""}</div></div></section>
    <section class="band" style="padding-top:0">${trackRows([...S.liked], { empty: "Tap the heart on any song to keep it here." })}</section>`;
  V.playlist = id => {
    const pl = S.playlists.find(p => p.id === id); if (!pl) return V.notfound();
    return `<section class="band"><div class="pl-head"><span class="cover">${plCover(pl)}</span><div><p class="kicker">Playlist</p><h1>${esc(pl.name)}</h1><p>${pl.tracks.length} songs</p><div class="row">${pl.tracks.length ? `<button class="btn" data-play="${pl.tracks.join(",")}" data-i="0">Play</button>` : ""}<button class="btn ghost" data-delpl="${pl.id}">Delete playlist</button></div></div></div></section>
      <section class="band" style="padding-top:0">${trackRows(pl.tracks, { empty: "Add songs with the ••• button on any song." })}</section>`;
  };
  V["ai-mix"] = () => {
    const moodsAll = ["calm", "focus", "warm", "dreamy", "energetic", "driving", "romantic", "mellow", "bright"];
    return `<section class="band hero"><div><p class="kicker">AI mix</p><h1>Tell Ondine how you feel</h1><p>Pick moods and an energy level, and optionally a song to start from. Ondine ranks the catalog and explains each pick.</p></div><div class="cover">${cover("al5")}</div></section>
    <section class="band grid2">
      <div class="panel">
        <label>Moods</label>
        <div class="chips" id="moods">${moodsAll.map(m => `<button class="chip" data-mood="${m}" aria-pressed="${S.mix.moods.includes(m)}">${m}</button>`).join("")}</div>
        <label for="energy" style="margin-top:18px">Energy: <span id="ev">${S.mix.energy}</span></label>
        <input id="energy" type="range" min="0" max="100" value="${S.mix.energy}">
        <label for="seedt" style="margin-top:18px">Start from a song (optional)</label>
        <select id="seedt"><option value="">Any song</option>${D.tracks.map(t => `<option value="${t.id}" ${S.mix.seed === t.id ? "selected" : ""}>${esc(t.title)} · ${esc(artistOf(t).name)}</option>`).join("")}</select>
        <div class="row" style="margin-top:18px"><button class="btn" id="genmix">Make my mix</button></div>
        <p style="font-size:13px;color:var(--mute)">In this demo the ranking runs in your browser. In production the same request goes to the recommendation API, which asks Claude on Amazon Bedrock to rank and explain.</p>
      </div>
      <div id="mixout"><div class="empty">Your mix shows here.</div></div>
    </section>`;
  };
  V.notfound = () => `<section class="band"><h1>That page isn't here</h1><p><a href="#home">Back to home</a></p></section>`;

  // Local ranking that mirrors the API contract (see api/src/recommend.js).
  function makeMix() {
    const seed = byId(D.tracks, S.mix.seed), e = S.mix.energy;
    const scored = D.tracks.filter(t => t.id !== S.mix.seed).map(t => {
      const moodHits = t.moods.filter(m => S.mix.moods.includes(m));
      const energy = Math.min(100, Math.max(0, (t.bpm - 60) * 1.4));
      let score = moodHits.length * 3 - Math.abs(energy - e) / 18;
      const why = [];
      if (moodHits.length) why.push(moodHits.join(" and ") + " mood");
      if (Math.abs(energy - e) < 15) why.push("matches your energy");
      if (seed && t.genre === seed.genre) { score += 2; why.push("same genre as " + seed.title); }
      if (seed && t.artistId === seed.artistId) { score += 1; why.push("same artist"); }
      if (S.liked.has(t.id)) { score += 0.5; why.push("you liked it"); }
      return { t, score, why: why.join(", ") || "something new to try" };
    }).sort((a, b) => b.score - a.score).slice(0, 10);
    const ids = (seed ? [seed.id] : []).concat(scored.map(s => s.t.id));
    const why = (seed ? ["your starting song"] : []).concat(scored.map(s => s.why[0].toUpperCase() + s.why.slice(1)));
    S.lastMix = ids;
    $("#mixout").innerHTML = `<div class="head"><h2>Your mix</h2><div class="row"><button class="btn" data-play="${ids.join(",")}" data-i="0">Play mix</button><button class="btn ghost" id="savemix">Save as playlist</button></div></div>${trackRows(ids, { why })}`;
    markRows();
  }

  // ---------- router ----------
  function route() {
    const h = decodeURIComponent(location.hash.slice(1)) || "home";
    let html, v = h;
    if (h.startsWith("album-")) { html = V.album(h.slice(6)); v = "browse"; }
    else if (h.startsWith("genre-")) { html = V.genre(h.slice(6)); v = "browse"; }
    else if (h.startsWith("playlist-")) { html = V.playlist(h.slice(9)); v = "library"; }
    else if (h === "liked") { html = V.liked(); v = "library"; }
    else html = (V[h] || V.notfound)();
    $("#main").innerHTML = html;
    $("#main").scrollTop = 0;
    document.querySelectorAll("#nav a").forEach(a => a.classList.toggle("on", a.dataset.v === v));
    if (h === "search") { runSearch(); $("#q").focus(); }
    paintSide(); markRows();
  }
  function paintSide() {
    $("#sidelists").innerHTML = `<a href="#liked">Liked songs</a>` + S.playlists.map(p => `<a href="#playlist-${p.id}">${esc(p.name)}</a>`).join("");
  }

  // ---------- menus, toasts ----------
  let menuEl = null;
  function closeMenu() { menuEl?.remove(); menuEl = null; }
  function openMenu(btn, id) {
    closeMenu();
    menuEl = document.createElement("div"); menuEl.className = "menu"; menuEl.setAttribute("role", "menu");
    menuEl.innerHTML = `<button data-act="next" data-id="${id}">Play next</button>` +
      S.playlists.map(p => `<button data-act="add" data-pl="${p.id}" data-id="${id}">Add to ${esc(p.name)}</button>`).join("") +
      `<button data-act="album" data-id="${id}">Go to album</button>`;
    document.body.appendChild(menuEl);
    const r = btn.getBoundingClientRect(), mw = 220, mh = menuEl.offsetHeight;
    menuEl.style.left = Math.max(8, Math.min(innerWidth - mw - 8, r.right - mw)) + "px";
    menuEl.style.top = (r.bottom + mh > innerHeight - 100 ? r.top - mh : r.bottom) + "px";
    menuEl.querySelector("button").focus();
  }
  let tt;
  function toast(msg) { const el = $("#toast"); el.textContent = msg; el.classList.add("show"); clearTimeout(tt); tt = setTimeout(() => el.classList.remove("show"), 1800); }
  function toggleLike(id) {
    S.liked.has(id) ? S.liked.delete(id) : S.liked.add(id); save();
    document.querySelectorAll(`[data-like="${id}"]`).forEach(b => { const on = S.liked.has(id); b.innerHTML = on ? I.heart : I.heartO; b.setAttribute("aria-pressed", on); });
    paintPlayer();
    toast(S.liked.has(id) ? "Added to liked songs" : "Removed from liked songs");
  }

  // ---------- events ----------
  document.addEventListener("click", e => {
    const b = e.target.closest("button, li[data-qi]");
    if (menuEl && !e.target.closest(".menu") && !e.target.closest("[data-more]")) closeMenu();
    if (!b) return;
    const d = b.dataset;
    if (d.play) { playList(d.play.split(","), +d.i || 0); }
    else if (d.like) toggleLike(d.like);
    else if (d.more) { menuEl ? closeMenu() : openMenu(b, d.more); }
    else if (d.act) {
      const t = byId(D.tracks, d.id);
      if (d.act === "next") addNext(d.id);
      if (d.act === "album") location.hash = "album-" + t.albumId;
      if (d.act === "add") { const p = S.playlists.find(x => x.id === d.pl); if (!p.tracks.includes(d.id)) p.tracks.push(d.id); save(); paintSide(); toast("Added to " + p.name); }
      closeMenu();
    }
    else if (d.qi !== undefined) { S.qi = +d.qi; begin(); }
    else if (d.q) { S.q = d.q; $("#q").value = d.q; runSearch(); }
    else if (d.mood) { const m = d.mood, on = S.mix.moods.includes(m); S.mix.moods = on ? S.mix.moods.filter(x => x !== m) : [...S.mix.moods, m]; b.setAttribute("aria-pressed", !on); }
    else if (d.saveall) { albumTracks(d.saveall).forEach(id => S.liked.add(id)); save(); route(); toast("Album added to liked songs"); }
    else if (d.delpl) { S.playlists = S.playlists.filter(p => p.id !== d.delpl); save(); location.hash = "library"; toast("Playlist deleted"); }
    else if (b.id === "genmix") makeMix();
    else if (b.id === "savemix" && S.lastMix) { const p = { id: "p" + Date.now(), name: "AI mix · " + S.mix.moods.join(", "), tracks: S.lastMix.slice(), mine: true }; S.playlists.push(p); save(); paintSide(); toast("Saved " + p.name); }
  });
  document.addEventListener("input", e => {
    if (e.target.id === "q") { S.q = e.target.value; runSearch(); }
    if (e.target.id === "energy") { S.mix.energy = +e.target.value; $("#ev").textContent = S.mix.energy; }
    if (e.target.id === "seedt") S.mix.seed = e.target.value;
  });
  document.addEventListener("change", e => { if (e.target.id === "seedt") S.mix.seed = e.target.value; });
  document.addEventListener("submit", e => {
    if (e.target.id !== "newpl") return;
    e.preventDefault();
    const name = $("#plname").value.trim(); if (!name) { $("#plname").focus(); return; }
    const p = { id: "p" + Date.now(), name, tracks: [], mine: true };
    S.playlists.push(p); save(); location.hash = "playlist-" + p.id; toast("Created " + name);
  });
  document.addEventListener("keydown", e => {
    if (e.key === "Escape") closeMenu();
    if (e.code === "Space" && !e.target.closest("input, textarea, select, button")) { e.preventDefault(); toggle(); }
  });
  $("#play").onclick = toggle; $("#next").onclick = next; $("#prev").onclick = prev;
  $("#shuf").onclick = () => { S.shuffle = !S.shuffle; $("#shuf").setAttribute("aria-pressed", S.shuffle); if (S.shuffle && S.queue.length) { shuffleRest(); paintQueue(); } };
  $("#rep").onclick = () => { S.repeat = !S.repeat; $("#rep").setAttribute("aria-pressed", S.repeat); };
  $("#plike").onclick = () => { const t = cur(); if (t) toggleLike(t.id); };
  $("#seek").oninput = e => { S.offset = +e.target.value; $("#tcur").textContent = fmt(S.offset); };
  $("#seek").onchange = e => { S.offset = +e.target.value; if (S.playing) startAudio(S.offset); };
  $("#vol").value = S.volume;
  $("#vol").oninput = e => { S.volume = +e.target.value; if (A.master) A.master.gain.value = S.volume; save(); };
  $("#qbtn").onclick = () => { const q = $("#queue"); q.hidden = !q.hidden; paintQueue(); };
  $("#qclose").onclick = () => { $("#queue").hidden = true; };
  addEventListener("hashchange", route);
  addEventListener("claude:export", e => e.detail?.setRows?.(".tracks", D.tracks.map(t => ({ Song: t.title, Artist: artistOf(t).name, Album: albumOf(t).title, Genre: t.genre, Length: fmt(t.duration) }))));

  // ---------- boot ----------
  $("#shuf").innerHTML = I.shuffle; $("#prev").innerHTML = I.prev; $("#next").innerHTML = I.next; $("#rep").innerHTML = I.repeat;
  $("#qbtn").innerHTML = I.queue; $("#plike").innerHTML = I.heartO;
  if (API_BASE) console.info("Ondine API:", API_BASE);
  const hot = window.claude?.hot;
  hot?.snapshot?.(() => ({ q: S.q || "", mix: S.mix }));
  const start = d => { if (d?.mix) S.mix = d.mix; if (d?.q) S.q = d.q; paintPlayer(); route(); requestAnimationFrame(tick); };
  hot?.ready ? hot.ready(start) : start(hot?.data ?? {});
}

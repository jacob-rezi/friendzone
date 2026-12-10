// Everything on screen is a pure function of scroll progress p (0..1) plus the pointer,
// so scrolling back up replays it in reverse.
(() => {
  const q = new URLSearchParams(location.search);
  const fixedP = q.has('p') ? Math.min(1, Math.max(0, parseFloat(q.get('p')))) : null;
  const still = q.has('reducedMotion') || matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fine = matchMedia('(pointer: fine)').matches && !still;
  if (q.has('screenshot') || still) document.documentElement.classList.add('still');

  const FRIENDS = [
    { id: 'mina', name: 'Mina', tag: 'texts every morning', msg: 'morning!! did you sleep ok?' },
    { id: 'kai', name: 'Kai', tag: 'night owl', msg: "you're up late. what's on your mind?" },
    { id: 'sol', name: 'Sol', tag: 'gym buddy', msg: 'leg day. no excuses, i checked your calendar.' },
    { id: 'noor', name: 'Noor', tag: 'study partner', msg: 'chapter 4 today? i saved us a table.' },
    { id: 'dex', name: 'Dex', tag: 'hype man', msg: 'big interview at 2. you got this. run it once more?' },
    { id: 'ivy', name: 'Ivy', tag: 'checks in', msg: 'you went quiet yesterday. everything alright?' },
    { id: 'ren', name: 'Ren', tag: 'keeps you honest', msg: 'you said you would call your mother. did you?' },
    { id: 'bea', name: 'Bea', tag: 'feeds you', msg: 'have you eaten today? be honest.' },
    { id: 'otto', name: 'Otto', tag: 'sends memes', msg: 'i knocked a glass off the table thinking of you.', still: 'jpg' },
    { id: 'juno', name: 'Juno', tag: 'makes you playlists', msg: 'made you a playlist for the walk home.', still: 'jpg' },
    { id: 'pip', name: 'Pip', tag: 'always online', msg: 'beep. six hours of silence. status report?', still: 'jpg' },
    { id: 'vera', name: 'Vera', tag: 'long distance', msg: 'passing over your city right now. wave?', still: 'jpg' },
    { id: 'luna', name: 'Luna', tag: 'player two', msg: 'brewed you a luck potion. big day?', still: 'jpg' },
    { id: 'rio', name: 'Rio', tag: 'drags you outside', msg: "sun's out. you coming or what?", still: 'jpg' },
    { id: 'mochi', name: 'Mochi', tag: 'hugs first', msg: 'rough day? come here.', still: 'jpg' },
    { id: 'wim', name: 'Wim', tag: 'calms you down', msg: 'the sunflowers opened. how are you growing?', still: 'jpg' },
    { id: 'sora', name: 'Sora', tag: 'night shift', msg: 'still awake? me too. walk with me.', still: 'jpg' },
    { id: 'flora', name: 'Flora', tag: 'pure chaos', msg: 'no idea what day it is. hi!!', still: 'jpg' },
  ];
  // running order: mostly real people, a stylised friend every third slot or so.
  // The row opens centred on the fifth entry.
  const ORDER = ['otto', 'marcus', 'sol', 'ivy', 'leila', 'bea', 'mina', 'diego', 'yuki', 'kai', 'tom', 'sora', 'pip',
    'amara', 'priya', 'noor', 'finn', 'vera', 'juno', 'rio', 'luna', 'wim', 'dex', 'mochi', 'ren', 'flora'];
  FRIENDS.sort((x, y) => ORDER.indexOf(x.id) - ORDER.indexOf(y.id));
  const byId = (id) => FRIENDS.find((f) => f.id === id);

  const card = (f) => `<article class="card" data-id="${f.id}"><video src="assets/ch/${f.id}.mp4" poster="assets/ch/${f.id}.${f.still || 'webp'}" aria-label="${f.name}" autoplay muted loop playsinline preload="metadata"></video><span class="tag">${f.tag}</span><div class="meta"><span class="name">${f.name}</span><span class="msg">${f.msg}</span></div></article>`;

  const $ = (s) => document.querySelector(s);
  $('#trio').innerHTML = ['ivy', 'sol', 'mina'].map(byId).map(card).join('');
  const row = $('#row');
  row.innerHTML = [...FRIENDS, ...FRIENDS].map(card).join('');
  const strip = $('#strip');
  strip.innerHTML = [...FRIENDS, FRIENDS[0]].map(card).join('');

  const L = Object.fromEntries([...document.querySelectorAll('[data-z]')].map((el) => [el.dataset.z, el]));
  const cover = $('#cover');
  const beat = $('#beat');

  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const span = (p, a, b) => clamp((p - a) / (b - a));
  const ease = (t) => t * t * (3 - 2 * t);

  // depth of each plane: pointer drift (%), scroll lift (%), scroll zoom
  const DEPTH = {
    sky:    { ptr: 0.25, lift: 3,  zoom: 0.02 },
    paper:  { ptr: 0.4,  lift: 44, zoom: 0 },
    far:    { ptr: 0.6,  lift: 12, zoom: 0.08 },
    mid:    { ptr: 1.1,  lift: -2, zoom: 0.22 },
    doodle: { ptr: 1.6,  lift: -4, zoom: 0.34 },
    near:   { ptr: 2.4,  lift: -8, zoom: 0.6 },
    fly:    { ptr: 3.0,  lift: -10, zoom: 0.7 },
  };
  // idle life: each plane breathes on its own slow cycle [x %, y %, tilt deg, seconds]
  const SWAY = {
    far:    [0.5, 0.25, 0.15, 19],
    mid:    [0.25, 0.4, 0.22, 13],
    doodle: [0.3, 0.5, 0.8, 7],
    near:   [0.45, 0.6, 0.35, 10],
  };

  let px = 0, py = 0, tx = 0, ty = 0;
  const t0 = performance.now();

  function progress() {
    if (fixedP !== null) return fixedP;
    // the scroll story ends where the track ends; whatever follows it scrolls over the stage
    const max = $('#track').offsetHeight - innerHeight;
    return max > 0 ? clamp(scrollY / max) : 0;
  }

  function render(now) {
    const p = progress();
    const m = still ? 0 : 1;
    const push = ease(span(p, 0, 0.6));

    for (const [k, d] of Object.entries(DEPTH)) {
      const el = L[k];
      const w = SWAY[k];
      const ph = w ? ((now - t0) / 1000 / w[3]) * Math.PI * 2 : 0;
      const x = (px * d.ptr + (w ? Math.sin(ph) * w[0] : 0)) * m;
      const y = (py * d.ptr * 0.6 - push * d.lift + (w ? Math.cos(ph * 0.8) * w[1] : 0)) * m;
      const tilt = w ? Math.sin(ph * 1.3) * w[2] * m : 0;
      el.style.transform = `translate3d(${x}%, ${y}%, 0) rotate(${tilt}deg) scale(${1.02 + push * d.zoom * m})`;
    }
    // the collage opens outward and thins so the cast can take the centre
    L.mid.style.opacity = 1 - span(p, 0.3, 0.6) * 0.75;
    L.doodle.style.opacity = 1 - span(p, 0.12, 0.38);
    L.near.style.opacity = L.fly.style.opacity = 1 - span(p, 0.35, 0.6);

    const out = span(p, 0.04, 0.34);
    cover.style.opacity = 1 - out;
    cover.style.visibility = out >= 1 ? 'hidden' : 'visible';
    cover.style.transform = `translate3d(${-px * 0.5 * m}%, ${-ease(out) * 12 * m}vh, 0) scale(${1 + ease(out) * 0.06 * m})`;

    const inB = span(p, 0.42, 0.62);
    beat.style.opacity = inB;
    beat.style.visibility = inB <= 0 ? 'hidden' : 'visible';
    beat.style.transform = `translate3d(0, ${(1 - ease(inB)) * 6 * m}vh, 0)`;

    // cast row: one friend at a time swipes into the phone in the middle
    const cards = row.children;
    const n = FRIENDS.length;
    const pitch = cards[1].offsetLeft - cards[0].offsetLeft;
    const w = cards[0].offsetWidth;
    // cpos advances slowly by itself and is pushed by scrolling (see loop);
    // each card lingers in the phone, then flicks to the next
    const whole = Math.floor(cpos), frac = cpos - whole;
    const HOLD = 0.7; // share of each turn spent locked exactly in the screen
    const slide = frac < HOLD ? 0 : ease((frac - HOLD) / (1 - HOLD));
    const pos = (((whole + slide) % n) + n) % n + 4; // the second half of the row repeats the first
    row.style.transform = `translate3d(${row.parentElement.clientWidth / 2 - (pos * pitch + w / 2)}px, 0, 0)`;
    const live = inB > 0;
    // inside the phone: its own strip of full-screen clips, moved in step with the row
    const q = pos < n ? pos : pos - n; // same friend as the row's middle slot
    strip.style.transform = `translate3d(${-q * cards[0].offsetWidth}px, 0, 0)`;
    for (let i = 0; i < strip.children.length; i++) {
      const v = strip.children[i].firstElementChild;
      const want = live && Math.abs(i - q) < 1.02;
      if (want && v.paused) v.play().catch(() => {});
      else if (!want && !v.paused) v.pause();
    }
    for (let i = 0; i < cards.length; i++) {
      const d = Math.min(1, Math.abs(i - pos));
      cards[i].style.transform = `scale(${1 - d * 0.16})`;
      cards[i].style.opacity = 1 - d * 0.12;
      const v = cards[i].firstElementChild;
      const want = live && Math.abs(i - pos) < 1.2;
      if (want && v.paused) v.play().catch(() => {});
      else if (!want && !v.paused) v.pause();
    }
  }

  let cpos = 0, lastY = scrollY, lastT = performance.now();
  const IDLE = 0.3;      // cards per second with no scrolling
  const PER_SCREEN = 5;  // extra cards per screen height scrolled: scroll faster, swipe faster

  function loop(now) {
    px += (tx - px) * 0.07;
    py += (ty - py) * 0.07;
    const dt = Math.min(0.1, (now - lastT) / 1000);
    lastT = now;
    if (!still && fixedP === null) {
      cpos += IDLE * dt + ((scrollY - lastY) / innerHeight) * PER_SCREEN;
      lastY = scrollY;
    }
    render(now);
    requestAnimationFrame(loop);
  }

  if (fine) {
    addEventListener('pointermove', (e) => {
      tx = -(e.clientX / innerWidth - 0.5) * 2;
      ty = -(e.clientY / innerHeight - 0.5) * 2;
    });
  }

  // the popup comes from one friend: the card that was tapped, or Mina from the buttons
  const dlg = $('#dlg-get');
  function openGet(f = FRIENDS[0]) {
    $('#dlg-pic').src = `assets/ch/${f.id}.webp`;
    $('#dlg-tag').textContent = f.tag;
    $('#dlg-msg').textContent = f.msg;
    ['#dlg-name', '#dlg-name2', '#dlg-name3'].forEach((s) => { $(s).textContent = f.name; });
    setNote(false);
    dlg.showModal();
  }

  // number field: country dropdown, formatting as you type, a check before sending
  const SB_URL = 'https://nprpesediiwliaokakzx.supabase.co';
  const SB_KEY = 'sb_publishable_NlugtgoUMhiXthLW0WvAFQ_mBjBid8c';
  const lp = window.libphonenumber;
  const cc = $('#cc');
  const tel = $('#tel');
  const note = $('#dlg-note');
  const NOTE = note.textContent;
  function setNote(bad) {
    note.textContent = bad ? "That number doesn't look right. Check it and try again." : NOTE;
    note.classList.toggle('bad', bad);
  }
  if (lp) {
    const names = new Intl.DisplayNames([navigator.language || 'en'], { type: 'region' });
    const label = (c) => { try { return names.of(c); } catch { return c; } };
    cc.innerHTML = lp.getCountries()
      .map((c) => ({ c, n: label(c), d: lp.getCountryCallingCode(c) }))
      .sort((a, b) => a.n.localeCompare(b.n))
      .map((o) => `<option value="${o.c}">${o.n} (+${o.d})</option>`).join('');
    const region = (navigator.language || '').split('-')[1];
    cc.value = lp.getCountries().includes(region) ? region : 'US';
    const showCode = () => { $('#cc-code').textContent = '+' + lp.getCountryCallingCode(cc.value); };
    const format = () => {
      const typer = new lp.AsYouType(cc.value);
      tel.value = typer.input(tel.value);
      // someone typed a full +44... number: follow it
      if (tel.value.startsWith('+') && typer.getCountry()) { cc.value = typer.getCountry(); showCode(); }
    };
    showCode();
    cc.addEventListener('change', () => { showCode(); format(); tel.focus(); });
    tel.addEventListener('input', (e) => {
      setNote(false);
      if (!(e.inputType || '').startsWith('delete')) format();
    });
    dlg.querySelector('form').addEventListener('submit', (e) => {
      if (!e.submitter || e.submitter.value !== 'ok') return;
      e.preventDefault();
      if (!lp.isValidPhoneNumber(tel.value, cc.value)) { setNote(true); tel.focus(); return; }
      // save the number (public key: it can only call this one function), then let the friend answer
      const btn = e.submitter;
      btn.disabled = true;
      fetch(SB_URL + '/rest/v1/rpc/friendzone_signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', apikey: SB_KEY, Authorization: 'Bearer ' + SB_KEY },
        body: JSON.stringify({ p_phone: lp.parsePhoneNumber(tel.value, cc.value).number, p_country: cc.value, p_friend: $('#dlg-name').textContent.toLowerCase() }),
      }).then((r) => r.ok ? r.json() : false).catch(() => false).then((ok) => {
        btn.disabled = false;
        if (ok !== true) { note.textContent = 'That did not go through. Please try again.'; note.classList.add('bad'); return; }
        track('Number submitted');
        $('#dlg-msg').textContent = 'got it!! talk soon';
        note.textContent = 'Saved. ' + $('#dlg-name').textContent + ' will text you when we open.';
        tel.value = '';
        setTimeout(() => dlg.close(), 2200);
      });
    });
  }
  // events sent to Plausible: names only, never the phone number
  function track(name) { try { window.plausible && window.plausible(name); } catch (e) {} }

  // site information: totals come from our own /api/stats, which holds the Plausible key
  (async function siteInfo() {
    try {
      const r = await fetch('/api/stats');
      const d = r.ok ? await r.json() : null;
      if (d && d.configured && !d.error) {
        const nf = new Intl.NumberFormat();
        $('#si-visitors').textContent = nf.format(d.visitors);
        $('#si-download').textContent = nf.format(d.events['Download app']);
        $('#si-text').textContent = nf.format(d.events['Text Friendzone']);
        $('#si-number').textContent = nf.format(d.events['Number submitted']);
        $('#siteinfo').hidden = false;
      }
    } catch (e) { /* no stats endpoint: leave the strip hidden */ }
    if (!still) setTimeout(siteInfo, 60000);
  })();

  document.querySelectorAll('[data-open]').forEach((b) =>
    b.addEventListener('click', (e) => {
      e.preventDefault();
      track(b.classList.contains('textus') ? 'Text Friendzone' : 'Download app');
      openGet();
    }));
  document.querySelectorAll('.card').forEach((c) =>
    c.addEventListener('click', () => openGet(FRIENDS.find((f) => f.id === c.dataset.id))));
  // a click on the dimmed page closes it
  dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });

  if (q.has('screenshot')) {
    const done = () => requestAnimationFrame(() => requestAnimationFrame(() => { document.body.id = 'screenshot-ready'; }));
    Promise.all([...document.images].map((i) => i.complete ? 1 : new Promise((r) => { i.onload = i.onerror = r; })))
      .then(() => document.fonts.ready).then(done);
  }

  // logo: swap the image for the real drawing and write it in, letter by letter
  (async () => {
    const logo = $('#logo');
    try {
      const txt = await (await fetch('assets/friendzone-logo.svg')).text();
      const svg = new DOMParser().parseFromString(txt, 'image/svg+xml').documentElement;
      if (svg.nodeName !== 'svg') return;
      svg.removeAttribute('role');
      svg.setAttribute('aria-hidden', 'true');
      logo.replaceChildren(svg);
      const NS = 'http://www.w3.org/2000/svg';
      const defs = svg.insertBefore(document.createElementNS(NS, 'defs'), svg.firstChild);
      const letters = [...svg.querySelectorAll('path')]
        .map((el) => ({ el, box: el.getBBox() }))
        .sort((a, b) => a.box.x - b.box.x);
      letters.forEach(({ el, box }, i) => {
        const clip = defs.appendChild(document.createElementNS(NS, 'clipPath'));
        clip.id = 'lw' + i;
        const r = clip.appendChild(document.createElementNS(NS, 'rect'));
        const pad = 12;
        r.setAttribute('x', box.x - pad); r.setAttribute('y', box.y - pad);
        r.setAttribute('width', box.width + pad * 2); r.setAttribute('height', box.height + pad * 2);
        r.setAttribute('class', 'wipe');
        r.style.transitionDelay = (0.35 + i * 0.19) + 's';
        el.setAttribute('clip-path', `url(#lw${i})`);
      });
      requestAnimationFrame(() => requestAnimationFrame(() => logo.classList.add('write')));
    } catch (e) { /* keep the plain image */ }
  })();

  // "how this page was made": fill in the figures from the build records
  fetch('assets/build-stats.json').then((r) => r.ok ? r.json() : null).then((s) => {
    if (!s) return;
    const k = (n) => n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : Math.round(n / 1e3) + 'K';
    const usd = (n) => '$' + n.toFixed(2);
    const v = {
      time: s.minutes < 60 ? s.minutes + ' min' : Math.floor(s.minutes / 60) + ' h ' + (s.minutes % 60) + ' min',
      prompts: s.prompts, toolCalls: s.toolCalls, images: s.images, clips: s.clips,
      total: usd(s.totalUsd), claude: usd(s.claudeUsd), gemini: usd(s.geminiUsd),
      tokensOut: k(s.tokensOut), tokensRead: k(s.tokensRead),
      updated: new Date(s.updated).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }),
    };
    document.querySelectorAll('[data-stat]').forEach((el) => { if (v[el.dataset.stat] != null) el.textContent = v[el.dataset.stat]; });
  }).catch(() => {});

  requestAnimationFrame(loop);
})();

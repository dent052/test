// signature-site の動きの部品。<script src="motion.js"></script> で読み込み、window.SigMotion の関数を呼ぶ。
// どれも Promise を返す（await で終わりを待てる）。prefers-reduced-motion のときは動かさず最終状態にする。
// 雰囲気ごとの使い分けは SKILL.md の「動きの部品」を見る。
(function () {
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const frame = (ms, fn) => new Promise(done => { const t0 = performance.now(); const f = t => { const e = Math.min(1, (t - t0) / ms); fn(e); e < 1 ? requestAnimationFrame(f) : done(); }; requestAnimationFrame(f); });
  const overlay = host => { const c = document.createElement('canvas'); const r = host.getBoundingClientRect(); c.width = r.width; c.height = r.height; Object.assign(c.style, { position: 'absolute', inset: '0', width: '100%', height: '100%', pointerEvents: 'none', zIndex: 50 }); if (getComputedStyle(host).position === 'static') host.style.position = 'relative'; host.appendChild(c); return c; };
  const loaded = img => img.complete && img.naturalWidth ? Promise.resolve() : new Promise(r => { img.onload = r; img.onerror = r; });

  // 【クール】画像（キャラ）が細かい点の集まりから組み上がる。img は表示位置に置いた <img>
  async function dotReveal(img, { dot = 4, ms = 1500 } = {}) {
    await loaded(img);
    if (calm) { img.style.visibility = ''; return; }
    const host = img.offsetParent || img.parentElement, hr = host.getBoundingClientRect(), r = img.getBoundingClientRect();
    const c = overlay(host), g = c.getContext('2d');
    const off = document.createElement('canvas'); off.width = r.width | 0; off.height = r.height | 0;
    const og = off.getContext('2d'); og.drawImage(img, 0, 0, off.width, off.height);
    let d; try { d = og.getImageData(0, 0, off.width, off.height).data; } catch (e) { c.remove(); return; } // file:// で読めない時はそのまま表示
    img.style.visibility = 'hidden';
    const pts = []; for (let y = 0; y < off.height; y += dot) for (let x = 0; x < off.width; x += dot) { const k = (y * off.width + x) * 4; if (d[k + 3] > 120) pts.push([x, y, `rgb(${d[k]},${d[k + 1]},${d[k + 2]})`, Math.random() * ms * .6]); }
    const ox = r.left - hr.left, oy = r.top - hr.top;
    await frame(ms, e => { g.clearRect(0, 0, c.width, c.height); const t = e * ms; for (const [x, y, col, dl] of pts) { const p = Math.min(1, Math.max(0, (t - dl) / (ms * .35))); if (!p) continue; const q = 1 - (1 - p) ** 3; g.fillStyle = col; g.fillRect(ox + x + (1 - q) * (x % 7 - 3) * 12, oy + y - (1 - q) * 60, dot * q, dot * q); } });
    img.style.visibility = ''; c.remove();
  }

  // 【クール】文字がランダムな記号から1字ずつ正しい文字に変わる。改行は \n
  async function scramble(el, text, { speed = 45 } = {}) {
    el.style.whiteSpace = 'pre-line';
    if (calm) { el.textContent = text; return; }
    const R = 'アイウエオカキクケコ#%&*+=<>01ABCDEF'; let n = 0;
    while (n <= text.length) { el.textContent = [...text].map((ch, i) => ch === '\n' ? '\n' : i < n ? ch : R[Math.random() * R.length | 0]).join(''); await wait(speed); if (Math.random() < .5) n++; }
    el.textContent = text;
  }

  // 【クール】キャラが一瞬光って別のポーズ（src）に替わる。セクション切り替えで使う
  async function swap(img, src) {
    if (calm) { img.src = src; return; }
    const pre = new Image(); pre.src = src; await loaded(pre);
    const base = img.style.transform || '';
    img.style.transition = 'filter .12s, transform .25s';
    img.style.filter = 'brightness(3) contrast(.5)'; img.style.transform = base + ' scale(1.04,.96)';
    await wait(130); img.src = src; img.style.filter = ''; img.style.transform = base;
  }

  // 【クール】一瞬、画面が横に裂けて色がずれる。host は場面の要素、bgUrl はその背景画像、targets は色ずれさせる要素
  async function glitch(host, bgUrl, targets = [], { bursts = 6 } = {}) {
    if (calm) return;
    const bg = new Image(); bg.src = bgUrl; await loaded(bg);
    const c = overlay(host), g = c.getContext('2d');
    for (let k = 0; k < bursts; k++) {
      g.clearRect(0, 0, c.width, c.height);
      for (let i = 0; i < 9; i++) { const y = Math.random() * c.height, h = 4 + Math.random() * 28, dx = (Math.random() - .5) * 60; g.drawImage(bg, 0, y / c.height * bg.height, bg.width, h / c.height * bg.height, dx, y, c.width, h); }
      targets.forEach(t => t.style.filter = `drop-shadow(${(Math.random() - .5) * 14}px 0 0 rgba(255,0,80,.8)) drop-shadow(${(Math.random() - .5) * 14}px 0 0 rgba(0,220,255,.8))`);
      await wait(45);
    }
    targets.forEach(t => t.style.filter = ''); c.remove();
  }

  // 【共通・使い所を選ぶ】見出しの文字が上から1字ずつ落ちてきて並ぶ。大きな見出しに1か所だけ
  async function dropLetters(el, { step = 110 } = {}) {
    const text = el.textContent; if (calm) return;
    el.textContent = ''; el.setAttribute('aria-label', text);
    const spans = [...text].map((ch, i) => { const s = document.createElement('span'); s.textContent = ch; s.setAttribute('aria-hidden', 'true'); s.style.display = 'inline-block'; el.appendChild(s);
      return s.animate([{ transform: 'translateY(-120%) rotate(-12deg)', opacity: 0 }, { transform: 'translateY(8%) rotate(3deg)', opacity: 1, offset: .7 }, { transform: 'none', opacity: 1 }], { duration: 520, delay: i * step, easing: 'cubic-bezier(.2,.7,.3,1.2)', fill: 'backwards' }); });
    await Promise.all(spans.map(a => a.finished));
  }

  // 【共通・使い所を選ぶ】待機中、キャラが呼吸するように少し上下する。止めるときは戻り値の cancel()
  function idle(img) {
    if (calm) return { cancel() {} };
    const a = img.animate([{ translate: '0 0', scale: '1 1' }, { translate: '0 -1.2%', scale: '1 1.012' }, { translate: '0 0', scale: '1 1' }], { duration: 2600, iterations: Infinity, easing: 'ease-in-out' });
    return a;
  }

  // 【共通・使い所を選ぶ】四角いドットが波のように広がって、host の背景が nextUrl に替わる
  async function dotWipe(host, nextUrl, { cells = 24, ms = 900 } = {}) {
    const nx = new Image(); nx.src = nextUrl; await loaded(nx);
    const done = () => { host.style.backgroundImage = `url(${nextUrl})`; };
    if (calm) return done();
    const c = overlay(host), g = c.getContext('2d'), s = Math.ceil(c.width / cells), cols = Math.ceil(c.width / s), rows = Math.ceil(c.height / s);
    await frame(ms, e => { g.clearRect(0, 0, c.width, c.height); for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) { const k = Math.max(0, Math.min(1, e * 2.6 - (x + y) / (cols + rows) * 1.6)); if (!k) continue; const w = s * k; g.save(); g.beginPath(); g.rect(x * s + (s - w) / 2, y * s + (s - w) / 2, w, w); g.clip(); g.drawImage(nx, 0, 0, c.width, c.height); g.restore(); } });
    done(); c.remove();
  }

  const cover = (g, im, c) => { const k = Math.max(c.width / im.width, c.height / im.height), w = im.width * k, h = im.height * k; g.drawImage(im, (c.width - w) / 2, (c.height - h) / 2, w, h); };
  // 水彩のしみが広がる形のマスクで im を描き出す（内部用）
  async function bleedIn(host, im, ms, n, z) {
    const c = overlay(host), g = c.getContext('2d'); c.style.zIndex = z; const m = document.createElement('canvas'); m.width = c.width; m.height = c.height; const mg = m.getContext('2d'), M = Math.max(c.width, c.height);
    const B = Array.from({ length: n }, () => ({ x: Math.random() * c.width, y: Math.random() * c.height, d: Math.random() * .55, r: (.12 + Math.random() * .16) * M, k: Array.from({ length: 6 }, () => [Math.random() * 6.28, .15 + Math.random() * .3]) }));
    await frame(ms, e => { mg.clearRect(0, 0, m.width, m.height); for (const b of B) { const p = Math.max(0, Math.min(1, (e - b.d) / (1 - b.d))); if (!p) continue; const r = b.r * (1 - (1 - p) ** 2);
      for (const [a, o] of b.k) { const x = b.x + Math.cos(a) * r * o, y = b.y + Math.sin(a) * r * o, gr = mg.createRadialGradient(x, y, 0, x, y, r * .8); gr.addColorStop(0, '#000'); gr.addColorStop(.7, 'rgba(0,0,0,.9)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); mg.fillStyle = gr; mg.beginPath(); mg.arc(x, y, r * .8, 0, 7); mg.fill(); } }
      g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, c.width, c.height); g.drawImage(m, 0, 0); g.globalCompositeOperation = 'source-in'; cover(g, im, c); });
    return c;
  }

  // 【和やか・使い所を選ぶ】白い紙に水彩がしみるように、host の背景 url が広がって現れる。入口に1回だけ
  async function inkBleed(host, url, { ms = 2600 } = {}) {
    const im = new Image(); im.src = url; await loaded(im); const done = () => { host.style.backgroundImage = `url(${url})`; };
    if (calm) return done(); host.style.backgroundImage = 'none'; const c = await bleedIn(host, im, ms, 22, 0); done(); c.remove();
  }

  // 【和やか・使い所を選ぶ】鉛筆の下描き（白黒）の場面に、色がしみ込んでいく。host の背景 url。chars は一緒に色が付く要素
  async function colorSeep(host, url, chars = [], { ms = 2600 } = {}) {
    const im = new Image(); im.src = url; await loaded(im); if (calm) return;
    const c0 = overlay(host), g0 = c0.getContext('2d'); c0.style.zIndex = 0; g0.filter = 'grayscale(1) contrast(1.25) brightness(1.08)'; cover(g0, im, c0);
    chars.forEach(e => { e.style.filter = 'grayscale(1)'; e.style.transition = `filter ${ms * .7}ms ${ms * .3}ms`; });
    await wait(400); requestAnimationFrame(() => chars.forEach(e => e.style.filter = ''));
    const c = await bleedIn(host, im, ms, 22, 0); c0.remove(); c.remove(); chars.forEach(e => e.style.transition = '');
  }

  // 【和やか・かなり場所を選ぶ】page（場面の要素）が本のページのように左を軸にめくれ、下の要素が出る。page は呼んだあと見えなくなる
  async function pageTurn(page, { ms = 1300 } = {}) {
    if (calm) { page.style.visibility = 'hidden'; return; }
    page.parentElement.style.perspective = '1800px'; page.style.transformOrigin = 'left center'; page.style.backfaceVisibility = 'hidden';
    await page.animate([{ transform: 'rotateY(0deg)', filter: 'brightness(1)' }, { transform: 'rotateY(-100deg)', filter: 'brightness(.7)' }], { duration: ms, easing: 'cubic-bezier(.45,.05,.4,1)' }).finished;
    page.style.visibility = 'hidden';
  }

  // 【和やか・使い所を選ぶ】見出しがペンで書くように左から1字ずつ現れる。手書き系フォントの見出し1か所に
  async function handwrite(el, { step = 260 } = {}) {
    const text = el.textContent; if (calm) return;
    el.textContent = ''; el.setAttribute('aria-label', text);
    const a = [...text].map((ch, i) => { const s = document.createElement('span'); s.textContent = ch; s.setAttribute('aria-hidden', 'true'); s.style.display = 'inline-block'; el.appendChild(s);
      return s.animate([{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0 0 0)' }], { duration: 320, delay: i * step, easing: 'ease-in-out', fill: 'backwards' }); });
    await Promise.all(a.map(x => x.finished));
  }

  // 【和やか・好き】作品の絵（キャラ以外）が、ふだんは止まっていて数秒に一度だけ上の端を軸にカタッと揺れる。止めるときは戻り値の cancel()
  function jiggle(el, { every = 2600, delay = 0 } = {}) {
    if (calm) return { cancel() {} };
    el.style.transformOrigin = '50% 0';
    return el.animate([{ transform: 'rotate(0)' }, { transform: 'rotate(0)', offset: .6 }, { transform: 'rotate(-2.5deg)', offset: .65 }, { transform: 'rotate(2deg)', offset: .7 }, { transform: 'rotate(-1.5deg)', offset: .75 }, { transform: 'rotate(1deg)', offset: .8 }, { transform: 'rotate(0)', offset: .85 }, { transform: 'rotate(0)' }], { duration: every, delay, iterations: Infinity, composite: 'add' });
  }

  // 【和やか・好き】見出しの文字が1字ずつ置かれ、左右交互に2度だけ傾いて並ぶ（ばらばらに傾けない）
  async function placeLetters(el, { step = 140 } = {}) {
    const text = el.textContent; el.setAttribute('aria-label', text); el.textContent = '';
    const a = [...text].map((ch, i) => { const s = document.createElement('span'); s.textContent = ch; s.setAttribute('aria-hidden', 'true'); s.style.display = 'inline-block'; s.style.rotate = (i % 2 ? 2 : -2) + 'deg'; el.appendChild(s);
      return calm ? null : s.animate([{ scale: '1.2', opacity: 0 }, { scale: '1', opacity: 1 }], { duration: 160, delay: i * step, easing: 'ease-out', fill: 'backwards' }); }).filter(Boolean);
    await Promise.all(a.map(x => x.finished));
  }

  window.SigMotion = { dotReveal, scramble, swap, glitch, dropLetters, idle, dotWipe, inkBleed, colorSeep, pageTurn, handwrite, jiggle, placeLetters };
})();

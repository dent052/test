// usage: node shoot.js <site_dir>
// （入口があれば入口 →）本編 → メニュー各項目 を PC(1440x900) とスマホ(390x844) で撮り <site_dir>/_shots/ に保存する。
// 各画面で「文字どうしの重なり」と「画面からはみ出した文字」を検出して表示する。
const { chromium } = require('playwright');
const path = require('path');

// ページ内で実行：見えている文字の矩形を集め、重なり・はみ出しを返す
function inspect() {
  // 画像のその位置が不透明か（透過PNGの透明部分は「隠している」に数えない）
  const shown = e => { for (; e; e = e.parentElement) { const s = getComputedStyle(e); if (s.display === 'none' || s.visibility === 'hidden' || +s.opacity < 0.1) return false; } return true; };
  const opaqueAt = (img, x, y) => {
    if (!shown(img)) return false;
    try {
      const r = img.getBoundingClientRect(), W = img.naturalWidth, H = img.naturalHeight;
      if (!W || !H) return false;
      const fit = getComputedStyle(img).objectFit;
      let sx = r.width / W, sy = r.height / H, ox = 0, oy = 0;
      if (fit === 'contain' || fit === 'cover') {
        const k = fit === 'contain' ? Math.min(sx, sy) : Math.max(sx, sy);
        ox = (r.width - W * k) / 2; oy = (r.height - H * k) / 2; sx = sy = k;
      }
      const px = Math.floor((x - r.left - ox) / sx), py = Math.floor((y - r.top - oy) / sy);
      if (px < 0 || py < 0 || px >= W || py >= H) return false;
      const c = document.createElement('canvas'); c.width = c.height = 1;
      const g = c.getContext('2d'); g.drawImage(img, px, py, 1, 1, 0, 0, 1, 1);
      return g.getImageData(0, 0, 1, 1).data[3] > 128;
    } catch (e) { return true; }
  };
  const vw = innerWidth, vh = innerHeight, boxes = [];
  // 開いているダイアログがあれば、その中だけを見る（後ろの本編は隠れている前提）
  const dlg = [...document.querySelectorAll('[role=dialog]')].find(d => d.getClientRects().length && getComputedStyle(d).visibility !== 'hidden' && +getComputedStyle(d).opacity > 0.1);
  const covered = [];
  // pointer-events:none の画像も当たり判定に入れる
  const pe = document.createElement('style'); pe.textContent = '*{pointer-events:auto!important}'; document.head.append(pe);
  const walker = document.createTreeWalker(dlg || document.body, NodeFilter.SHOW_TEXT);
  for (let n; (n = walker.nextNode());) {
    const t = n.textContent.trim();
    if (!t) continue;
    const el = n.parentElement;
    let vis = true;
    for (let e = el; e; e = e.parentElement) {
      const s = getComputedStyle(e);
      if (s.display === 'none' || s.visibility === 'hidden' || +s.opacity < 0.1) { vis = false; break; }
    }
    if (!vis || el.closest('noscript,script,style,[aria-hidden="true"]')) continue;
    // 画面外読み上げ用（sr-only）の文字は数えない
    const er = el.getBoundingClientRect(); if (er.width <= 2 || er.height <= 2) continue;
    // 流れている（アニメーション中の）文字は、はみ出しを数えない
    const moving = (() => { for (let e = el; e; e = e.parentElement) if (e.getAnimations().some(a => a.playState === 'running')) return true; return false; })();
    const r = document.createRange(); r.selectNodeContents(n);
    const fs = parseFloat(getComputedStyle(el).fontSize);
    for (const q of r.getClientRects()) {
      if (q.width < 3 || q.height < 3) continue;
      // 字面だけに縮める（行の高さの余白を除く）
      const h = Math.min(q.height, fs * 0.8), top = q.top + (q.height - h) / 2;
      const bb = { left: q.left, right: q.right, top, bottom: top + h, width: q.width, height: h };
      // 別の物（入口のダイアログなど）に覆われて見えない文字は数えない。画像の下は数える
      const cx = Math.min(Math.max(bb.left + bb.width / 2, 1), vw - 1), cy = Math.min(Math.max(top + h / 2, 1), vh - 1);
      const hit = document.elementFromPoint(cx, cy);
      // 画像の下に隠れた小さな文字（大きな見出しが主役に重なるのは可）
      const stack = document.elementsFromPoint(cx, cy);
      const mine = stack.findIndex(e => e === el || el.contains(e));
      const imgAbove = stack.slice(0, mine < 0 ? stack.length : mine).find(e => e.tagName === 'IMG' && opaqueAt(e, cx, cy));
      if (imgAbove && fs < 48) covered.push(`画像の下に隠れた文字: 「${t.slice(0, 20)}」`);
      const ownText = h2 => [...h2.childNodes].some(c => c.nodeType === 3 && c.textContent.trim());
      if (hit && hit !== el && !el.contains(hit) && !hit.contains(el) && !hit.closest('img,picture') && !ownText(hit)) continue;
      boxes.push({ el, t: t.slice(0, 20), b: bb, moving, fs });
    }
  }
  pe.remove();
  const out = [...covered];
  for (const { t, fs } of boxes) if (fs < 11) out.push(`小さすぎる文字(${fs}px): 「${t}」`);
  // システムフォント・Noto のまま、または Web フォントが読み込めていない文字
  const sys = /^(system-ui|-apple-system|sans-serif|serif|monospace|arial|helvetica|meiryo|hiragino.*|yu gothic|yugothic|noto sans jp|noto serif jp|ms pgothic|osaka)$/i;
  const seenF = new Set();
  for (const { el, t } of boxes) {
    const fam = getComputedStyle(el).fontFamily.split(',')[0].trim().replace(/["']/g, '');
    if (seenF.has(fam)) continue; seenF.add(fam);
    if (sys.test(fam)) out.push(`システムフォントのまま(${fam}): 「${t}」`);
    else if (![...document.fonts].some(f => f.family.replace(/["']/g, '') === fam && f.status === 'loaded')) out.push(`フォントが読み込めていない(${fam}): 「${t}」`);
  }
  for (const { t, b, moving } of boxes) {
    if (moving) continue;
    const inside = Math.max(0, Math.min(b.right, vw) - Math.max(b.left, 0)) * Math.max(0, Math.min(b.bottom, vh) - Math.max(b.top, 0));
    if (inside > 0 && inside < b.width * b.height * 0.5) out.push(`半分以上はみ出し: 「${t}」`);
  }
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
    const A = boxes[i], B = boxes[j];
    if (A.el === B.el || A.el.contains(B.el) || B.el.contains(A.el)) continue;
    const w = Math.min(A.b.right, B.b.right) - Math.max(A.b.left, B.b.left);
    const h = Math.min(A.b.bottom, B.b.bottom) - Math.max(A.b.top, B.b.top);
    const small = Math.min(A.b.width * A.b.height, B.b.width * B.b.height);
    if (w > 0 && h > 0 && w * h > small * 0.15) out.push(`重なり: 「${A.t}」と「${B.t}」`);
  }
  window.__tb = boxes.filter(x => !x.moving && x.b.width > 8).map(x => ({ t: x.t, c: getComputedStyle(x.el).color, b: x.b, fs: x.fs }));
  return [...new Set(out)];
}

// ページ内で実行：inspect が残した文字の矩形ごとに、背後の明るさと文字色のコントラスト比を測る
async function contrast(src) {
  const im = new Image(); im.src = src; await im.decode();
  const c = document.createElement('canvas'); c.width = im.width; c.height = im.height;
  const g = c.getContext('2d'); g.drawImage(im, 0, 0);
  const lum = (r, gg, b) => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(gg) + 0.0722 * f(b); };
  const out = [], seen = new Set();
  for (const { t, c: col, b, fs } of window.__tb || []) {
    const m = col.match(/[\d.]+/g); if (!m || (m[3] !== undefined && +m[3] < 0.3)) continue;
    // 文字のすぐ外側の帯（上下左右 6px）を背景として測る。文字の内側は文字色を拾うので使わない
    const L = [], pad = 6;
    const ring = (x, y, w, h) => { x = Math.max(0, Math.floor(x)); y = Math.max(0, Math.floor(y)); w = Math.min(c.width - x, Math.ceil(w)); h = Math.min(c.height - y, Math.ceil(h)); if (w < 1 || h < 1) return; const d = g.getImageData(x, y, w, h).data; for (let i = 0; i < d.length; i += 8) L.push(lum(d[i], d[i + 1], d[i + 2])); };
    ring(b.left - pad, b.top - pad, b.width + 2 * pad, pad); ring(b.left - pad, b.bottom, b.width + 2 * pad, pad);
    ring(b.left - pad, b.top, pad, b.height); ring(b.right, b.top, pad, b.height);
    if (L.length < 10) continue;
    L.sort((p, q) => p - q);
    const bg = L[L.length >> 1], tx = lum(+m[0], +m[1], +m[2]);
    const ratio = (Math.max(bg, tx) + 0.05) / (Math.min(bg, tx) + 0.05);
    const need = fs >= 24 ? 3 : 4.5; // WCAG: 本文 4.5、大きい文字 3
    if (ratio < need && !seen.has(t)) { seen.add(t); out.push(`読みにくい文字（コントラスト ${ratio.toFixed(1)}、必要 ${need}）: 「${t}」`); }
  }
  return out;
}

(async () => {
  const dir = path.resolve(process.argv[2]);
  const out = path.join(dir, '_shots');
  require('fs').mkdirSync(out, { recursive: true });
  const b = await chromium.launch({ args: ['--allow-file-access-from-files'] });
  const errors = [], issues = [], seenC = new Set();
  for (const [tag, vp] of [['pc', { width: 1440, height: 900 }], ['sp', { width: 390, height: 844 }]]) {
    const p = await b.newPage({ viewport: vp });
    p.on('pageerror', e => errors.push(`${tag}: ${e.message}`));
    await p.goto('file://' + path.join(dir, 'index.html'), { waitUntil: 'networkidle' });
    await p.waitForTimeout(1500);
    const shot = async name => {
      await p.screenshot({ path: `${out}/${tag}-${name}.png` });
      for (const s of await p.evaluate(inspect)) issues.push(`${tag}-${name}: ${s}`);
      // 文字と背後の絵のコントラスト（撮った画像の、文字の範囲の明るさの中央値と文字色を比べる）
      const png = 'data:image/png;base64,' + require('fs').readFileSync(`${out}/${tag}-${name}.png`).toString('base64');
      for (const s of await p.evaluate(contrast, png)) if (!seenC.has(tag + s.replace(/（.*?）/, ''))) { seenC.add(tag + s.replace(/（.*?）/, '')); issues.push(`${tag}-${name}: ${s}`); }
    };
    // 入口の画面はもう作らない。古いサイトに残っていれば閉じてから撮る
    const gate = p.locator('[role=dialog]:visible button').first();
    if (await gate.count()) { await shot('0-gate'); await gate.click({ timeout: 3000 }).catch(() => {}); }
    await p.waitForTimeout(3500);
    await shot('1-main');
    const items = p.locator('nav button, nav a');
    const n = await items.count();
    for (let i = 0; i < n; i++) {
      await items.nth(i).click({ timeout: 3000 }).catch(() => {});
      await p.waitForTimeout(2000);
      await shot(`${i + 2}-nav${i + 1}`);
    }
  }
  // 画像の検査：色の量（モノクロ検出）と、続く2画面の差（同じ構図の検出）。しきい値は過去30サイトと人の判定で合わせた
  const fs = require('fs');
  const shots = fs.readdirSync(out).filter(f => /^(pc|sp)-\d+-/.test(f) && !/-0-gate/.test(f))
    .sort((x, y) => x.slice(0, 2).localeCompare(y.slice(0, 2)) || parseInt(x.split('-')[1]) - parseInt(y.split('-')[1]));
  const mp = await b.newPage();
  const stats = {};
  for (const f of shots) {
    stats[f] = await mp.evaluate(async src => {
      const im = new Image(); im.src = src; await im.decode();
      const c = document.createElement('canvas'); c.width = 160; c.height = 100;
      const g = c.getContext('2d'); g.drawImage(im, 0, 0, 160, 100);
      const d = g.getImageData(0, 0, 160, 100).data; let col = 0;
      for (let i = 0; i < d.length; i += 4) { const mx = Math.max(d[i], d[i + 1], d[i + 2]), mn = Math.min(d[i], d[i + 1], d[i + 2]); if (mx > 40 && (mx - mn) / mx > 0.25) col++; }
      g.drawImage(im, 0, 0, 48, 30); const s = [...g.getImageData(0, 0, 48, 30).data];
      return { col: col / (160 * 100), s };
    }, 'data:image/png;base64,' + fs.readFileSync(path.join(out, f)).toString('base64'));
  }
  shots.forEach((f, i) => {
    if (stats[f].col < 0.25) issues.push(`${f}: 色が少ない（彩度のある所が${Math.round(stats[f].col * 100)}%）。モノクロに見える`);
    const g = shots[i - 1];
    // 本編→最初のセクションは同じでもよい。それ以降の続く2画面を比べる
    if (g && g.slice(0, 2) === f.slice(0, 2) && !/-1-main/.test(g)) {
      const A = stats[g].s, B = stats[f].s; let sum = 0, n = 0;
      for (let k = 0; k < A.length; k += 4) { sum += Math.abs(A[k] - B[k]) + Math.abs(A[k + 1] - B[k + 1]) + Math.abs(A[k + 2] - B[k + 2]); n += 3; }
      if (sum / n < 8) issues.push(`${g} と ${f}: ほぼ同じ構図（差 ${Math.round(sum / n)}）。セクションごとに画面を変える`);
    }
  });
  await b.close();
  console.log(errors.length ? 'JSエラー:\n' + errors.join('\n') : 'JSエラーなし');
  console.log(issues.length ? '文字の問題（全部直す）:\n' + issues.join('\n') : '文字の重なり・はみ出しなし');
})();

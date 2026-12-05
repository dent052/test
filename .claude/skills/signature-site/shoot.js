// usage: node shoot.js <site_dir>
// 入口 → 本編 → メニュー各項目 を PC(1440x900) とスマホ(390x844) で撮り <site_dir>/_shots/ に保存する。
// 各画面で「文字どうしの重なり」と「画面からはみ出した文字」を検出して表示する。
const { chromium } = require('playwright');
const path = require('path');

// ページ内で実行：見えている文字の矩形を集め、重なり・はみ出しを返す
function inspect() {
  const vw = innerWidth, vh = innerHeight, boxes = [];
  // 開いているダイアログがあれば、その中だけを見る（後ろの本編は隠れている前提）
  const dlg = [...document.querySelectorAll('[role=dialog]')].find(d => d.getClientRects().length && getComputedStyle(d).visibility !== 'hidden' && +getComputedStyle(d).opacity > 0.1);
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
      const ownText = h2 => [...h2.childNodes].some(c => c.nodeType === 3 && c.textContent.trim());
      if (hit && hit !== el && !el.contains(hit) && !hit.contains(el) && !hit.closest('img,picture') && !ownText(hit)) continue;
      boxes.push({ el, t: t.slice(0, 20), b: bb, moving, fs });
    }
  }
  const out = [];
  for (const { t, fs } of boxes) if (fs < 11) out.push(`小さすぎる文字(${fs}px): 「${t}」`);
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
  return [...new Set(out)];
}

(async () => {
  const dir = path.resolve(process.argv[2]);
  const out = path.join(dir, '_shots');
  require('fs').mkdirSync(out, { recursive: true });
  const b = await chromium.launch();
  const errors = [], issues = [];
  for (const [tag, vp] of [['pc', { width: 1440, height: 900 }], ['sp', { width: 390, height: 844 }]]) {
    const p = await b.newPage({ viewport: vp });
    p.on('pageerror', e => errors.push(`${tag}: ${e.message}`));
    await p.goto('file://' + path.join(dir, 'index.html'), { waitUntil: 'networkidle' });
    await p.waitForTimeout(1500);
    const shot = async name => {
      await p.screenshot({ path: `${out}/${tag}-${name}.png` });
      for (const s of await p.evaluate(inspect)) issues.push(`${tag}-${name}: ${s}`);
    };
    await shot('0-gate');
    await p.locator('[role=dialog] button').first().click({ timeout: 3000 }).catch(() => errors.push(`${tag}: 入口のボタンが見つからない`));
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
  await b.close();
  console.log(errors.length ? 'JSエラー:\n' + errors.join('\n') : 'JSエラーなし');
  console.log(issues.length ? '文字の問題（全部直す）:\n' + issues.join('\n') : '文字の重なり・はみ出しなし');
})();

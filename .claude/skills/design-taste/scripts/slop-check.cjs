#!/usr/bin/env node
// slop-check: ページを実際に描画し、計算済みスタイルと DOM から「AIっぽいデザイン」のパターンを決定的に数える。
// LLM に見た目を判定させない（Krebs 2026 の方式に倣う）。
// 使い方: node slop-check.cjs <URL または HTMLファイル> [--json] [--width 1440]
let chromium;
try { ({ chromium } = require('playwright')); } catch {
  console.error('playwright が見つかりません。npm i -D playwright && npx playwright install chromium を実行してください。');
  process.exit(2);
}
const { pathToFileURL } = require('node:url');
const { existsSync } = require('node:fs');
const { resolve } = require('node:path');

const args = process.argv.slice(2);
const target = args.find(a => !a.startsWith('--'));
const asJson = args.includes('--json');
const wi = args.indexOf('--width');
const width = wi >= 0 ? Number(args[wi + 1]) : 1440;
if (!target) {
  console.error('使い方: node slop-check.cjs <URL または HTMLファイル> [--json] [--width 1440]');
  process.exit(2);
}
(async () => {
const url = existsSync(target) ? pathToFileURL(resolve(target)).href : target;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width, height: 900 } });
await page.goto(url, { waitUntil: 'networkidle', timeout: 30000 }).catch(() => page.goto(url, { waitUntil: 'load' }));
await page.waitForTimeout(500);

const findings = await page.evaluate(() => {
  const out = [];
  const add = (id, label, fix, hits) => { if (hits.length) out.push({ id, label, fix, count: hits.length, examples: hits.slice(0, 3) }); };
  const els = [...document.querySelectorAll('body *')].filter(e => {
    const r = e.getBoundingClientRect();
    const cs = getComputedStyle(e);
    return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none';
  });
  const desc = e => {
    let s = e.tagName.toLowerCase();
    if (e.id) s += '#' + e.id;
    else if (typeof e.className === 'string' && e.className.trim()) s += '.' + e.className.trim().split(/\s+/).slice(0, 2).join('.');
    const t = (e.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 40);
    return t ? `${s} 「${t}」` : s;
  };
  const parseRGB = c => { const m = c && c.match(/rgba?\(([^)]+)\)/); if (!m) return null; const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 }; };
  const hsl = ({ r, g, b }) => { r /= 255; g /= 255; b /= 255; const mx = Math.max(r, g, b), mn = Math.min(r, g, b); let h = 0, s = 0; const l = (mx + mn) / 2; if (mx !== mn) { const d = mx - mn; s = l > .5 ? d / (2 - mx - mn) : d / (mx + mn); h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h *= 60; } return { h, s, l }; };
  const lum = ({ r, g, b }) => { const f = v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }; return .2126 * f(r) + .7152 * f(g) + .0722 * f(b); };
  const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
  const isPurple = c => { const p = parseRGB(c); if (!p || p.a < .5) return false; const { h, s, l } = hsl(p); return h >= 228 && h <= 295 && s > .4 && l > .25 && l < .75; };
  const bgOf = e => { for (let n = e; n; n = n.parentElement) { const c = parseRGB(getComputedStyle(n).backgroundColor); if (c && c.a > .9) return c; if (getComputedStyle(n).backgroundImage !== 'none') return null; } return { r: 255, g: 255, b: 255, a: 1 }; };
  const ownText = e => [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim().length > 1);

  // 1. フォント
  const fam = e => getComputedStyle(e).fontFamily.split(',')[0].replace(/["']/g, '').trim().toLowerCase();
  const headings = els.filter(e => /^H[1-3]$/.test(e.tagName));
  const textEls = els.filter(ownText);
  const generic = ['inter', 'roboto', 'arial', 'helvetica', 'open sans', 'lato', 'system-ui', '-apple-system', 'segoe ui', 'sans-serif'];
  const famCount = {};
  textEls.forEach(e => { const f = fam(e); famCount[f] = (famCount[f] || 0) + (e.innerText || '').length; });
  const total = Object.values(famCount).reduce((a, b) => a + b, 0) || 1;
  const genericShare = Object.entries(famCount).filter(([f]) => generic.includes(f)).reduce((a, [, v]) => a + v, 0) / total;
  if (genericShare > .8 && headings.every(h => generic.includes(fam(h))))
    add('generic-font', '見出しも本文も Inter / Roboto / システムフォントだけ', '見出しに個性のある書体を1つ決め、本文と強いコントラストで組む（例: セリフ×等幅、太さ200と800）', [`汎用フォントの文字量比 ${(genericShare * 100).toFixed(0)}%`]);
  const llmFav = ['space grotesk', 'instrument serif', 'geist', 'syne', 'fraunces'];
  add('llm-favorite-font', 'AIが好んで選ぶ書体（Space Grotesk / Instrument Serif / Geist / Syne / Fraunces）', '別の書体を選ぶ。「避けて」と言うだけでは次の定番に移るので、具体名で指定する', textEls.filter(e => llmFav.includes(fam(e))).map(desc));
  add('serif-italic-accent', '見出しの1語だけセリフ体イタリック', '強調はその語の意味に合う方法で（色・太さ・下線など）。全見出しで繰り返さない', els.filter(e => (e.tagName === 'EM' || e.tagName === 'I' || e.tagName === 'SPAN') && e.closest('h1,h2') && getComputedStyle(e).fontStyle === 'italic' && /serif/.test(getComputedStyle(e).fontFamily) && !/sans/.test(getComputedStyle(e).fontFamily.split(',')[0])).map(desc));

  // 2. 色
  const ctas = els.filter(e => e.tagName === 'BUTTON' || (e.tagName === 'A' && parseRGB(getComputedStyle(e).backgroundColor)?.a > .5));
  add('purple-cta', 'ボタンが紫・インディゴ（VibeCode Purple）', 'ブランドや内容から主色を決め、色に意味（主操作・警告・成功）を持たせる', ctas.filter(e => isPurple(getComputedStyle(e).backgroundColor) || /(#[0-9a-f]{3,6}|rgb)/i.test(getComputedStyle(e).backgroundImage) && /gradient/.test(getComputedStyle(e).backgroundImage) && [...getComputedStyle(e).backgroundImage.matchAll(/rgba?\([^)]+\)/g)].some(m => isPurple(m[0]))).map(desc));
  const grads = els.filter(e => /gradient/.test(getComputedStyle(e).backgroundImage) || (/text/.test(getComputedStyle(e).backgroundClip || getComputedStyle(e).webkitBackgroundClip || '') && /gradient/.test(getComputedStyle(e).backgroundImage)));
  if (grads.length >= 3) add('gradient-everything', 'グラデーションの多用（背景・見出し・ボタン）', 'グラデーションは1か所に絞るか、無地＋質感（ノイズ・紙・写真）に置き換える', grads.map(desc));
  const bodyBg = bgOf(document.body) || { r: 255, g: 255, b: 255 };
  if (lum(bodyBg) < .05) {
    const upper = els.filter(e => getComputedStyle(e).textTransform === 'uppercase' && ownText(e));
    add('perma-dark', '常時ダークモード（＋灰色の本文・大文字ラベル）', 'ライト/ダークは内容と使う場面で選ぶ。ダークにするなら本文は十分明るく、ラベルの大文字は控える', [`body 背景 rgb(${bodyBg.r},${bodyBg.g},${bodyBg.b})`, `大文字ラベル ${upper.length}個`]);
  }
  const lowC = textEls.filter(e => { const fg = parseRGB(getComputedStyle(e).color); const bg = bgOf(e); if (!fg || !bg) return false; const fs = parseFloat(getComputedStyle(e).fontSize); const need = fs >= 24 || (fs >= 18.66 && Number(getComputedStyle(e).fontWeight) >= 700) ? 3 : 4.5; return contrast(fg, bg) < need; });
  add('low-contrast', '文字のコントラスト不足（WCAG AA 未満）', '本文は 4.5:1 以上、大きな文字は 3:1 以上にする', lowC.map(e => `${desc(e)} ${contrast(parseRGB(getComputedStyle(e).color), bgOf(e)).toFixed(2)}:1`));
  add('colored-glow', '色つきの大きな光彩・影（glow）', '影は奥行きを示す用途だけに。色は付けず、ぼかしは控えめに', els.filter(e => { const s = getComputedStyle(e).boxShadow; if (s === 'none') return false; return [...s.matchAll(/rgba?\([^)]+\)[^,]*?(\d+)px\s+(\d+)px\s+(\d+)px/g)].some(m => { const c = parseRGB(m[0]); const { s: sat } = hsl(c); return sat > .35 && Number(m[3]) >= 16; }) || [...s.matchAll(/rgba?\([^)]+\)/g)].some(m => { const c = parseRGB(m[0]); return hsl(c).s > .5 && c.a > .25 && /\b(2\d|[3-9]\d)px/.test(s); }); }).map(desc));

  // 3. レイアウト
  const h1 = document.querySelector('h1');
  if (h1 && getComputedStyle(h1).textAlign === 'center') add('centered-hero', '中央揃えのヒーロー見出し', '左揃え・非対称・画像主体など、内容に合った構図を検討する', [desc(h1)]);
  if (h1) {
    let prev = h1.previousElementSibling;
    if (!prev && h1.parentElement) prev = h1.parentElement.previousElementSibling;
    const pill = el => { if (!el) return false; const cs = getComputedStyle(el); const r = el.getBoundingClientRect(); return r.height > 0 && r.height < 48 && parseFloat(cs.borderRadius) >= r.height / 2 - 1 && (el.innerText || '').trim().length > 0 && (el.innerText || '').length < 60; };
    if (prev && !pill(prev)) prev = [prev.firstElementChild, prev.lastElementChild].find(pill) || prev;
    if (prev && pill(prev)) { add('badge-above-h1', '見出しの上のカプセル型バッジ（「✨ New」など）', '本当に告知が必要なときだけ。必要なら見出しの文中や別の場所で伝える', [desc(prev)]); }
  }
  const cardish = e => { const cs = getComputedStyle(e); return parseFloat(cs.paddingTop) >= 12 && (cs.borderStyle !== 'none' || parseRGB(cs.backgroundColor)?.a > 0 || cs.boxShadow !== 'none'); };
  add('accent-border-card', 'カードの上か左だけに色つきの線', '強調は余白・大きさ・位置で。どうしても線を使うなら意味（状態）と結びつける', els.filter(e => { const cs = getComputedStyle(e); const side = ['Left', 'Top'].find(sd => parseFloat(cs['border' + sd + 'Width']) >= 2 && hsl(parseRGB(cs['border' + sd + 'Color']) || { r: 0, g: 0, b: 0 }).s > .3); if (!side) return false; const others = ['Right', 'Bottom', side === 'Left' ? 'Top' : 'Left'].map(sd => parseFloat(cs['border' + sd + 'Width'])); return others.every(w => w <= 1) && cardish(e); }).map(desc));
  const groups = [];
  els.forEach(p => { const kids = [...p.children].filter(k => k.getBoundingClientRect().width > 120); if (kids.length === 3 || kids.length === 4 || kids.length === 6) { const sig = k => k.tagName + '|' + [...k.children].map(c => c.tagName).join(','); const same = kids.every(k => sig(k) === sig(kids[0])); const iconTop = kids.every(k => { const f = k.firstElementChild; return f && (f.tagName === 'svg' || f.tagName === 'IMG' || f.querySelector?.('svg') || /^\p{Extended_Pictographic}/u.test((f.innerText || '').trim())) && f.getBoundingClientRect().height < 80; }); if (same && iconTop) groups.push(p); } });
  add('icon-card-grid', 'アイコン付きの同じ形のカードが3枚/6枚並ぶ特徴グリッド', '一番大事な1つを大きく扱い、残りは控えめにする。カード以外（文章・図・実例）で見せることも検討', groups.map(desc));
  add('numbered-steps', 'LPに「1・2・3」の手順セクション', '使い始めの手順は、使うと決めた人の画面（オンボーディング）に置く', els.filter(e => { const kids = [...e.children]; if (kids.length < 3 || kids.length > 5) return false; return kids.every((k, i) => new RegExp('^(0?' + (i + 1) + '|step\\s*' + (i + 1) + ')\\b', 'i').test((k.innerText || '').trim())); }).map(desc));
  add('stat-banner', '「10,000+ ユーザー · 99.9% · 4.9★」型の数字バナー', '実際の数字と出典がある時だけ。あるなら文脈（誰の何の数字か）と一緒に出す', els.filter(e => { const kids = [...e.children]; if (kids.length < 3 || kids.length > 5) return false; return kids.filter(k => /^[\d.,]+\s*[%+kKMx★]|^[\d.,]+[%+kKM★]/.test((k.innerText || '').trim())).length >= 3; }).map(desc));
  add('emoji-nav', 'ナビ・サイドバーに絵文字アイコン', 'アイコンは1つのセット（線の太さが揃ったもの）で統一するか、文字だけにする', [...document.querySelectorAll('nav, aside, header, [role=navigation]')].flatMap(n => [...n.querySelectorAll('a, li, button')]).filter(e => /\p{Extended_Pictographic}/u.test(e.innerText || '')).map(desc));
  const upperLabels = els.filter(e => getComputedStyle(e).textTransform === 'uppercase' && ownText(e) && (e.innerText || '').length < 40);
  if (upperLabels.length >= 4) add('all-caps-labels', '見出し・ラベル・ナビの全部大文字', '大文字は1種類の役割（例: ごく小さい区分ラベル）だけに使う', upperLabels.map(desc));

  // 4. CSS
  add('glassmorphism', 'すりガラス風パネル（backdrop-filter: blur）', '重なりの表現が本当に必要な所（固定ヘッダーなど）に限る', els.filter(e => /blur/.test(getComputedStyle(e).backdropFilter || getComputedStyle(e).webkitBackdropFilter || '')).map(desc));
  const shadcnVars = ['--background', '--foreground', '--primary', '--muted-foreground', '--ring', '--radius'];
  const rootCS = getComputedStyle(document.documentElement);
  if (shadcnVars.every(v => rootCS.getPropertyValue(v).trim())) add('stock-shadcn', 'shadcn/ui の初期テーマがそのまま', '色・角丸・フォントのトークンを自分のブランドの値に書き換える', ['ルートに shadcn の CSS 変数一式']);

  // 5. 均一さ（Kosta Canatselis の指摘）
  const radii = {};
  els.filter(cardish).forEach(e => { const r = getComputedStyle(e).borderRadius; if (r !== '0px') radii[r] = (radii[r] || 0) + 1; });
  const rv = Object.entries(radii).sort((a, b) => b[1] - a[1]);
  const rTotal = rv.reduce((a, [, n]) => a + n, 0);
  if (rTotal >= 8 && rv[0][1] / rTotal > .85) add('uniform-everything', '角丸・余白がすべて同じで強弱がない', '主役は大きく近く重く、脇役は引かせる。均一さを意図的に崩す', [`border-radius ${rv[0][0]} が ${rv[0][1]}/${rTotal} 要素`]);
  return out;
});
await browser.close();

const TIER = n => n >= 4 ? '高（4パターン以上: 典型的なAI生成の見た目）' : n >= 2 ? '中（2〜3パターン）' : '低（0〜1パターン）';
if (asJson) {
  console.log(JSON.stringify({ target, patterns: findings.length, tier: TIER(findings.length), findings }, null, 2));
} else {
  console.log(`slop-check: ${target}`);
  console.log(`検出パターン数: ${findings.length} → ${TIER(findings.length)}\n`);
  for (const f of findings) {
    console.log(`■ ${f.label}  (${f.count}件)`);
    f.examples.forEach(x => console.log(`   - ${x}`));
    console.log(`   → 直し方: ${f.fix}\n`);
  }
  if (!findings.length) console.log('目立つパターンは検出されませんでした（機械で見られるのは型だけ。体験・文言・空の状態は目で確かめる）。');
}
process.exit(0);
})().catch(e => { console.error(e.message); process.exit(1); });

// usage: node snap.js <site_dir> <out.jpg>
// 比較用の4画面を撮る。スクロールするページは 0/1/2/3 画面分下へ、しないページはメニューを順に押す
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const [dir, out] = process.argv.slice(2);
  const b = await chromium.launch({ args: ['--allow-file-access-from-files'] });
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  await p.goto('file://' + path.resolve(dir, 'index.html'), { waitUntil: 'networkidle' });
  await p.waitForTimeout(1500);
  await p.locator('[role=dialog] button').first().click({ timeout: 2000 }).catch(() => {});
  await p.waitForTimeout(2500);
  const H = await p.evaluate(() => document.documentElement.scrollHeight);
  const shots = [];
  if (H > 900 * 1.5) {
    for (let i = 0; i < 4; i++) {
      await p.evaluate(y => window.scrollTo(0, y), Math.min(i * 900, H - 900));
      await p.waitForTimeout(1200);
      shots.push(await p.screenshot());
    }
  } else {
    shots.push(await p.screenshot());
    const items = p.locator('nav button, nav a'); const n = await items.count();
    for (let i = 0; i < n && shots.length < 4; i++) {
      await items.nth(i).click({ timeout: 2000 }).catch(() => {}); await p.waitForTimeout(2000);
      shots.push(await p.screenshot());
    }
  }
  // 4枚を 2x2 に並べる（ブラウザの canvas で合成）
  const tile = await b.newPage({ viewport: { width: 1000, height: 625 } });
  const urls = shots.map(s => 'data:image/png;base64,' + s.toString('base64'));
  await tile.setContent(`<body style="margin:0;display:grid;grid-template-columns:1fr 1fr;width:1000px">${urls.map(u => `<img src="${u}" style="width:500px;height:312.5px;display:block">`).join('')}</body>`);
  await tile.waitForTimeout(500);
  await tile.screenshot({ path: out, type: 'jpeg', quality: 72, clip: { x: 0, y: 0, width: 1000, height: 625 } });
  await b.close();
  console.log(out, H > 1350 ? 'scroll' : 'nav');
})();

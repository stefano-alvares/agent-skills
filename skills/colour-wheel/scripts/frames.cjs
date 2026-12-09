// Viewport frames for colour measuring: 1440x900 and 390x844, light and/or dark scheme, scrolled one viewport at a time.
// Usage: node frames.cjs <baseUrl> <outDir> [--scheme=light|dark|both] [--max=6] [--wait=4200] <route> [route ...]
// Writes <outDir>/<scheme>/<slug>-<width>-NN.png. A site with a saved theme choice in localStorage follows that instead
// of the emulated scheme: clear it or set it in the page first. Playwright comes from the studio's shots tool.
// Ours.
const path = require('path');
const fs = require('fs');

const { chromium } = require(path.join(process.env.HOME, '.agents/tools/shots/node_modules/playwright'));

const args = process.argv.slice(2);
const flag = (k, d) => { const f = args.find((a) => a.startsWith(`--${k}=`)); return f ? f.split('=')[1] : d; };
const [base, out, ...rest] = args.filter((a) => !a.startsWith('--'));
const routes = rest.length ? rest : ['/'];
const scheme = flag('scheme', 'both');
const max = Number(flag('max', 6));
const settle = Number(flag('wait', 4200));
const schemes = scheme === 'both' ? ['light', 'dark'] : [scheme];
if (!base || !out) { console.error('usage: node frames.cjs <baseUrl> <outDir> [--scheme=both] [--max=6] [--wait=4200] <route>...'); process.exit(2); }

(async () => {
  const browser = await chromium.launch();
  for (const s of schemes) {
    const dir = path.join(out, s);
    fs.mkdirSync(dir, { recursive: true });
    for (const [w, h] of [[1440, 900], [390, 844]]) {
      const ctx = await browser.newContext({ viewport: { width: w, height: h }, colorScheme: s, deviceScaleFactor: 1 });
      const page = await ctx.newPage();
      for (const route of routes) {
        const slug = route === '/' ? 'home' : route.replace(/^\//, '').replace(/[/?#=&]+/g, '-');
        await page.goto(new URL(route, base).href, { waitUntil: 'networkidle', timeout: 45000 }).catch(() => {});
        await page.waitForTimeout(settle);
        const total = await page.evaluate(() => document.documentElement.scrollHeight);
        const n = Math.max(1, Math.min(max, Math.ceil(total / h)));
        for (let i = 0; i < n; i++) {
          await page.evaluate((y) => window.scrollTo(0, y), i * h);
          await page.waitForTimeout(1200);
          await page.screenshot({ path: path.join(dir, `${slug}-${w}-${String(i + 1).padStart(2, '0')}.png`) });
        }
      }
      await ctx.close();
    }
  }
  await browser.close();
  console.log(`frames: ${out}`);
})().catch((e) => { console.error(e); process.exit(1); });

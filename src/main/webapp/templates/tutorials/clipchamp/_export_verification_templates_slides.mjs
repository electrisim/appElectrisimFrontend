import path from 'path';
import { pathToFileURL } from 'url';
import { fileURLToPath } from 'url';

// Renders each <section class="slide"> of verification_templates_intro.html to a 1920x1080 PNG.
// Needs puppeteer-core in %TEMP%\slide-export, or PUPPETEER_CORE set to its puppeteer-core.js entry.
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const htmlPath = path.join(__dirname, 'verification_templates_intro.html');
const names = [
  'verification_templates_01_title.png',
  'verification_templates_02_agenda.png',
  'verification_templates_03_wscc.png',
  'verification_templates_04_ieee14_39.png',
  'verification_templates_05_ieee118.png',
  'verification_templates_06_cigre_mv.png',
  'verification_templates_07_cigre_hv_lv.png',
  'verification_templates_08_cigre_na_mv.png',
  'verification_templates_09_iec60909.png',
  'verification_templates_10_harmonics.png',
  'verification_templates_11_protection.png',
  'verification_templates_12_weak_grid.png',
  'verification_templates_13_caught.png',
  'verification_templates_14_outro.png'
];

const puppeteerPath = process.env.PUPPETEER_CORE
  || path.join(process.env.TEMP, 'slide-export', 'node_modules', 'puppeteer-core', 'lib', 'puppeteer', 'puppeteer-core.js');
const puppeteerMod = await import(pathToFileURL(puppeteerPath).href);
const puppeteer = puppeteerMod.default ?? puppeteerMod;

const browser = await puppeteer.launch({
  executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  headless: true,
  args: ['--hide-scrollbars', '--disable-gpu']
});
const page = await browser.newPage();
await page.setViewport({ width: 1920, height: 1080, deviceScaleFactor: 1 });
await page.goto(pathToFileURL(htmlPath).href, { waitUntil: 'load', timeout: 60000 });
await page.evaluate(() => document.fonts.ready);
await new Promise((r) => setTimeout(r, 1200));

const slides = await page.$$('.slide');
if (slides.length !== names.length) {
  throw new Error(`Expected ${names.length} slides, found ${slides.length}`);
}
for (let i = 0; i < slides.length; i++) {
  const out = path.join(__dirname, names[i]);
  await slides[i].screenshot({ path: out, type: 'png' });
  console.log('wrote', out);
}
await browser.close();

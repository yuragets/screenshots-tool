const { chromium } = require('playwright');
const sharp = require('sharp');
const fs = require('fs');
const path = require('path');

// ── НАСТРОЙКИ ──────────────────────────────────────────────
const BASE = 'https://wgl-dsites.net';

const SLUGS = [
  'tubix','poity','genesisauto','odefy','motto','brilix','nexis','quere','itconf','ureg',
  'bladehub','estiene','yourtouch','qiolo','nibula','emdene','canabik','lantan','ridius','nico',
  'bili','lunfest','pembe','zium','lemani','zeptech','doorwin','grido','yourprotect','nuage',
  'transmax','sifara','pawscare','workalley','thepascal','starlitte','benoit','cleenday','nativefarm','atlets',
  'unicoach','ketofitt','bighearts','ozix','reuss','zircona','carbonick','nimbus','zikzag','garderia',
  'virtus','irecco','thegov','iguru','inpulse','foodmood','littledino','medify','stoni','integrio',
  'zefirr','seofy','genesisexpo',
];

const PREFIXES = ['homepage', 'home'];
const MAX_HOMEPAGES = 20;
const TARGET_W = 1170;
const TARGET_H = 780;
const VIEWPORT_W = 1920;
const WAIT_AFTER_LOAD = 3000;
const WAIT_AFTER_SCROLL = 1500;
const HEADLESS = true;
const OUTPUT_DIR = path.join(__dirname, 'output');
const OVERWRITE = false;
// ───────────────────────────────────────────────────────────

async function pageExists(page, url) {
  try {
    const resp = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
    return resp && resp.status() >= 200 && resp.status() < 400;
  } catch {
    return false;
  }
}

async function shoot(page, slug, siteDir, index) {
  await page.waitForTimeout(WAIT_AFTER_LOAD);
  await autoScroll(page);
  await page.waitForTimeout(WAIT_AFTER_SCROLL);

  fs.mkdirSync(siteDir, { recursive: true });

  const fullBuf = await page.screenshot({ fullPage: true });
  const meta = await sharp(fullBuf).metadata();
  const cropH = Math.round((meta.width * TARGET_H) / TARGET_W);
  const out = path.join(siteDir, `${slug}-${index}.webp`);

  await sharp(fullBuf)
    .extract({ left: 0, top: 0, width: meta.width, height: Math.min(cropH, meta.height) })
    .resize(TARGET_W, TARGET_H, { fit: 'cover', position: 'top' })
    .webp({ quality: 85 })
    .toFile(out);
}

(async () => {
  const browser = await chromium.launch({ headless: HEADLESS });
  const ctx = await browser.newContext({
    viewport: { width: VIEWPORT_W, height: 1080 },
    deviceScaleFactor: 1,
  });
  const page = await ctx.newPage();

  fs.mkdirSync(OUTPUT_DIR, { recursive: true });

  const notFound = [];
  let totalShots = 0;
  let skipped = 0;

  for (const slug of SLUGS) {
    const base = `${BASE}/${slug}`;
    const siteDir = path.join(OUTPUT_DIR, slug);
    let foundAny = false;

    for (const prefix of PREFIXES) {
      let bareUsed = false;

      // ── голый префикс без цифры: homepage / home → сохраняем как -1 ──
      const bareUrl = `${base}/${prefix}`;
      const bareOut = path.join(siteDir, `${slug}-1.webp`);
      if (!OVERWRITE && fs.existsSync(bareOut)) {
        skipped++;
        foundAny = true;
        bareUsed = true;
      } else {
        process.stdout.write(`→ ${bareUrl} ... `);
        if (await pageExists(page, bareUrl)) {
          console.log('✓ (без цифры)');
          await shoot(page, slug, siteDir, 1);
          totalShots++;
          foundAny = true;
          bareUsed = true;
        } else {
          console.log('нет');
        }
      }

      // ── нумерованные: homepage-1 ... homepage-10 ──
      for (let i = 1; i <= MAX_HOMEPAGES; i++) {
        if (i === 1 && bareUsed) continue;   // -1 уже занят голым вариантом

        const url = `${base}/${prefix}-${i}`;
        const out = path.join(siteDir, `${slug}-${i}.webp`);

        if (!OVERWRITE && fs.existsSync(out)) {
          skipped++;
          foundAny = true;
          continue;
        }

        process.stdout.write(`→ ${url} ... `);
        if (!(await pageExists(page, url))) {
          console.log('нет');
          continue;
        }
        console.log('✓');

        await shoot(page, slug, siteDir, i);
        totalShots++;
        foundAny = true;
      }

      if (foundAny && prefix === 'homepage') break;
    }

    if (!foundAny) notFound.push(base);
  }

  await browser.close();

  console.log('\n──────── ГОТОВО ────────');
  console.log(`Скриншотов сделано: ${totalShots}`);
  console.log(`Пропущено (уже было): ${skipped}`);
  console.log(`Папка результата: ${OUTPUT_DIR}`);
  if (notFound.length) {
    console.log('\nСайты БЕЗ страниц homepage / home:');
    notFound.forEach(s => console.log('  ✗ ' + s));
    fs.writeFileSync(path.join(OUTPUT_DIR, '_not_found.txt'), notFound.join('\n'));
    console.log('\n(также сохранено в output/_not_found.txt)');
  }
})();

async function autoScroll(page) {
  await page.evaluate(async () => {
    await new Promise((resolve) => {
      let total = 0;
      const step = 400;
      const timer = setInterval(() => {
        window.scrollBy(0, step);
        total += step;
        if (total >= document.body.scrollHeight) {
          clearInterval(timer);
          window.scrollTo(0, 0);
          resolve();
        }
      }, 100);
    });
  });
}
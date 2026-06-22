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

const PREFIXES = ['homepage', 'home'];   // порядок проверки: сначала homepage-N, потом home-N
const MAX_HOMEPAGES = 20;
const TARGET_W = 1170;
const TARGET_H = 780;
const VIEWPORT_W = 1920;
const WAIT_AFTER_LOAD = 3000;    // задержка после загрузки страницы (мс)
const WAIT_AFTER_SCROLL = 1500;  // задержка после прокрутки (мс)
const HEADLESS = true;          // false = видно браузер; true = без окна (быстрее)
const OUTPUT_DIR = path.join(__dirname, 'output');
// ───────────────────────────────────────────────────────────

async function pageExists(page, url) {
  try {
    const resp = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
    return resp && resp.status() >= 200 && resp.status() < 400;
  } catch {
    return false;
  }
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
  const skipped = [];
  let totalShots = 0;

  for (const slug of SLUGS) {
    const base = `${BASE}/${slug}`;
    const siteDir = path.join(OUTPUT_DIR, slug);

    // ── правило 3: папка уже есть — пропускаем сайт целиком ──
    if (fs.existsSync(siteDir)) {
      console.log(`⤼ ${slug} — папка уже есть, пропускаю`);
      skipped.push(slug);
      continue;
    }

    // ── правило 1: определяем рабочий префикс (homepage / home) ──
    let prefix = null;
    for (const p of PREFIXES) {
      const testUrl = `${base}/${p}-1`;
      process.stdout.write(`→ проверяю ${testUrl} ... `);
      if (await pageExists(page, testUrl)) {
        console.log(`✓ (${p})`);
        prefix = p;
        break;
      }
      console.log('нет');
    }

    if (!prefix) {
      notFound.push(base);
      continue;
    }

    let foundAny = false;

    for (let i = 1; i <= MAX_HOMEPAGES; i++) {
      const url = `${base}/${prefix}-${i}`;

      // первую страницу уже открыли при определении префикса — не переоткрываем
      if (i > 1) {
        process.stdout.write(`→ ${url} ... `);
        if (!(await pageExists(page, url))) {
          console.log('нет');
          break;
        }
        console.log('✓');
      }

      await page.waitForTimeout(WAIT_AFTER_LOAD);
      await autoScroll(page);
      await page.waitForTimeout(WAIT_AFTER_SCROLL);

      fs.mkdirSync(siteDir, { recursive: true });

      const fullBuf = await page.screenshot({ fullPage: true });

      const meta = await sharp(fullBuf).metadata();
      const cropH = Math.round((meta.width * TARGET_H) / TARGET_W);
      const out = path.join(siteDir, `${slug}-${i}.webp`);

      await sharp(fullBuf)
        .extract({ left: 0, top: 0, width: meta.width, height: Math.min(cropH, meta.height) })
        .resize(TARGET_W, TARGET_H, { fit: 'cover', position: 'top' })
        .webp({ quality: 85 })
        .toFile(out);

      totalShots++;
      foundAny = true;
    }

    if (!foundAny) notFound.push(base);
  }

  await browser.close();

  console.log('\n──────── ГОТОВО ────────');
  console.log(`Скриншотов сделано: ${totalShots}`);
  console.log(`Пропущено (папка уже была): ${skipped.length}`);
  console.log(`Папка результата: ${OUTPUT_DIR}`);
  if (notFound.length) {
    console.log('\nСайты БЕЗ страниц homepage-N / home-N:');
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
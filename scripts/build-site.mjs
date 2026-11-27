// Сборка папки site/ для публикации (Netlify): копирует сайт и картинки, считает sha256 встроенных скриптов
// для Content-Security-Policy и пишет site/_headers. Только встроенные модули Node.
// Запуск: node scripts/build-site.mjs [--url https://адрес-сайта]
//   --url — адрес сайта после публикации: тогда og:image станет полным адресом, добавятся og:url и canonical.
// Правьте index.html в корне проекта, а не site/index.html — сборка его перезапишет.
import { readFileSync, writeFileSync, mkdirSync, copyFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'site');
const args = process.argv.slice(2);
const urlIndex = args.indexOf('--url');
const siteUrl = urlIndex > -1 ? String(args[urlIndex + 1] || '').replace(/\/+$/, '') : '';
if (siteUrl && !/^https:\/\/[a-z0-9.-]+$/i.test(siteUrl)) {
  console.error('Адрес должен быть вида https://имя.netlify.app');
  process.exit(2);
}

let html = readFileSync(join(root, 'index.html'), 'utf8');

if (siteUrl) {
  html = html.replace('<meta property="og:image" content="og.jpg">', `<meta property="og:image" content="${siteUrl}/og.jpg">`);
  if (!html.includes('property="og:url"')) {
    html = html.replace('<meta property="og:type" content="website">',
      `<meta property="og:type" content="website">\n<meta property="og:url" content="${siteUrl}/">\n<link rel="canonical" href="${siteUrl}/">`);
  }
}

// sha256 каждого встроенного <script> — ровно текст между тегами, как его хеширует браузер
const hashes = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)]
  .map((match) => `'sha256-${createHash('sha256').update(match[1], 'utf8').digest('base64')}'`);

const csp = [
  "default-src 'self'",
  `script-src 'self' ${hashes.join(' ')}`,
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src https://fonts.gstatic.com",
  "img-src 'self' data:",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'none'",
  "frame-ancestors 'none'",
  'upgrade-insecure-requests'
].join('; ');

const headers = `# Заголовки Netlify. Файл пишет scripts/build-site.mjs — правьте там, а не здесь.
/*
  Content-Security-Policy: ${csp}
  Strict-Transport-Security: max-age=31536000
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=(), browsing-topics=()
  Cross-Origin-Opener-Policy: same-origin
  X-Frame-Options: DENY

/*.jpg
  Cache-Control: public, max-age=86400

/*.png
  Cache-Control: public, max-age=86400
`;

mkdirSync(out, { recursive: true });
writeFileSync(join(out, 'index.html'), html);
writeFileSync(join(out, '_headers'), headers);
writeFileSync(join(out, 'robots.txt'), `User-agent: *\nAllow: /\n`);
for (const file of ['og.jpg', 'favicon-32.png', 'apple-touch-icon.png']) copyFileSync(join(root, file), join(out, file));

console.log(`site/ собран: встроенных скриптов ${hashes.length}${siteUrl ? `, адрес ${siteUrl}` : ', адрес не задан (og:image относительный)'}`);

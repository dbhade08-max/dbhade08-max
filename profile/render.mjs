import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import subsetFont from 'subset-font';
import * as simpleIcons from 'simple-icons';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const profileDir = resolve(root, 'profile');
const cardsDir = resolve(profileDir, 'cards');
const config = JSON.parse(await readFile(resolve(profileDir, 'config.json'), 'utf8'));
const fontPath = resolve(root, 'node_modules/@fontsource/jetbrains-mono/files/jetbrains-mono-latin-400-normal.woff2');
const avatarPath = resolve(profileDir, 'avatar.jpg');
const dataPath = resolve(profileDir, 'data/github.json');
const light = {
  background: '#FBF3EC',
  border: '#EAD3CC',
  text: '#1E0B0C',
  secondary: '#7A5E5A',
  squares: ['#F1E2DD', '#F7C6BF', '#F08A80', '#E1141A', '#9A0B10'],
  empty: '#FBF3EC',
  accent: '#E1141A',
  bright: '#9A0B10'
};
const dark = {
  background: '#140A0B',
  border: '#2E1A1C',
  text: '#FBF3EC',
  secondary: '#A98F8B',
  squares: ['#24100F', '#5A0D12', '#9A1218', '#E1141A', '#FF5A5E'],
  empty: '#140A0B',
  accent: '#FF5A5E',
  bright: '#E1141A'
};
const pixelFont = {
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  B: ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
  C: ['01111', '10000', '10000', '10000', '10000', '10000', '01111'],
  D: ['11110', '10001', '10001', '10001', '10001', '10001', '11110'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  F: ['11111', '10000', '10000', '11110', '10000', '10000', '10000'],
  G: ['01111', '10000', '10000', '10111', '10001', '10001', '01111'],
  H: ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  I: ['11111', '00100', '00100', '00100', '00100', '00100', '11111'],
  J: ['00111', '00010', '00010', '00010', '10010', '10010', '01100'],
  K: ['10001', '10010', '10100', '11000', '10100', '10010', '10001'],
  L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  M: ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
  N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  Q: ['01110', '10001', '10001', '10001', '10101', '10010', '01101'],
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
  V: ['10001', '10001', '10001', '10001', '10001', '01010', '00100'],
  W: ['10001', '10001', '10001', '10101', '10101', '10101', '01010'],
  X: ['10001', '10001', '01010', '00100', '01010', '10001', '10001'],
  Y: ['10001', '10001', '01010', '00100', '00100', '00100', '00100'],
  Z: ['11111', '00001', '00010', '00100', '01000', '10000', '11111']
};
const icons = {
  Bash: ['siGnubash', 'siBash'],
  Python: ['siPython'],
  Linux: ['siLinux'],
  Ubuntu: ['siUbuntu'],
  AWS: ['siAmazonaws'],
  Docker: ['siDocker'],
  Kubernetes: ['siKubernetes'],
  Jenkins: ['siJenkins'],
  Terraform: ['siTerraform'],
  Ansible: ['siAnsible'],
  Git: ['siGit'],
  GitHub: ['siGithub'],
  Networking: []
};

const data = await loadData();
const fontBuffer = await readFile(fontPath);
await mkdir(cardsDir, { recursive: true });

if (!(await exists(resolve(profileDir, 'README.original.md')))) {
  const originalReadme = await readFile(resolve(root, 'README.md'), 'utf8');
  await writeFile(resolve(profileDir, 'README.original.md'), originalReadme);
}

for (const theme of [light, dark]) {
  const suffix = theme === light ? 'light' : 'dark';
  const font = await makeFontCss(fontBuffer, textForFont());
  const cards = [
    ['header', await renderHeader(theme)],
    ['about', renderAbout(theme)],
    ['stack', renderStack(theme)],
    ['stats', renderStats(theme)],
    ['languages', renderLanguages(theme)],
    ['streak', renderStreak(theme)],
    ['projects-heading', renderProjectsHeading(theme)],
    ...config.projects.map((project, index) => [`project-${index + 1}`, renderProject(theme, project)]),
    ...config.links.map((link, index) => [`link-${index + 1}`, renderLink(theme, link)]),
    ['footer', renderFooter(theme)]
  ];

  for (const [name, card] of cards) {
    const svg = svgDocument(name, card.width, card.height, card, theme, font);
    await writeFile(resolve(cardsDir, `${name}-${suffix}.svg`), svg);
  }
}

await writeFile(resolve(root, 'README.md'), renderReadme());
await writeFile(resolve(profileDir, 'preview.html'), renderPreview());
console.log(`Rendered ${await countSvgFiles()} standalone SVG cards in ${cardsDir}`);

async function exists(path) {
  try {
    await readFile(path);
    return true;
  } catch (error) {
    if (error.code === 'ENOENT') return false;
    throw error;
  }
}

async function countSvgFiles() {
  const { readdir } = await import('node:fs/promises');
  return (await readdir(cardsDir)).filter((name) => name.endsWith('.svg')).length;
}

async function loadData() {
  try {
    return JSON.parse(await readFile(dataPath, 'utf8'));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    return makeSampleData();
  }
}

function makeSampleData() {
  const year = new Date().getUTCFullYear();
  const days = [];
  const start = new Date(Date.UTC(year, 0, 1));
  const end = new Date(Date.UTC(year, 11, 31));
  for (let date = new Date(start); date <= end; date.setUTCDate(date.getUTCDate() + 1)) {
    const day = new Date(date);
    const week = Math.floor((day - start) / (7 * 86400000));
    const count = (week % 7 === 0 || day.getUTCDay() === 0) ? 0 : (day.getUTCDate() + day.getUTCMonth()) % 4;
    days.push({ date: day.toISOString().slice(0, 10), contributionCount: count });
  }
  const todayIndex = days.findIndex(({ date }) => date === new Date().toISOString().slice(0, 10));
  if (todayIndex >= 0) {
    for (let offset = 0; offset < 6 && todayIndex - offset >= 0; offset++) {
      days[todayIndex - offset].contributionCount = 2;
    }
    for (let offset = 0; offset < 18 && todayIndex - 35 - offset >= 0; offset++) {
      days[todayIndex - 35 - offset].contributionCount = 1;
    }
  }
  return {
    sample: true,
    year,
    followers: 18,
    stats: { commits: 84, pullRequests: 5, issues: 7, stars: 12, repositories: 7 },
    languageSizes: { Python: 42, JavaScript: 25, Shell: 18, HTML: 9, CSS: 6 },
    contributionDays: days
  };
}

function calendarDays(source) {
  if (source.contributionDays) return source.contributionDays;
  return (source.contributionWeeks ?? []).flat();
}

function getStreaks(days) {
  const byDate = new Map(days.map((day) => [day.date, day.contributionCount]));
  const today = new Date().toISOString().slice(0, 10);
  let currentEnd = today;
  if (!(byDate.get(today) > 0)) {
    const yesterday = new Date(`${today}T00:00:00Z`);
    yesterday.setUTCDate(yesterday.getUTCDate() - 1);
    currentEnd = yesterday.toISOString().slice(0, 10);
  }

  let current = 0;
  let cursor = new Date(`${currentEnd}T00:00:00Z`);
  while (byDate.get(cursor.toISOString().slice(0, 10)) > 0) {
    current++;
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  }

  let longest = 0;
  let run = 0;
  let longestEnd = null;
  let longestStart = null;
  for (const day of days) {
    if (day.contributionCount > 0) {
      run++;
      if (run > longest) {
        longest = run;
        longestEnd = day.date;
        const start = new Date(`${day.date}T00:00:00Z`);
        start.setUTCDate(start.getUTCDate() - longest + 1);
        longestStart = start.toISOString().slice(0, 10);
      }
    } else {
      run = 0;
    }
  }
  return { current, longest, longestStart, longestEnd };
}

function textForFont() {
  const values = [
    config.name,
    config.role,
    config.location,
    ...config.about.flatMap(({ message, date }) => [message, date]),
    ...config.stack,
    ...config.projects.flatMap(({ name, description, language, tags }) => [name, description, language, ...tags]),
    ...config.links.map(({ label }) => label),
    'git log --graph HEAD -> main today this week recently Sample data commits PRs issues stars repositories followers languages contributions current streak longest streak Everything up-to-date git push origin main'
  ];
  return [...new Set(values.join(' ').replace(/[^\x20-\x7E]/g, ' '))].join('');
}

async function makeFontCss(buffer, text) {
  const subset = await subsetFont(buffer, text, { targetFormat: 'woff2' });
  return `@font-face{font-family:JetBrainsMono;src:url(data:font/woff2;base64,${subset.toString('base64')}) format('woff2');font-weight:400;font-style:normal}`;
}

function escapeXml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

function text(x, y, value, size, fill, extra = '') {
  return `<text x="${x}" y="${y}" fill="${fill}" font-size="${size}" ${extra}>${escapeXml(value)}</text>`;
}

function rect(x, y, width, height, fill, radius = 4, extra = '') {
  return `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="${radius}" fill="${fill}" ${extra}/>`;
}

function cardBase(width, height, theme, title) {
  return [
    rect(1, 1, width - 2, height - 2, theme.background, 24, `stroke="${theme.border}" stroke-width="2"`),
    text(32, 46, title, 18, theme.secondary, 'letter-spacing="1.2"')
  ].join('');
}

function animationCss(count, kind = 'cell') {
  const groups = Math.min(128, Math.max(1, count));
  const isStreak = kind === 'streak';
  const buildStart = isStreak ? 83 : 74;
  const buildEnd = isStreak ? 90 : 82;
  const finishedAt = isStreak ? 91 : 84;
  let css = '';
  for (let group = 0; group < groups; group++) {
    const start = buildStart + (group / groups) * (buildEnd - buildStart);
    const end = start + 0.15;
    const effect = kind === 'drop'
      ? 'transform:translateY(-28px);'
      : kind === 'flip'
        ? 'transform:scaleX(.04);'
        : 'transform:scale(.28);';
    const finish = kind === 'drop' ? 'transform:translateY(0);' : 'transform:scale(1);';
    if (isStreak) {
      css += `@keyframes ${kind}${group}{0%,68%{opacity:0;${effect}}69%,73%,${start.toFixed(2)}%{opacity:0;${effect}}${end.toFixed(2)}%,${finishedAt}%,100%{opacity:1;${finish}}}`;
    } else {
      css += `@keyframes ${kind}${group}{0%,68%{opacity:1;${finish}}69%{opacity:0;${effect}}73%{opacity:0;${effect}}${start.toFixed(2)}%{opacity:0;${effect}}${end.toFixed(2)}%,${finishedAt}%,100%{opacity:1;${finish}}}`;
    }
    css += `.${kind}${group}{animation:${kind}${group} 12s linear infinite;transform-box:fill-box;transform-origin:center}`;
  }
  css += '@media(prefers-reduced-motion:reduce){.cell-motion,.drop-motion,.flip-motion,.streak-motion{animation:none!important;opacity:1!important;transform:none!important}}';
  return { css, groups };
}

function animatedSquareMarkup(items, kind = 'cell') {
  const { css, groups } = animationCss(items.length, kind);
  const shapes = items.map((item, index) => {
    const group = Math.min(groups - 1, Math.floor(index * groups / items.length));
    return rect(item.x, item.y, item.size, item.size, item.fill, item.radius ?? 2, `class="${kind}${group} ${kind}-motion"`);
  }).join('');
  return { css, shapes };
}

function svgDocument(id, width, height, body, theme, font) {
  const common = `
    ${font}
    text{font-family:JetBrainsMono,monospace}
    .card-bg{fill:${theme.background}}
    .card-border{stroke:${theme.border}}
    .secondary{fill:${theme.secondary}}
    .main-text{fill:${theme.text}}
    @media(prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}}
  `;
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" role="img" aria-labelledby="title description" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <title id="title">${escapeXml(id.replaceAll('-', ' '))} card</title>
  <desc id="description">Animated square-grid GitHub profile card for ${escapeXml(config.name)}.</desc>
  <style>${common}${body.css ?? ''}</style>
  ${body.markup}
</svg>
`;
}

async function makeAvatarGrid(theme) {
  const metadata = await sharp(avatarPath).metadata();
  if (!metadata.width || !metadata.height) throw new Error('Could not read the profile photo dimensions.');
  const cropSize = Math.round(Math.min(metadata.width * 0.72, metadata.height * 0.56));
  const left = Math.max(0, Math.round((metadata.width - cropSize) / 2));
  const top = Math.max(0, Math.round(metadata.height * 0.055));
  const { data: pixels, info } = await sharp(avatarPath)
    .extract({
      left,
      top: Math.min(top, metadata.height - cropSize),
      width: cropSize,
      height: cropSize
    })
    .resize(40, 40, { fit: 'fill' })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const shades = theme === light
    ? ['#F7C6BF', '#F08A80', '#E1141A', '#C30F16', '#9A0B10', '#65070B', '#3C0508']
    : ['#FFAAA7', '#FF5A5E', '#E1141A', '#B9161E', '#9A1218', '#5A0D12', '#321012'];
  const items = [];
  const step = 8;
  for (let y = 0; y < 40; y++) {
    for (let x = 0; x < 40; x++) {
      const offset = (y * info.width + x) * info.channels;
      const red = pixels[offset];
      const green = pixels[offset + 1];
      const blue = pixels[offset + 2];
      if (red > 246 && green > 246 && blue > 246) continue;
      const brightness = (red * 0.299 + green * 0.587 + blue * 0.114) / 255;
      const shade = Math.min(shades.length - 1, Math.floor((1 - brightness) * shades.length));
      items.push({
        x: 64 + x * step,
        y: 62 + y * step,
        size: 6,
        radius: 2,
        fill: shades[shade]
      });
    }
  }
  return items;
}

async function renderHeader(theme) {
  const width = 1280;
  const height = 420;
  const name = config.name.toUpperCase();
  if (name.length > 8) throw new Error('The header name must be 8 characters or fewer.');
  const cellSize = 12;
  const nameSquares = [];
  for (let charIndex = 0; charIndex < name.length; charIndex++) {
    const glyph = pixelFont[name[charIndex]];
    if (!glyph) throw new Error(`Unsupported pixel-font character: ${name[charIndex]}`);
    for (let row = 0; row < 7; row++) {
      for (let column = 0; column < 5; column++) {
        if (glyph[row][column] !== '1') continue;
        nameSquares.push({
          x: 558 + charIndex * (cellSize * 6) + column * cellSize,
          y: 148 + row * cellSize,
          size: 9,
          fill: theme.bright
        });
      }
    }
  }
  const { css, shapes } = animatedSquareMarkup(nameSquares);
  const avatar = await makeAvatarGrid(theme);
  const backgroundSquares = [];
  let seed = 41;
  for (let y = 0; y < 12; y++) {
    for (let x = 0; x < 53; x++) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const level = seed % 5;
      if (level < 2) continue;
      backgroundSquares.push(rect(548 + x * 13, 118 + y * 13, 8, 8, theme.squares[level - 1], 2, 'opacity=".32"'));
    }
  }
  const portrait = avatar.map((item) => rect(item.x, item.y, item.size, item.size, item.fill, item.radius)).join('');
  const content = [
    cardBase(width, height, theme, 'PROFILE / 01'),
    `<g aria-label="Contribution grid name">${backgroundSquares.join('')}${shapes}</g>`,
    `<defs><linearGradient id="header-sweep" x1="0" x2="1"><stop offset="0" stop-color="${theme.accent}" stop-opacity="0"/><stop offset=".5" stop-color="${theme.accent}" stop-opacity=".18"/><stop offset="1" stop-color="${theme.accent}" stop-opacity="0"/></linearGradient></defs>`,
    `<rect class="sweep" x="540" y="110" width="650" height="170" fill="url(#header-sweep)"/>`,
    portrait,
    ...wrapDescription(config.role, 52).map((line, index) => text(558, 286 + index * 24, line, 16, theme.text)),
    text(558, 343, `LOCATION / ${config.location.toUpperCase()}`, 14, theme.secondary),
    text(64, 395, '40 x 40 / FACE GRID', 12, theme.secondary)
  ].join('');
  return {
    width,
    height,
    markup: content,
    css: `${css}.sweep{animation:sweep 12s ease-in-out infinite;transform-box:fill-box}@keyframes sweep{0%,68%{transform:translateX(-710px);opacity:0}70%{opacity:.9}84%{transform:translateX(710px);opacity:0}100%{transform:translateX(710px);opacity:0}}`
  };
}

function hashMessage(message) {
  return createHash('sha1').update(message).digest('hex').slice(0, 7);
}

function renderAbout(theme) {
  const width = 1280;
  const height = 292;
  const branch = [];
  for (let index = 0; index < config.about.length; index++) {
    branch.push({ x: 72, y: 93 + index * 47, size: 9, fill: theme.accent });
  }
  const { css, shapes } = animatedSquareMarkup(branch);
  const rows = config.about.map(({ message, date }, index) => {
    const hash = hashMessage(`${message}:${date}`);
    const head = index === 0 ? ' (HEAD -> main)' : '';
    const y = 102 + index * 47;
    return [
      text(104, y, `${hash}${head}`, 15, theme.accent),
      text(365, y, message, 15, theme.text),
      text(1122, y, date, 12, theme.secondary, 'text-anchor="end"')
    ].join('');
  }).join('');
  const line = `<path d="M76 90 V 257" fill="none" stroke="${theme.border}" stroke-width="2" stroke-dasharray="4 5"/>`;
  return {
    width,
    height,
    css,
    markup: `${cardBase(width, height, theme, 'git log --graph --oneline')}<text x="66" y="76" fill="${theme.secondary}" font-size="12">* -- recent history --</text>${line}${shapes}${rows}`
  };
}

function iconPath(iconName) {
  const icon = simpleIcons[iconName];
  return icon?.path ?? '';
}

function drawIcon(name, x, y, size, color) {
  const direct = name === 'Email' ? '' : name === 'LinkedIn' ? iconPath('siLinkedin') : iconPath('siGithub');
  const path = direct || (name === 'Networking' ? '' : '');
  if (path) return `<svg x="${x}" y="${y}" width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true"><path fill="${color}" d="${path}"/></svg>`;
  if (name === 'LinkedIn') {
    return `<svg x="${x}" y="${y}" width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true"><g fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round"><path d="M6 10v8M6 7h.01M10 18v-8m0 4c0-2.2 1.4-4 3.8-4 2.2 0 3.2 1.5 3.2 4v4"/></g></svg>`;
  }
  if (name === 'Email') {
    return `<svg x="${x}" y="${y}" width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 5h18v14H3zM4 6l8 7 8-7" fill="none" stroke="${color}" stroke-width="1.8" stroke-linejoin="round"/></svg>`;
  }
  if (name === 'Networking') {
    return `<svg x="${x}" y="${y}" width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true"><g fill="none" stroke="${color}" stroke-width="1.8"><path d="M5 6l7 6 7-6M5 18l7-6 7 6"/><circle cx="5" cy="6" r="2"/><circle cx="19" cy="6" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="5" cy="18" r="2"/><circle cx="19" cy="18" r="2"/></g></svg>`;
  }
  return `<svg x="${x}" y="${y}" width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="4" fill="none" stroke="${color}" stroke-width="1.8"/><path d="M7 12h10M12 7v10" stroke="${color}" stroke-width="1.8"/></svg>`;
}

function getStackIconPath(name) {
  const candidates = icons[name] ?? [];
  for (const candidate of candidates) {
    const path = iconPath(candidate);
    if (path) return path;
  }
  return '';
}

function renderStackIcon(name, x, y, size, color) {
  const path = getStackIconPath(name);
  if (path) {
    return `<svg x="${x}" y="${y}" width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true"><path fill="${color}" d="${path}"/></svg>`;
  }
  if (name === 'AWS') {
    return `<svg x="${x}" y="${y}" width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true"><g fill="none" stroke="${color}" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M5 16h13a3 3 0 0 0 .4-6A6 6 0 0 0 7 9a3.5 3.5 0 0 0-2 7Z"/><path d="M12 14v8m-3-3 3 3 3-3"/></g></svg>`;
  }
  return drawIcon(name, x, y, size, color);
}

function renderStack(theme) {
  const width = 1280;
  const height = 390;
  const tileWidth = 140;
  const tileHeight = 140;
  const gap = 14;
  const startX = 31;
  const startY = 76;
  const tileGroups = Math.min(config.stack.length, 128);
  const content = config.stack.map((name, index) => {
    const column = index % 8;
    const row = Math.floor(index / 8);
    const x = startX + column * (tileWidth + gap);
    const y = startY + row * (tileHeight + 16);
    const group = Math.min(tileGroups - 1, Math.floor(index * tileGroups / config.stack.length));
    return `<g class="flip${group} flip-motion">${[
      rect(x, y, tileWidth, tileHeight, theme.background, 16, `stroke="${theme.border}" stroke-width="1.5"`),
      rect(x + 49, y + 24, 42, 42, theme.squares[0], 13),
      renderStackIcon(name, x + 56, y + 31, 28, theme.accent),
      text(x + tileWidth / 2, y + 104, name, 12, theme.text, 'text-anchor="middle"')
    ].join('')}</g>`;
  }).join('');
  const { css } = animationCss(config.stack.length, 'flip');
  return {
    width,
    height,
    css,
    markup: `${cardBase(width, height, theme, 'STACK / 8 PER ROW')}${content}`
  };
}

function sampleLabel(theme, x, y) {
  if (!data.sample) return '';
  return `<g>${rect(x, y - 15, 112, 23, theme.squares[0], 8)}${text(x + 9, y + 1, 'SAMPLE DATA', 10, theme.accent)}</g>`;
}

function renderStats(theme) {
  const width = 630;
  const height = 356;
  const labels = [
    ['COMMITS', data.stats?.commits ?? 0],
    ['PULL REQUESTS', data.stats?.pullRequests ?? 0],
    ['ISSUES', data.stats?.issues ?? 0],
    ['STARS', data.stats?.stars ?? 0],
    ['REPOSITORIES', data.stats?.repositories ?? 0]
  ];
  const baseY = 312;
  const startX = 62;
  const colGap = 110;
  const blocks = [];
  const columns = labels.map(([label, value], column) => {
    const x = startX + column * colGap;
    const heightInBlocks = Math.max(1, Math.ceil(Math.log10(Math.max(0, value) + 1) * 4.5));
    const maxBlocks = Math.min(9, heightInBlocks);
    const colorIndex = Math.min(theme.squares.length - 1, Math.max(0, Math.ceil(Math.log10(Math.max(0, value) + 1))));
    for (let block = 0; block < maxBlocks; block++) {
      blocks.push({
        x: x + 6,
        y: baseY - (block + 1) * 25,
        size: 22,
        fill: theme.squares[colorIndex],
        radius: 4
      });
    }
    return [
      text(x + 17, baseY - maxBlocks * 25 - 22, String(value), 18, theme.text, 'text-anchor="middle"'),
      text(x + 17, 340, label, 9, theme.secondary, 'text-anchor="middle"')
    ].join('');
  }).join('');
  const { css, shapes } = animatedSquareMarkup(blocks, 'drop');
  const baseline = `<path d="M40 ${baseY + 1}H590" stroke="${theme.border}" stroke-width="2"/>`;
  return {
    width,
    height,
    css,
    markup: `${cardBase(width, height, theme, 'GITHUB / STATS')}${sampleLabel(theme, 478, 43)}${baseline}${shapes}${columns}`
  };
}

function getLanguagePercentages() {
  const sizes = data.languageSizes ?? {};
  const total = Object.values(sizes).reduce((sum, size) => sum + size, 0);
  if (!total) return [];
  const allEntries = Object.entries(sizes)
    .map(([name, size]) => ({ name, exact: size / total * 100 }))
    .sort((a, b) => b.exact - a.exact);
  const entries = allEntries.slice(0, 4)
    .map((entry) => ({ ...entry, percentage: Math.floor(entry.exact), remainder: entry.exact % 1 }));
  const otherExact = allEntries.slice(4).reduce((sum, entry) => sum + entry.exact, 0);
  if (otherExact > 0) {
    entries.push({ name: 'Other', exact: otherExact, percentage: Math.floor(otherExact), remainder: otherExact % 1 });
  }
  const assigned = entries.reduce((sum, entry) => sum + entry.percentage, 0);
  const byRemainder = [...entries].sort((a, b) => b.remainder - a.remainder);
  for (let index = 0; index < 100 - assigned; index++) {
    byRemainder[index % byRemainder.length].percentage++;
  }
  return entries.filter((entry) => entry.percentage > 0);
}

function renderLanguages(theme) {
  const width = 630;
  const height = 356;
  const languages = getLanguagePercentages();
  const items = [];
  const tileSize = 15;
  const gap = 4;
  const startX = 47;
  const startY = 83;
  let cursor = 0;
  for (const [index, language] of languages.entries()) {
    for (let cell = 0; cell < language.percentage; cell++) {
      const position = cursor++;
      items.push({
        x: startX + (position % 10) * (tileSize + gap),
        y: startY + Math.floor(position / 10) * (tileSize + gap),
        size: tileSize,
        fill: theme.squares[Math.min(theme.squares.length - 1, Math.max(0, 1 + index))],
        radius: 3
      });
    }
  }
  while (items.length < 100) {
    const position = items.length;
    items.push({
      x: startX + (position % 10) * (tileSize + gap),
      y: startY + Math.floor(position / 10) * (tileSize + gap),
      size: tileSize,
      fill: theme.border,
      radius: 3
    });
  }
  const { css, shapes } = animatedSquareMarkup(items);
  const legend = languages.map((language, index) => {
    const y = 110 + index * 36;
    return [
      rect(264, y - 12, 12, 12, theme.squares[Math.min(theme.squares.length - 1, Math.max(0, 1 + index))], 3),
      text(286, y - 1, language.name, 12, theme.text),
      text(578, y - 1, `${language.percentage}%`, 12, theme.secondary, 'text-anchor="end"')
    ].join('');
  }).join('');
  return {
    width,
    height,
    css,
    markup: `${cardBase(width, height, theme, 'LANGUAGES / 1% EACH')}${sampleLabel(theme, 478, 43)}${shapes}${legend}`
  };
}

function dateLabel(date) {
  if (!date) return 'n/a';
  return date.slice(5);
}

function renderStreak(theme) {
  const width = 1280;
  const height = 262;
  const days = calendarDays(data);
  const byDate = new Map(days.map((day) => [day.date, day.contributionCount]));
  const year = data.year ?? new Date().getUTCFullYear();
  const yearStart = new Date(Date.UTC(year, 0, 1));
  const yearEnd = new Date(Date.UTC(year, 11, 31));
  const firstSunday = new Date(yearStart);
  firstSunday.setUTCDate(firstSunday.getUTCDate() - firstSunday.getUTCDay());
  const cells = [];
  const highlight = [];
  const streaks = getStreaks(days);
  for (let date = new Date(firstSunday); date <= yearEnd; date.setUTCDate(date.getUTCDate() + 1)) {
    if (date.getUTCFullYear() !== year) continue;
    const key = date.toISOString().slice(0, 10);
    const count = byDate.get(key) ?? 0;
    const column = Math.floor((date - firstSunday) / (7 * 86400000));
    const row = date.getUTCDay();
    const intensity = count === 0 ? 0 : Math.min(4, 1 + Math.floor(Math.log2(count)));
    const fill = count === 0 ? theme.border : theme.squares[intensity - 1];
    cells.push({
      x: 38 + column * 17,
      y: 78 + row * 17,
      size: 12,
      fill,
      radius: 3
    });
    if (streaks.longestStart && key >= streaks.longestStart && key <= streaks.longestEnd) {
      highlight.push({
        x: 36 + column * 17,
        y: 76 + row * 17,
        size: 16,
        fill: theme.accent,
        radius: 4
      });
    }
  }
  const { css: baseCss, shapes: baseShapes } = animatedSquareMarkup(cells);
  const { css: streakCss, shapes: streakShapes } = animatedSquareMarkup(highlight, 'streak');
  const sideX = 1010;
  const totalContributions = data.totalContributions
    ?? days.reduce((sum, day) => sum + day.contributionCount, 0);
  const stats = [
    ['TOTAL CONTRIBUTIONS', totalContributions, 106],
    ['CURRENT STREAK', `${streaks.current} days`, 155],
    ['LONGEST STREAK', `${streaks.longest} days`, 204]
  ].map(([label, value, y]) => `${text(sideX, y - 17, label, 10, theme.secondary)}${text(sideX, y + 5, value, 20, theme.text)}`).join('');
  const dates = text(sideX, 235, `${dateLabel(streaks.longestStart)} -> ${dateLabel(streaks.longestEnd)}`, 11, theme.accent);
  const monthLabels = [
    ['JAN', 38], ['MAR', 168], ['MAY', 321], ['JUL', 474], ['SEP', 644], ['NOV', 814]
  ].map(([label, x]) => text(x, 68, label, 9, theme.secondary)).join('');
  return {
    width,
    height,
    css: `${baseCss}${streakCss}`,
    markup: `${cardBase(width, height, theme, 'CONTRIBUTION STREAK / FULL YEAR')}${sampleLabel(theme, 1128, 43)}${monthLabels}${baseShapes}${streakShapes}${stats}${dates}`
  };
}

function renderProjectsHeading(theme) {
  const width = 1280;
  const height = 112;
  return {
    width,
    height,
    markup: `${cardBase(width, height, theme, 'PROJECTS / SELECTED REPOSITORIES')}${text(32, 84, 'A few things I have built and explored.', 18, theme.text)}`
  };
}

function wrapDescription(description, maxChars = 70) {
  const words = description.split(/\s+/);
  const lines = [];
  let line = '';
  for (const word of words) {
    if (line && `${line} ${word}`.length > maxChars) {
      lines.push(line);
      line = word;
    } else {
      line = line ? `${line} ${word}` : word;
    }
  }
  if (line) lines.push(line);
  return lines.slice(0, 2);
}

function renderProject(theme, project) {
  const width = 630;
  const height = 226;
  const shortName = project.name.length > 43 ? `${project.name.slice(0, 40)}...` : project.name;
  const description = wrapDescription(project.description);
  const tags = project.tags.slice(0, 3);
  let x = 32;
  const tagMarkup = tags.map((tag) => {
    const tagWidth = Math.min(180, 22 + tag.length * 7.3);
    const result = `${rect(x, 178, tagWidth, 25, theme.squares[0], 8)}${text(x + 10, 195, tag, 10, theme.accent)}`;
    x += tagWidth + 9;
    return result;
  }).join('');
  return {
    width,
    height,
    markup: [
      cardBase(width, height, theme, 'REPOSITORY'),
      text(32, 88, shortName, 18, theme.text),
      ...description.map((line, index) => text(32, 121 + index * 19, line, 12, theme.secondary)),
      `<circle cx="38" cy="159" r="5" fill="${theme.accent}"/>`,
      text(52, 164, project.language, 11, theme.text),
      tagMarkup
    ].join('')
  };
}

function renderLink(theme, link) {
  const width = 292;
  const height = 94;
  const icon = link.icon === 'github' ? 'GitHub' : link.icon === 'linkedin' ? 'LinkedIn' : link.label;
  return {
    width,
    height,
    markup: [
      cardBase(width, height, theme, 'CONNECT'),
      rect(23, 42, 48, 38, theme.squares[0], 12),
      drawIcon(icon, 34, 48, 26, theme.accent),
      text(86, 67, link.label, 17, theme.text),
      text(86, 84, 'OPEN PROFILE', 8, theme.secondary)
    ].join('')
  };
}

function renderFooter(theme) {
  const width = 1280;
  const height = 144;
  const items = [];
  const count = 44;
  for (let index = 0; index < count; index++) {
    items.push({
      x: 64 + index * 18,
      y: 89,
      size: 10,
      fill: theme.squares[Math.min(theme.squares.length - 1, Math.floor(index / count * theme.squares.length))]
    });
  }
  const { css, shapes } = animatedSquareMarkup(items);
  return {
    width,
    height,
    css,
    markup: `${cardBase(width, height, theme, 'DEPLOY / DONE')}${text(64, 74, '$ git push origin main', 16, theme.text)}${shapes}${text(64, 126, 'Everything up-to-date', 14, theme.accent)}`
  };
}

function picture(name, alt, width = '100%') {
  return `<picture><source media="(prefers-color-scheme: dark)" srcset="profile/cards/${name}-dark.svg"><img src="profile/cards/${name}-light.svg" alt="${escapeXml(alt)}" width="${width}"></picture>`;
}

function renderReadme() {
  const lines = [
    picture('header', `${config.name}, ${config.role}, with a pixel-grid portrait.`, '100%'),
    '',
    picture('about', 'Commit-style about panel showing current work, learning, recent project, and start year.', '100%'),
    '',
    picture('stack', 'Technology stack shown as animated square tiles.', '100%'),
    '',
    '<table width="100%"><tr>',
    `<td width="49%" valign="top">${picture('stats', 'GitHub commits, pull requests, issues, stars, and repositories.', '100%')}</td>`,
    `<td width="49%" valign="top">${picture('languages', 'Programming language share represented by a 100-square grid.', '100%')}</td>`,
    '</tr></table>',
    '',
    picture('streak', 'Full-year contribution calendar with current and longest streak details.', '100%'),
    '',
    picture('projects-heading', 'Selected GitHub projects.', '100%'),
    '',
    '<table width="100%"><tr>',
    ...config.projects.slice(0, 2).map((project, index) => `<td width="49%" valign="top"><a href="${escapeXml(project.url)}">${picture(`project-${index + 1}`, `${project.name}: ${project.description}`, '100%')}</a></td>`),
    '</tr><tr>',
    ...config.projects.slice(2, 4).map((project, index) => `<td width="49%" valign="top"><a href="${escapeXml(project.url)}">${picture(`project-${index + 3}`, `${project.name}: ${project.description}`, '100%')}</a></td>`),
    '</tr></table>',
    '',
    '<table width="100%"><tr>',
    ...config.links.map((link, index) => `<td width="23%" align="center"><a href="${escapeXml(link.url)}">${picture(`link-${index + 1}`, `${link.label} link card`, '100%')}</a></td>`),
    '</tr></table>',
    '',
    picture('footer', 'Git push progress ending with Everything up-to-date.', '100%')
  ];
  return `${lines.join('\n')}\n`;
}

function renderPreview() {
  const names = [
    'header',
    'about',
    'stack',
    'stats',
    'languages',
    'streak',
    'projects-heading',
    ...config.projects.map((_, index) => `project-${index + 1}`),
    ...config.links.map((_, index) => `link-${index + 1}`),
    'footer'
  ];
  const columns = ['light', 'dark'].map((mode) => {
    const cards = names.map((name) => {
      const width = name === 'stats' || name === 'languages' ? '630' : name.startsWith('project-') ? '630' : name.startsWith('link-') ? '292' : '1280';
      return `<figure><figcaption>${escapeXml(name)}</figcaption><img src="cards/${name}-${mode}.svg" alt="${escapeXml(name)} card in ${mode} mode" width="${width}"></figure>`;
    }).join('');
    return `<section class="${mode}"><h1>${mode} mode</h1>${cards}</section>`;
  }).join('');
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>${escapeXml(config.name)} profile cards preview</title>
  <style>
    *{box-sizing:border-box}
    body{margin:0;background:#e9e2dd;color:#1e0b0c;font:14px system-ui,sans-serif}
    main{display:grid;grid-template-columns:minmax(0,1280px);justify-content:center;gap:24px;padding:24px;overflow:auto}
    section{width:min(1280px,calc(100vw - 48px));padding:20px;border-radius:20px;background:#fbf3ec}
    section.dark{background:#140a0b;color:#fbf3ec}
    h1{position:sticky;top:0;z-index:1;margin:0 0 20px;padding:10px;background:inherit}
    figure{margin:0 0 14px}
    figcaption{margin:0 0 6px;font-weight:700}
    img{display:block;max-width:100%;height:auto}
  </style>
</head>
<body><main>${columns}</main></body>
</html>
`;
}

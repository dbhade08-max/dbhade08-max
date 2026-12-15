import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const cardsDir = resolve(root, 'profile/cards');
const files = (await readdir(cardsDir)).filter((file) => file.endsWith('.svg')).sort();
const config = JSON.parse(await readFile(resolve(root, 'profile/config.json'), 'utf8'));
const expectedCards = 7 + config.projects.length + config.links.length;
assert.equal(files.length, expectedCards * 2, 'Every card should have light and dark variants.');
assert.equal(config.projects.length, 4, 'The README should render four project cards.');
let usesSampleData = true;
try {
  const data = JSON.parse(await readFile(resolve(root, 'profile/data/github.json'), 'utf8'));
  usesSampleData = Boolean(data.sample);
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
}

for (const file of files) {
  const source = await readFile(resolve(cardsDir, file), 'utf8');
  assert.match(source, /<svg\b[\s\S]*<\/svg>/, `${file} should be an SVG document.`);
  assert.match(source, /data:font\/woff2;base64,/, `${file} should embed a subset font.`);
  assert.doesNotMatch(source, /<script\b|\son[a-z]+\s*=|(?:xlink:)?href=["']https?:/i, `${file} must be self-contained.`);
  assert.match(source, /prefers-reduced-motion:reduce/, `${file} should honor reduced-motion preferences.`);
  const image = sharp(Buffer.from(source));
  const metadata = await image.metadata();
  assert.equal(metadata.format, 'svg', `${file} should parse as SVG.`);
  const png = await image.png().toBuffer();
  assert.ok(png.length > 100, `${file} should rasterize to visible output.`);
}

const readme = await readFile(resolve(root, 'README.md'), 'utf8');
const pictureCount = [...readme.matchAll(/<picture>/g)].length;
assert.equal(pictureCount, expectedCards, 'README should embed every generated card.');
assert.doesNotMatch(readme, /<img(?![^>]*\balt=)/i, 'Every README image should include alt text.');
assert.doesNotMatch(readme, /projects-heading/, 'README should not include a separate projects heading card.');
for (let index = 0; index < config.projects.length; index++) {
  assert.ok(readme.includes(`<a href="${config.projects[index].url}"><picture>`), 'Every project card should link to its repository.');
}
for (const link of config.links) {
  assert.ok(readme.includes(`<a href="${link.url}"><picture>`), `The ${link.label} card should link to its destination.`);
}

if (usesSampleData) {
  for (const card of ['stats', 'languages', 'streak']) {
    for (const theme of ['light', 'dark']) {
      const source = await readFile(resolve(cardsDir, `${card}-${theme}.svg`), 'utf8');
      assert.match(source, /SAMPLE DATA/, `${card}-${theme}.svg should mark fallback data as sample data.`);
    }
  }
}

console.log(`Validated ${files.length} standalone SVG cards and ${pictureCount} README pictures.`);

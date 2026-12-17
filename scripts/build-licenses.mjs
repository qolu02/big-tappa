// Gathers the license of every library that ships inside the app into assets/data/licenses.json,
// which the Licenses page shows. Run after adding or removing a dependency:
//   node scripts/build-licenses.mjs
import { execSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

// Everything the app depends on to run, and what those depend on. Build and test tools are left out.
const folders = execSync('npm ls --omit=dev --all --parseable', { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'] })
  .split(/\r?\n/)
  .filter((line) => line.includes('node_modules'));

const texts = [];
const seen = new Map();
const packages = new Map();

for (const folder of folders) {
  if (!existsSync(join(folder, 'package.json'))) continue;
  const pkg = JSON.parse(readFileSync(join(folder, 'package.json'), 'utf8'));
  if (!pkg.name || packages.has(pkg.name)) continue;
  // A font package carries two: one for its code and one, such as LICENSE_FONT, for the typeface itself.
  const files = readdirSync(folder).filter((name) => /^(licen[sc]e|copying)([-_][a-z]+)?(\.(md|txt))?$/i.test(name)).sort();
  const license = typeof pkg.license === 'string' ? pkg.license : (pkg.license?.type ?? 'See text');
  let text = null;
  if (files.length) {
    const body = files.map((file) => readFileSync(join(folder, file), 'utf8').replace(/\r\n/g, '\n').trim()).join('\n\n\n');
    // Many libraries carry the very same words; each wording is stored once.
    if (!seen.has(body)) {
      seen.set(body, texts.length);
      texts.push(body);
    }
    text = seen.get(body);
  }
  packages.set(pkg.name, { name: pkg.name, license, text });
}

const list = [...packages.values()].sort((a, b) => a.name.localeCompare(b.name));
writeFileSync('assets/data/licenses.json', JSON.stringify({ packages: list, texts }) + '\n');
console.log(`${list.length} libraries, ${texts.length} license texts, ${list.filter((p) => p.text === null).length} without a license file`);

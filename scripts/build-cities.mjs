// Builds assets/data/cities.json from the GeoNames "cities15000" dump (CC BY 4.0).
// Usage: node scripts/build-cities.mjs <path-to-cities15000.txt>
// Each row: [name, region, latitude, longitude]. Region is "STATE, US" for the US, else the country code.
import { readFileSync, writeFileSync } from 'node:fs';

const input = process.argv[2];
if (!input) throw new Error('Pass the path to cities15000.txt');
const rows = readFileSync(input, 'utf8')
  .split('\n')
  .filter(Boolean)
  .map((line) => line.split('\t'))
  .map((f) => ({ name: f[1], lat: +f[4], lon: +f[5], country: f[8], admin1: f[10], population: +f[14] }))
  .sort((a, b) => b.population - a.population)
  .map((c) => [
    c.name,
    c.country === 'US' && c.admin1 ? `${c.admin1}, US` : c.country,
    Math.round(c.lat * 100) / 100,
    Math.round(c.lon * 100) / 100,
  ]);
writeFileSync(new URL('../assets/data/cities.json', import.meta.url), JSON.stringify(rows));
console.log(`${rows.length} cities written`);

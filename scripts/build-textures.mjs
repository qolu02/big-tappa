// Generates the paper grain in assets/textures/grain.png: a seamlessly tiling fine speckle,
// laid lightly over the whole app.
// Run with: node scripts/build-textures.mjs
import { mkdirSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

const SIZE = 192;

// A fixed seed, so the file only changes when this script does.
let seed = 20261215;
const random = () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
};

const crcTable = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc = (buf) => {
  let c = 0xffffffff;
  for (const byte of buf) c = crcTable[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const chunk = (type, data) => {
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const sum = Buffer.alloc(4);
  sum.writeUInt32BE(crc(body));
  return Buffer.concat([length, body, sum]);
};

/** A tile where every pixel is black or white at a low alpha, so it shows on any ground color. */
function fine() {
  const tone = new Uint8Array(SIZE * SIZE);
  const alpha = new Float32Array(SIZE * SIZE);
  for (let i = 0; i < SIZE * SIZE; i++) {
    tone[i] = random() < 0.5 ? 0 : 255;
    alpha[i] = random() ** 2 * 22;
  }
  return { tone, alpha };
}

function encode({ tone, alpha }) {
  const raw = Buffer.alloc(SIZE * (SIZE * 4 + 1));
  for (let y = 0; y < SIZE; y++) {
    const row = y * (SIZE * 4 + 1);
    raw[row] = 0; // no filter
    for (let x = 0; x < SIZE; x++) {
      const i = y * SIZE + x;
      const o = row + 1 + x * 4;
      raw[o] = raw[o + 1] = raw[o + 2] = tone[i];
      raw[o + 3] = Math.round(alpha[i]);
    }
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(SIZE, 0);
  header.writeUInt32BE(SIZE, 4);
  header[8] = 8; // bit depth
  header[9] = 6; // RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

mkdirSync(new URL('../assets/textures/', import.meta.url), { recursive: true });
for (const [name, tile] of [['grain.png', fine()]]) {
  const png = encode(tile);
  writeFileSync(new URL(`../assets/textures/${name}`, import.meta.url), png);
  console.log(`${name} written, ${png.length} bytes`);
}

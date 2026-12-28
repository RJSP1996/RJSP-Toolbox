/**
 * Generates crisp, anti-aliased multi-resolution PNG icons (16..256)
 * and a valid Windows multi-image .ICO file with alpha transparency.
 * Uses pure Node zlib + CRC32 so zero native image bindings are required.
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const SIZES = [16, 24, 32, 48, 64, 128, 256] as const;

// CRC32 table for PNG chunks
const crcTable = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Buffer): Buffer {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encodePng(width: number, height: number, rgba: Uint8Array): Buffer {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4 + 1;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * stride;
    raw[rowStart] = 0; // filter None
    raw.set(rgba.subarray(y * width * 4, (y + 1) * width * 4), rowStart + 1);
  }

  const compressed = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    signature,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', compressed),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function encodeIco(images: { size: number; png: Buffer }[]): Buffer {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type: 1 = icon
  header.writeUInt16LE(images.length, 4);

  const dirSize = 16 * images.length;
  let offset = 6 + dirSize;
  const entries: Buffer[] = [];
  const payloads: Buffer[] = [];

  for (const img of images) {
    const entry = Buffer.alloc(16);
    entry[0] = img.size >= 256 ? 0 : img.size;
    entry[1] = img.size >= 256 ? 0 : img.size;
    entry[2] = 0; // palette colors
    entry[3] = 0; // reserved
    entry.writeUInt16LE(1, 4); // color planes
    entry.writeUInt16LE(32, 6); // bpp
    entry.writeUInt32LE(img.png.length, 8);
    entry.writeUInt32LE(offset, 12);
    entries.push(entry);
    payloads.push(img.png);
    offset += img.png.length;
  }

  return Buffer.concat([header, ...entries, ...payloads]);
}

function sdRoundedBox(px: number, py: number, bx: number, by: number, r: number): number {
  const qx = Math.abs(px) - bx + r;
  const qy = Math.abs(py) - by + r;
  const out = Math.hypot(Math.max(qx, 0), Math.max(qy, 0));
  const inside = Math.min(Math.max(qx, qy), 0);
  return out + inside - r;
}

function sdHexagon(px: number, py: number, r: number): number {
  // Regular flat-top / pointy-top hexagon SDF
  const kx = -0.866025404;
  const ky = 0.5;
  const kz = 0.577350269;
  let x = Math.abs(px);
  let y = Math.abs(py);
  const dot = 2.0 * Math.min(kx * x + ky * y, 0.0);
  x -= dot * kx;
  y -= dot * ky;
  x -= Math.min(Math.max(x, -kz * r), kz * r);
  y -= r;
  return Math.hypot(x, y) * Math.sign(y);
}

function sdSegment(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const pax = px - ax;
  const pay = py - ay;
  const bax = bx - ax;
  const bay = by - ay;
  const h = Math.min(1, Math.max(0, (pax * bax + pay * bay) / (bax * bax + bay * bay)));
  return Math.hypot(pax - bax * h, pay - bay * h);
}

function pointInTriangle(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  cx: number,
  cy: number
): boolean {
  const d1 = (px - bx) * (ay - by) - (ax - bx) * (py - by);
  const d2 = (px - cx) * (by - cy) - (bx - cx) * (py - cy);
  const d3 = (px - ax) * (cy - ay) - (cx - ax) * (py - ay);
  const hasNeg = d1 < 0 || d2 < 0 || d3 < 0;
  const hasPos = d1 > 0 || d2 > 0 || d3 > 0;
  return !(hasNeg && hasPos);
}

function sampleIconPixel(nx: number, ny: number): [number, number, number, number] {
  // Normalized coordinates [-1, 1]
  // Slight padding (0.86 half-width) for crisp taskbar & desktop spacing
  const boxDist = sdRoundedBox(nx, ny, 0.86, 0.86, 0.36);
  if (boxDist > 0.015) {
    return [0, 0, 0, 0];
  }

  // Base charcoal tile gradient (#2A2E36 top -> #1A1C21 bottom)
  const gradT = Math.min(1, Math.max(0, (ny + 0.86) / 1.72));
  let r = 42 - gradT * 16;
  let g = 46 - gradT * 17;
  let b = 54 - gradT * 19;
  let a = 255;

  // Soft outer rim stroke (#484F5C)
  if (boxDist > -0.055) {
    const rimT = 1 - Math.abs(boxDist + 0.025) / 0.03;
    const blend = Math.max(0, Math.min(1, rimT)) * 0.75;
    r = r * (1 - blend) + 84 * blend;
    g = g * (1 - blend) + 92 * blend;
    b = b * (1 - blend) + 106 * blend;
  }

  // Inner subtle precision ring (hexagonal outer frame)
  const hexOuter = sdHexagon(nx, ny, 0.52);
  const hexRingDist = Math.abs(hexOuter) - 0.042;
  if (hexRingDist < 0) {
    // Crisp light steel silver (#E5E7EB)
    r = 228;
    g = 232;
    b = 240;
  }

  // Inner dark recessed core inside hex
  if (hexOuter < -0.042) {
    r = 24;
    g = 27;
    b = 33;
  }

  // Precision steel-blue lightning bolt / speed glyph inside hexagon
  const inUpperBolt = pointInTriangle(nx, ny, 0.06, -0.34, -0.18, 0.03, 0.03, 0.03);
  const inLowerBolt = pointInTriangle(nx, ny, -0.06, 0.34, 0.18, -0.03, -0.03, -0.03);
  const boltCore = sdSegment(nx, ny, -0.08, 0.01, 0.08, -0.01) < 0.035;

  if (inUpperBolt || inLowerBolt || boltCore) {
    // Vibrant steel blue gradient (#60A5FA -> #3B82F6)
    const boltT = Math.min(1, Math.max(0, (ny + 0.34) / 0.68));
    r = 96 - boltT * 37;
    g = 165 - boltT * 35;
    b = 250 - boltT * 4;
  }

  // Anti-aliased outer edge alpha
  if (boxDist > -0.015) {
    const edgeAlpha = Math.max(0, Math.min(1, (0.015 - boxDist) / 0.03));
    a = Math.round(edgeAlpha * 255);
  }

  return [Math.round(r), Math.round(g), Math.round(b), a];
}

function renderIconPng(size: number): Buffer {
  const rgba = new Uint8Array(size * size * 4);
  const ss = size <= 32 ? 6 : 4; // extra supersampling for tiny 16px/24px icons

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let sr = 0;
      let sg = 0;
      let sb = 0;
      let sa = 0;

      for (let sy = 0; sy < ss; sy++) {
        for (let sx = 0; sx < ss; sx++) {
          const px = ((x + (sx + 0.5) / ss) / size) * 2 - 1;
          const py = ((y + (sy + 0.5) / ss) / size) * 2 - 1;
          const [r, g, b, a] = sampleIconPixel(px, py);
          const alphaNorm = a / 255;
          sr += r * alphaNorm;
          sg += g * alphaNorm;
          sb += b * alphaNorm;
          sa += alphaNorm;
        }
      }

      const samples = ss * ss;
      const avgA = sa / samples;
      const idx = (y * size + x) * 4;
      if (avgA > 0.001) {
        rgba[idx] = Math.min(255, Math.round(sr / sa));
        rgba[idx + 1] = Math.min(255, Math.round(sg / sa));
        rgba[idx + 2] = Math.min(255, Math.round(sb / sa));
        rgba[idx + 3] = Math.min(255, Math.round(avgA * 255));
      }
    }
  }

  return encodePng(size, size, rgba);
}

function main() {
  const root = process.cwd();
  const buildDir = path.join(root, 'build');
  const iconsDir = path.join(buildDir, 'icons');
  const publicDir = path.join(root, 'public');

  fs.mkdirSync(iconsDir, { recursive: true });
  fs.mkdirSync(publicDir, { recursive: true });

  const rendered = SIZES.map((size) => {
    const png = renderIconPng(size);
    fs.writeFileSync(path.join(iconsDir, `${size}x${size}.png`), png);
    return { size, png };
  });

  const largest = rendered[rendered.length - 1].png;
  fs.writeFileSync(path.join(buildDir, 'icon.png'), largest);
  fs.writeFileSync(path.join(publicDir, 'icon.png'), largest);

  const ico = encodeIco(rendered);
  fs.writeFileSync(path.join(buildDir, 'icon.ico'), ico);
  fs.writeFileSync(path.join(publicDir, 'favicon.ico'), ico);

  console.log(`Generated ${SIZES.length} PNG sizes + build/icon.ico (${ico.length} bytes)`);
}

main();

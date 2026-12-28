import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const SIZES = [16, 24, 32, 48, 64, 128, 256];

function crc32(buf: Buffer): number {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i];
    for (let j = 0; j < 8; j++) {
      const mask = -(crc & 1);
      crc = (crc >>> 1) ^ (0xedb88320 & mask);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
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

function encodeRgbaToPng(width: number, height: number, rgba: Uint8Array): Buffer {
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
    raw[y * stride] = 0; // filter None
    const srcOffset = y * width * 4;
    raw.set(rgba.subarray(srcOffset, srcOffset + width * 4), y * stride + 1);
  }
  const compressed = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    signature,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', compressed),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function distanceToSegment(
  px: number,
  py: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number
): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(px - x1, py - y1);
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

function signedDistRoundedBox(px: number, py: number, halfW: number, halfH: number, r: number): number {
  const qx = Math.abs(px) - halfW + r;
  const qy = Math.abs(py) - halfH + r;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
}

function blendPixel(
  dst: Uint8Array,
  idx: number,
  r: number,
  g: number,
  b: number,
  alpha: number
): void {
  const a = Math.max(0, Math.min(1, alpha));
  if (a <= 0) return;
  const dstA = dst[idx + 3] / 255;
  const outA = a + dstA * (1 - a);
  if (outA <= 0) return;
  dst[idx] = Math.round((r * a + dst[idx] * dstA * (1 - a)) / outA);
  dst[idx + 1] = Math.round((g * a + dst[idx + 1] * dstA * (1 - a)) / outA);
  dst[idx + 2] = Math.round((b * a + dst[idx + 2] * dstA * (1 - a)) / outA);
  dst[idx + 3] = Math.round(outA * 255);
}

function renderIconRgba(size: number): Uint8Array {
  const rgba = new Uint8Array(size * size * 4);
  const center = (size - 1) / 2;
  const halfExtent = size * 0.43;
  const radius = size * 0.19;
  const aa = 1.05;

  // Modern minimalist RJSP dark-grey rounded squircle with subtle metallic rim & steel-blue telemetry pulse
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const nx = x - center;
      const ny = y - center;
      const sd = signedDistRoundedBox(nx, ny, halfExtent, halfExtent, radius);
      if (sd < aa) {
        const cov = Math.max(0, Math.min(1, (aa - sd) / (aa * 1.4)));
        const t = (y / size) * 0.8 + (x / size) * 0.2;
        const baseR = Math.round(38 - t * 10);
        const baseG = Math.round(41 - t * 10);
        const baseB = Math.round(49 - t * 11);
        blendPixel(rgba, idx, baseR, baseG, baseB, cov);

        // Crisp 1.5px inner slate bezel border
        const borderDist = Math.abs(sd + size * 0.025);
        if (borderDist < size * 0.022) {
          const bCov = Math.max(0, Math.min(1, 1 - borderDist / (size * 0.022))) * cov * 0.65;
          blendPixel(rgba, idx, 96, 104, 120, bCov);
        }
      }

      // Stylized subtle hex/shield frame in muted silver
      const shieldHalfW = size * 0.255;
      const shieldHalfH = size * 0.255;
      const innerSd = signedDistRoundedBox(nx, ny, shieldHalfW, shieldHalfH, size * 0.075);
      const ringDist = Math.abs(innerSd);
      const ringStroke = Math.max(1.1, size * 0.036);
      if (ringDist < ringStroke) {
        const rCov = Math.max(0, Math.min(1, 1 - ringDist / ringStroke)) * 0.88;
        blendPixel(rgba, idx, 212, 218, 228, rCov);
      }

      // Signature electric steel-blue telemetry bolt/pulse across center
      const p1: [number, number] = [size * 0.24, size * 0.54];
      const p2: [number, number] = [size * 0.39, size * 0.54];
      const p3: [number, number] = [size * 0.46, size * 0.33];
      const p4: [number, number] = [size * 0.55, size * 0.67];
      const p5: [number, number] = [size * 0.62, size * 0.47];
      const p6: [number, number] = [size * 0.76, size * 0.47];

      const dPulse = Math.min(
        distanceToSegment(x, y, p1[0], p1[1], p2[0], p2[1]),
        distanceToSegment(x, y, p2[0], p2[1], p3[0], p3[1]),
        distanceToSegment(x, y, p3[0], p3[1], p4[0], p4[1]),
        distanceToSegment(x, y, p4[0], p4[1], p5[0], p5[1]),
        distanceToSegment(x, y, p5[0], p5[1], p6[0], p6[1])
      );
      const pulseStroke = Math.max(1.3, size * 0.044);
      if (dPulse < pulseStroke) {
        const pCov = Math.max(0, Math.min(1, 1 - dPulse / pulseStroke));
        blendPixel(rgba, idx, 59, 130, 246, pCov);
      }
    }
  }
  return rgba;
}

function encodeRgbaToIcoDib(size: number, rgba: Uint8Array): Buffer {
  // Windows 32-bpp bottom-up DIB BMP without BITMAPFILEHEADER + 1-bpp AND mask
  const headerSize = 40;
  const xorSize = size * size * 4;
  const andRowBytes = Math.ceil(size / 32) * 4;
  const andSize = andRowBytes * size;
  const buf = Buffer.alloc(headerSize + xorSize + andSize);

  buf.writeUInt32LE(headerSize, 0);
  buf.writeInt32LE(size, 4);
  buf.writeInt32LE(size * 2, 8); // biHeight = 2 * height (XOR + AND)
  buf.writeUInt16LE(1, 12); // biPlanes
  buf.writeUInt16LE(32, 14); // biBitCount
  buf.writeUInt32LE(0, 16); // BI_RGB
  buf.writeUInt32LE(xorSize + andSize, 20);

  for (let y = 0; y < size; y++) {
    const srcRow = size - 1 - y; // bottom-up
    for (let x = 0; x < size; x++) {
      const srcIdx = (srcRow * size + x) * 4;
      const dstIdx = headerSize + (y * size + x) * 4;
      const r = rgba[srcIdx];
      const g = rgba[srcIdx + 1];
      const b = rgba[srcIdx + 2];
      const a = rgba[srcIdx + 3];
      buf[dstIdx] = b;
      buf[dstIdx + 1] = g;
      buf[dstIdx + 2] = r;
      buf[dstIdx + 3] = a;

      if (a < 128) {
        const andByteIdx = headerSize + xorSize + y * andRowBytes + (x >> 3);
        buf[andByteIdx] |= 0x80 >> (x & 7);
      }
    }
  }
  return buf;
}

function buildMultiResIco(
  frames: Array<{ size: number; rgba: Uint8Array; png: Buffer }>
): Buffer {
  const count = frames.length;
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type = 1 (.ICO)
  header.writeUInt16LE(count, 4);

  const dirEntries: Buffer[] = [];
  const payloads: Buffer[] = [];
  let offset = 6 + count * 16;

  for (const frame of frames) {
    const payload = frame.size >= 256 ? frame.png : encodeRgbaToIcoDib(frame.size, frame.rgba);
    const entry = Buffer.alloc(16);
    entry[0] = frame.size >= 256 ? 0 : frame.size;
    entry[1] = frame.size >= 256 ? 0 : frame.size;
    entry[2] = 0;
    entry[3] = 0;
    entry.writeUInt16LE(1, 4);
    entry.writeUInt16LE(32, 6);
    entry.writeUInt32LE(payload.length, 8);
    entry.writeUInt32LE(offset, 12);
    dirEntries.push(entry);
    payloads.push(payload);
    offset += payload.length;
  }

  return Buffer.concat([header, ...dirEntries, ...payloads]);
}

function main() {
  const root = process.cwd();
  const buildDir = path.join(root, 'build');
  const iconsDir = path.join(buildDir, 'icons');
  const publicDir = path.join(root, 'public');

  fs.mkdirSync(iconsDir, { recursive: true });
  fs.mkdirSync(publicDir, { recursive: true });

  const frames = SIZES.map((size) => {
    const rgba = renderIconRgba(size);
    const png = encodeRgbaToPng(size, size, rgba);
    fs.writeFileSync(path.join(iconsDir, `${size}x${size}.png`), png);
    return { size, rgba, png };
  });

  const master256 = frames[frames.length - 1].png;
  fs.writeFileSync(path.join(buildDir, 'icon.png'), master256);
  fs.writeFileSync(path.join(publicDir, 'icon.png'), master256);

  const icoBuffer = buildMultiResIco(frames);
  fs.writeFileSync(path.join(buildDir, 'icon.ico'), icoBuffer);
  fs.writeFileSync(path.join(publicDir, 'favicon.ico'), icoBuffer);

  console.log(
    `Generated ${SIZES.join('/')}px PNGs + Windows .ICO (${icoBuffer.length} bytes) in build/ and public/.`
  );
}

main();

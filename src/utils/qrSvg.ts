/**
 * Minimal pure-TypeScript QR Code generator (Byte mode, ECC Level L, Versions 1-8)
 * producing a scannable boolean matrix with zero external dependencies.
 */

const VERSION_CAPACITY_L = [0, 17, 32, 53, 78, 106, 134, 154, 192];
const TOTAL_CODEWORDS = [0, 26, 44, 70, 100, 134, 172, 196, 242];
const ECC_PER_BLOCK_L = [0, 7, 10, 15, 20, 26, 18, 20, 24];
const BLOCKS_L = [0, 1, 1, 1, 1, 1, 2, 2, 2];

const ALIGNMENT_POSITIONS: Record<number, number[]> = {
  1: [],
  2: [6, 18],
  3: [6, 22],
  4: [6, 26],
  5: [6, 30],
  6: [6, 34],
  7: [6, 22, 38],
  8: [6, 24, 42],
};

// GF(256) with primitive polynomial 0x11d
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) {
    GF_EXP[i] = GF_EXP[i - 255];
  }
})();

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGeneratorPoly(degree: number): number[] {
  let poly = [1];
  for (let i = 0; i < degree; i++) {
    const next = new Array<number>(poly.length + 1).fill(0);
    const factor = GF_EXP[i];
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], factor);
    }
    poly = next;
  }
  return poly;
}

function rsRemainder(data: number[], eccLen: number): number[] {
  const gen = rsGeneratorPoly(eccLen);
  const res = new Array<number>(eccLen).fill(0);
  for (const byte of data) {
    const factor = byte ^ res[0];
    res.shift();
    res.push(0);
    for (let j = 0; j < eccLen; j++) {
      res[j] ^= gfMul(gen[j + 1], factor);
    }
  }
  return res;
}

function chooseVersion(byteLen: number): number {
  for (let v = 1; v <= 8; v++) {
    if (byteLen <= VERSION_CAPACITY_L[v]) return v;
  }
  return 8;
}

function encodeCodewords(text: string, version: number): number[] {
  const bytes = Array.from(new TextEncoder().encode(text)).slice(0, VERSION_CAPACITY_L[version]);
  const bits: number[] = [];
  const pushBits = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i--) {
      bits.push((val >> i) & 1);
    }
  };

  // Mode 0100 (Byte), char count (8 bits for V1-V9)
  pushBits(0b0100, 4);
  pushBits(bytes.length, 8);
  for (const b of bytes) pushBits(b, 8);

  const totalDataCodewords = TOTAL_CODEWORDS[version] - ECC_PER_BLOCK_L[version] * BLOCKS_L[version];
  const totalDataBits = totalDataCodewords * 8;

  // Terminator
  const termLen = Math.min(4, totalDataBits - bits.length);
  for (let i = 0; i < termLen; i++) bits.push(0);
  while (bits.length % 8 !== 0) bits.push(0);

  const padBytes = [0xec, 0x11];
  let padIdx = 0;
  while (bits.length < totalDataBits) {
    pushBits(padBytes[padIdx % 2], 8);
    padIdx++;
  }

  const dataBytes: number[] = [];
  for (let i = 0; i < bits.length; i += 8) {
    let val = 0;
    for (let j = 0; j < 8; j++) val = (val << 1) | bits[i + j];
    dataBytes.push(val);
  }

  // Split into blocks & interleave
  const numBlocks = BLOCKS_L[version];
  const eccLen = ECC_PER_BLOCK_L[version];
  const baseBlockLen = Math.floor(dataBytes.length / numBlocks);
  const extraBlocks = dataBytes.length % numBlocks;

  const dataBlocks: number[][] = [];
  const eccBlocks: number[][] = [];
  let offset = 0;
  for (let b = 0; b < numBlocks; b++) {
    const len = baseBlockLen + (b >= numBlocks - extraBlocks ? 1 : 0);
    const slice = dataBytes.slice(offset, offset + len);
    offset += len;
    dataBlocks.push(slice);
    eccBlocks.push(rsRemainder(slice, eccLen));
  }

  const interleaved: number[] = [];
  const maxDataLen = baseBlockLen + (extraBlocks > 0 ? 1 : 0);
  for (let i = 0; i < maxDataLen; i++) {
    for (const blk of dataBlocks) {
      if (i < blk.length) interleaved.push(blk[i]);
    }
  }
  for (let i = 0; i < eccLen; i++) {
    for (const blk of eccBlocks) {
      interleaved.push(blk[i]);
    }
  }
  return interleaved;
}

function drawFinder(grid: (boolean | null)[][], reserved: boolean[][], row: number, col: number) {
  const size = grid.length;
  for (let dr = -1; dr <= 7; dr++) {
    for (let dc = -1; dc <= 7; dc++) {
      const r = row + dr;
      const c = col + dc;
      if (r < 0 || r >= size || c < 0 || c >= size) continue;
      const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
      const onBorder = dr === 0 || dr === 6 || dc === 0 || dc === 6;
      const inInner = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
      grid[r][c] = inOuter && (onBorder || inInner);
      reserved[r][c] = true;
    }
  }
}

function drawAlignment(grid: (boolean | null)[][], reserved: boolean[][], row: number, col: number) {
  for (let dr = -2; dr <= 2; dr++) {
    for (let dc = -2; dc <= 2; dc++) {
      const r = row + dr;
      const c = col + dc;
      const onEdge = Math.abs(dr) === 2 || Math.abs(dc) === 2;
      const center = dr === 0 && dc === 0;
      grid[r][c] = onEdge || center;
      reserved[r][c] = true;
    }
  }
}

function computeFormatBits(eccLevelBits: number, maskPattern: number): number {
  const data = (eccLevelBits << 3) | maskPattern;
  let rem = data << 10;
  const poly = 0x537;
  for (let i = 14; i >= 10; i--) {
    if ((rem >> i) & 1) rem ^= poly << (i - 10);
  }
  return ((data << 10) | rem) ^ 0x5412;
}

function applyFormat(grid: (boolean | null)[][], reserved: boolean[][], maskPattern: number) {
  const size = grid.length;
  // ECC L = 01
  const bits = computeFormatBits(0b01, maskPattern);
  const getBit = (idx: number) => Boolean((bits >> idx) & 1);

  for (let i = 0; i <= 5; i++) {
    grid[8][i] = getBit(14 - i);
    reserved[8][i] = true;
  }
  grid[8][7] = getBit(8);
  grid[8][8] = getBit(7);
  grid[7][8] = getBit(6);
  reserved[8][7] = reserved[8][8] = reserved[7][8] = true;

  for (let i = 0; i < 6; i++) {
    grid[5 - i][8] = getBit(5 - i);
    reserved[5 - i][8] = true;
  }

  for (let i = 0; i < 7; i++) {
    grid[size - 1 - i][8] = getBit(14 - i);
    reserved[size - 1 - i][8] = true;
  }
  for (let i = 0; i < 8; i++) {
    grid[8][size - 8 + i] = getBit(7 - i);
    reserved[8][size - 8 + i] = true;
  }
}

export function generateQrMatrix(text: string): boolean[][] {
  const byteLen = new TextEncoder().encode(text).length;
  const version = chooseVersion(byteLen);
  const size = 17 + version * 4;
  const grid: (boolean | null)[][] = Array.from({ length: size }, () => Array(size).fill(null));
  const reserved: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false));

  drawFinder(grid, reserved, 0, 0);
  drawFinder(grid, reserved, 0, size - 7);
  drawFinder(grid, reserved, size - 7, 0);

  // Timing patterns
  for (let i = 8; i < size - 8; i++) {
    const val = i % 2 === 0;
    grid[6][i] = val;
    grid[i][6] = val;
    reserved[6][i] = true;
    reserved[i][6] = true;
  }

  // Alignment patterns
  const align = ALIGNMENT_POSITIONS[version] || [];
  for (const r of align) {
    for (const c of align) {
      if (reserved[r][c]) continue;
      drawAlignment(grid, reserved, r, c);
    }
  }

  // Dark module
  grid[size - 8][8] = true;
  reserved[size - 8][8] = true;

  // Reserve format info + version info (>=7)
  applyFormat(grid, reserved, 0);
  if (version >= 7) {
    let vBits = version << 12;
    const vPoly = 0x1f25;
    for (let i = 17; i >= 12; i--) {
      if ((vBits >> i) & 1) vBits ^= vPoly << (i - 12);
    }
    const verData = (version << 12) | vBits;
    for (let i = 0; i < 18; i++) {
      const bit = Boolean((verData >> i) & 1);
      const a = Math.floor(i / 3);
      const b = size - 11 + (i % 3);
      grid[a][b] = bit;
      grid[b][a] = bit;
      reserved[a][b] = true;
      reserved[b][a] = true;
    }
  }

  const codewords = encodeCodewords(text, version);
  const bitStream: boolean[] = [];
  for (const cw of codewords) {
    for (let b = 7; b >= 0; b--) bitStream.push(Boolean((cw >> b) & 1));
  }

  // Place data bits in zig-zag order using mask pattern 0: (r + c) % 2 === 0
  let bitIdx = 0;
  let upward = true;
  for (let col = size - 1; col > 0; col -= 2) {
    if (col === 6) col--;
    for (let step = 0; step < size; step++) {
      const row = upward ? size - 1 - step : step;
      for (const dc of [0, -1]) {
        const c = col + dc;
        if (reserved[row][c]) continue;
        const rawBit = bitIdx < bitStream.length ? bitStream[bitIdx++] : false;
        const mask = (row + c) % 2 === 0;
        grid[row][c] = mask ? !rawBit : rawBit;
      }
    }
    upward = !upward;
  }

  return grid.map((row) => row.map((cell) => Boolean(cell)));
}

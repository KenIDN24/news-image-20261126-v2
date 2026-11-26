// news-image-20261126 ROUND 2 — "THE DAILY WORLD"
// Dense front page: banner + lead story + 27-item index (28 stories total,
// all first reported Thursday 26 November 2026) + footer.
// Pure Node stdlib: own PNG encoder + own bitmap font (no system fonts).
// Deterministic: no clock, no randomness, no network.

import * as fs from "node:fs";
import * as path from "node:path";
import * as zlib from "node:zlib";
import * as crypto from "node:crypto";

const W = 1024;
const H = 1024;

// ---------------------------------------------------------------------------
// Bitmap font: 6 wide x 10 tall per glyph. Rows 0-7 are the cap zone,
// rows 8-9 the baseline/descender zone. Designed for legibility at small
// sizes: M/N, O/0/D, B/8, S/5, I/1/T, rn/m confusions are all drawn with
// maximally distinct shapes (flat stems vs curves, slashed 0, barred I).
// ---------------------------------------------------------------------------
const FONT: Record<string, string[]> = {
  A: ["..##..", ".#..#.", "#....#", "#....#", "######", "#....#", "#....#", "#....#", "......", "......"],
  B: ["#####.", "#....#", "#....#", "#####.", "#....#", "#....#", "#....#", "#####.", "......", "......"],
  C: [".####.", "#....#", "#.....", "#.....", "#.....", "#.....", "#....#", ".####.", "......", "......"],
  D: ["#####.", "#....#", "#....#", "#....#", "#....#", "#....#", "#....#", "#####.", "......", "......"],
  E: ["######", "#.....", "#.....", "#####.", "#.....", "#.....", "#.....", "######", "......", "......"],
  F: ["######", "#.....", "#.....", "#####.", "#.....", "#.....", "#.....", "#.....", "......", "......"],
  G: [".####.", "#....#", "#.....", "#.....", "#..###", "#....#", "#....#", ".####.", "......", "......"],
  H: ["#....#", "#....#", "#....#", "######", "#....#", "#....#", "#....#", "#....#", "......", "......"],
  I: ["######", "..##..", "..##..", "..##..", "..##..", "..##..", "..##..", "######", "......", "......"],
  J: ["...###", "....#.", "....#.", "....#.", "....#.", "....#.", "#...#.", ".###..", "......", "......"],
  K: ["#...#.", "#..#..", "#.#...", "##....", "#.#...", "#..#..", "#...#.", "#....#", "......", "......"],
  L: ["#.....", "#.....", "#.....", "#.....", "#.....", "#.....", "#.....", "######", "......", "......"],
  M: ["#....#", "##..##", "#.#.##", "#.#.##", "#..#.#", "#....#", "#....#", "#....#", "......", "......"],
  N: ["#....#", "##...#", "#.#..#", "#..#.#", "#...##", "#....#", "#....#", "#....#", "......", "......"],
  O: [".####.", "#....#", "#....#", "#....#", "#....#", "#....#", "#....#", ".####.", "......", "......"],
  P: ["#####.", "#....#", "#....#", "#####.", "#.....", "#.....", "#.....", "#.....", "......", "......"],
  Q: [".####.", "#....#", "#....#", "#....#", "#....#", "#....#", "#..#.#", ".###.#", "......", "......"],
  R: ["#####.", "#....#", "#....#", "#####.", "#.#...", "#..#..", "#...#.", "#....#", "......", "......"],
  S: [".#####", "#.....", "#.....", ".####.", ".....#", ".....#", ".....#", "#####.", "......", "......"],
  T: ["######", "..##..", "..##..", "..##..", "..##..", "..##..", "..##..", "..##..", "......", "......"],
  U: ["#....#", "#....#", "#....#", "#....#", "#....#", "#....#", "#....#", ".####.", "......", "......"],
  V: ["#....#", "#....#", "#....#", "#....#", "#....#", ".#..#.", ".#..#.", "..##..", "......", "......"],
  W: ["#....#", "#....#", "#....#", "#....#", "#....#", "#.#.#.", "#.#.#.", ".#.#..", "......", "......"],
  X: ["#....#", ".#..#.", "..##..", "..##..", "..##..", "..##..", ".#..#.", "#....#", "......", "......"],
  Y: ["#....#", "#....#", ".#..#.", "..##..", "..##..", "..##..", "..##..", "..##..", "......", "......"],
  Z: ["######", ".....#", "....#.", "...#..", "..#...", ".#....", "#.....", "######", "......", "......"],
  "0": [".####.", "#....#", "#..#.#", "#.#..#", "#.#..#", "#..#.#", "#....#", ".####.", "......", "......"],
  "1": ["...#..", "..##..", ".#.#..", "...#..", "...#..", "...#..", "...#..", ".###..", "......", "......"],
  "2": [".####.", "#....#", ".....#", "....#.", "...#..", "..#...", ".#....", "######", "......", "......"],
  "3": [".####.", "#....#", ".....#", "...##.", ".....#", ".....#", "#....#", ".####.", "......", "......"],
  "4": ["...#..", "..##..", ".#.#..", "#..#..", "######", "...#..", "...#..", "...#..", "......", "......"],
  "5": ["######", "#.....", "#.....", "#####.", ".....#", ".....#", "#....#", ".####.", "......", "......"],
  "6": [".####.", "#.....", "#.....", "#####.", "#....#", "#....#", "#....#", ".####.", "......", "......"],
  "7": ["######", ".....#", "....#.", "...#..", "..#...", "..#...", "..#...", "..#...", "......", "......"],
  "8": [".####.", "#....#", "#....#", ".####.", "#....#", "#....#", "#....#", ".####.", "......", "......"],
  "9": [".####.", "#....#", "#....#", "#....#", ".#####", ".....#", ".....#", ".####.", "......", "......"],
  ".": ["......", "......", "......", "......", "......", "......", "..##..", "..##..", "......", "......"],
  ",": ["......", "......", "......", "......", "......", "......", "..##..", "..##..", ".#....", "......"],
  ":": ["......", "......", "..##..", "..##..", "......", "......", "..##..", "..##..", "......", "......"],
  ";": ["......", "......", "..##..", "..##..", "......", "......", "..##..", "..##..", ".#....", "......"],
  "%": [".##...", ".##...", "....#.", "...#..", "..#...", ".#....", "...##.", "...##.", "......", "......"],
  "$": ["..#...", ".###..", "#.#.#.", "#.#...", ".###..", "..#.#.", "#.#.#.", ".###..", "..#...", "......"],
  "'": ["..##..", "..##..", "..#...", "......", "......", "......", "......", "......", "......", "......"],
  "-": ["......", "......", "......", "......", ".####.", "......", "......", "......", "......", "......"],
  "—": ["......", "......", "......", "......", "######", "......", "......", "......", "......", "......"],
  "(": ["...##.", "..#...", "..#...", "..#...", "..#...", "..#...", "..#...", "...##.", "......", "......"],
  ")": [".##...", "...#..", "...#..", "...#..", "...#..", "...#..", "...#..", ".##...", "......", "......"],
  "/": [".....#", "....#.", "...#..", "..#...", ".#....", "#.....", "#.....", "#.....", "......", "......"],
  "!": ["..##..", "..##..", "..##..", "..##..", "..##..", "..##..", "......", "..##..", "......", "......"],
  "?": [".####.", "#....#", ".....#", "...##.", "..#...", "......", "..##..", "..##..", "......", "......"],
  "+": ["......", "......", "......", "..##..", ".####.", "..##..", "......", "......", "......", "......"],
  " ": ["......", "......", "......", "......", "......", "......", "......", "......", "......", "......"],
};

// ---------------------------------------------------------------------------
// Canvas
// ---------------------------------------------------------------------------
const PAPER: [number, number, number] = [251, 248, 241];
const INK: [number, number, number] = [17, 17, 17];
const RED: [number, number, number] = [185, 28, 28];
const NAVY: [number, number, number] = [30, 58, 95];
const GOLD: [number, number, number] = [201, 162, 39];
const GRAY: [number, number, number] = [110, 108, 100];
const PANEL: [number, number, number] = [238, 233, 222];

type RGB = [number, number, number];
const px = Buffer.alloc(W * H * 3);

function setPixel(x: number, y: number, c: RGB): void {
  if (x < 0 || x >= W || y < 0 || y >= H) return;
  const o = (y * W + x) * 3;
  px[o] = c[0];
  px[o + 1] = c[1];
  px[o + 2] = c[2];
}

function fillRect(x: number, y: number, w: number, h: number, c: RGB): void {
  for (let yy = y; yy < y + h; yy++) {
    for (let xx = x; xx < x + w; xx++) setPixel(xx, yy, c);
  }
}

function hline(x0: number, x1: number, y: number, c: RGB, thick = 1): void {
  fillRect(x0, y, x1 - x0, thick, c);
}

// Draw one glyph at (x, y) top-left, scale s. Returns advance.
function drawGlyph(x: number, y: number, ch: string, s: number, c: RGB): number {
  const g = FONT[ch] ?? FONT[" "];
  for (let r = 0; r < 10; r++) {
    const row = g[r];
    for (let col = 0; col < 6; col++) {
      if (row[col] === "#") {
        fillRect(x + col * s, y + r * s, s, s, c);
      }
    }
  }
  return 6 * s + 1;
}

function textWidth(text: string, s: number): number {
  return text.length * (6 * s + 1);
}

function drawText(x: number, y: number, text: string, s: number, c: RGB): number {
  let cx = x;
  for (const ch of text) cx += drawGlyph(cx, y, ch, s, c);
  return cx - x;
}

function drawTextCentered(cx: number, y: number, text: string, s: number, c: RGB): void {
  const w = textWidth(text, s);
  drawText(cx - Math.floor(w / 2), y, text, s, c);
}

// ---------------------------------------------------------------------------
// PNG encoder (stdlib zlib + own CRC32)
// ---------------------------------------------------------------------------
const CRC_TABLE: Uint32Array = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const td = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td), 0);
  return Buffer.concat([len, td, crc]);
}

function encodePNG(): Buffer {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0);
  ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // truecolor RGB
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const rows: Buffer[] = [];
  for (let y = 0; y < H; y++) {
    const row = Buffer.alloc(1 + W * 3);
    row[0] = 0; // filter: none
    px.copy(row, 1, y * W * 3, (y + 1) * W * 3);
    rows.push(row);
  }
  const idat = zlib.deflateSync(Buffer.concat(rows), { level: 9 });
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", idat),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

// ---------------------------------------------------------------------------
// Stories — all first reported Thursday 26 November 2026.
// Sources: Reuters (lead, Kim, Taiwan, BOK, BOJ, Henkel, Netflix),
// AP front page dated Thu 26 Nov 2026 (Ebola, Gaza, advocate, Pacifica,
// Gausman, veterans, FCC, Lukoil, Canaries, Sinner, Jolie/Pitt, Essence),
// BBC 26 Nov 2026 (boat dealer, Iran women, UK-EU treaty, DR Congo,
// stalking law, Met Office, Poundland), market wires 26 Nov (Nifty,
// Asia rally, Bitcoin).
// ---------------------------------------------------------------------------
const LEAD_HEADLINE = ["US CHIP CURBS CHOKE", "CHINA'S AI RISE"];
const LEAD_DECK = [
  "Z.AI'S FLAGSHIP GLM-5.5 DELAYED",
  "AS US RULES HIT OVERSEAS COMPUTING;",
  "MOONSHOT'S KIMI K4 TO MID-2027",
];

// 27 index lines, each <= 35 chars, one event each, no duplicates.
const INDEX_LEFT = [
  "KIM ORDERS WIDER NUCLEAR DEPLOYMENT",
  "EBOLA IN CONGO TOPS 12,000 CASES",
  "ISRAELI STRIKES KILL 8 IN GAZA",
  "CHINESE ADVOCATE STRANDED IN S. KOREA",
  "KING TIDES DAMAGE PACIFICA PIER",
  "GAUSMAN JOINS TIGERS FOR $25M",
  "UK VETERANS WIN 40-YEAR INQUIRY",
  "JUDGE BLOCKS FCC ABC REVIEW",
  "US GROUP TO BUY LUKOIL ASSETS",
  "RECORD MIGRANTS REACH CANARIES",
  "SINNER TO SKIP AUSTRALIAN OPEN",
  "JOLIE AND PITT SETTLE WINERY FIGHT",
  "ITALY TO GERMANY: SAVE HENKEL PLANT",
  "INDIA TO NETFLIX: DROP PAKISTANI SHOW",
];
const INDEX_RIGHT = [
  "TAIWAN KEEPS 15% US TARIFF",
  "SOUTH KOREA RAISES RATES TO 3.25%",
  "BOJ SIGNALS FASTER RATE HIKES",
  "GERMAN SUSPECTED OF SUPPLYING GANGS",
  "IRAN DEATH-ROW WOMEN BEG FOR LIVES",
  "UK-EU TREATY: 10-YEAR EXIT CLAUSE",
  "DR CONGO DEMANDS ANSWERS ON UGANDA",
  "MET OFFICE: LESS FROST, MORE HEAT",
  "POUNDLAND COLLAPSES, 11,000 JOBS",
  "NIFTY HITS 26-WEEK HIGH",
  "ASIAN STOCKS RALLY AS TARIFFS EASE",
  "BITCOIN REBOUNDS ABOVE $61,000",
  "ESSENCE FESTIVAL QUITS NEW ORLEANS",
];

// ---------------------------------------------------------------------------
// Layout
// ---------------------------------------------------------------------------
function render(): void {
  fillRect(0, 0, W, H, PAPER);
  // outer frame
  fillRect(8, 8, W - 16, 2, INK);
  fillRect(8, H - 10, W - 16, 2, INK);
  fillRect(8, 8, 2, H - 16, INK);
  fillRect(W - 10, 8, 2, H - 16, INK);

  // ---- masthead ----
  drawTextCentered(W / 2, 18, "THE DAILY WORLD", 5, INK);
  drawTextCentered(W / 2, 78, "THURSDAY, 26 NOVEMBER 2026", 2, INK);
  hline(20, W - 20, 106, INK, 2);

  // ---- lead illustration: chip box, left ----
  const boxX = 28;
  const boxY = 118;
  const boxW = 256;
  const boxH = 246;
  fillRect(boxX, boxY, boxW, boxH, PANEL);
  fillRect(boxX, boxY, boxW, 2, INK);
  fillRect(boxX, boxY + boxH - 2, boxW, 2, INK);
  fillRect(boxX, boxY, 2, boxH, INK);
  fillRect(boxX + boxW - 2, boxY, 2, boxH, INK);
  // circuit traces from box edges to the die
  hline(boxX + 8, boxX + 58, boxY + 118, GRAY, 2);
  hline(boxX + boxW - 58, boxX + boxW - 8, boxY + 118, GRAY, 2);
  hline(boxX + 8, boxX + 58, boxY + boxH - 118, GRAY, 2);
  hline(boxX + boxW - 58, boxX + boxW - 8, boxY + boxH - 118, GRAY, 2);
  // chip die
  const dieX = boxX + 58;
  const dieY = boxY + 44;
  const dieS = 140;
  fillRect(dieX, dieY, dieS, dieS, NAVY);
  // pins on all four sides
  for (let i = 0; i < 6; i++) {
    const p = dieY + 14 + i * 20;
    fillRect(dieX - 12, p, 12, 8, GOLD);
    fillRect(dieX + dieS, p, 12, 8, GOLD);
    const q = dieX + 14 + i * 20;
    fillRect(q, dieY - 12, 8, 12, GOLD);
    fillRect(q, dieY + dieS, 8, 12, GOLD);
  }
  // inner square + "3T" (3 trillion params)
  fillRect(dieX + 18, dieY + 18, dieS - 36, dieS - 36, [38, 74, 120]);
  drawTextCentered(boxX + boxW / 2, dieY + 52, "3T", 4, GOLD);
  // captions under the die
  drawTextCentered(boxX + boxW / 2, boxY + 200, "GLM-5.5: 3 TRILLION PARAMS", 1, INK);
  drawTextCentered(boxX + boxW / 2, boxY + 214, "KIMI K4: MID-2027", 1, INK);

  // ---- lead text, right ----
  const tx = 312;
  drawText(tx, 122, "TECHNOLOGY", 2, RED);
  drawText(tx, 150, LEAD_HEADLINE[0], 4, INK);
  drawText(tx, 198, LEAD_HEADLINE[1], 4, INK);
  drawText(tx, 256, LEAD_DECK[0], 2, INK);
  drawText(tx, 280, LEAD_DECK[1], 2, INK);
  drawText(tx, 304, LEAD_DECK[2], 2, INK);
  drawText(tx, 338, "REUTERS", 2, GRAY);

  hline(20, W - 20, 384, INK, 2);

  // ---- index ----
  drawTextCentered(W / 2, 396, "THE DAY IN BRIEF", 2, INK);
  hline(20, W - 20, 428, INK, 1);

  const rowY0 = 442;
  const pitch = 36;
  const colX = [28, 532];
  const cols = [INDEX_LEFT, INDEX_RIGHT];
  for (let c = 0; c < 2; c++) {
    for (let i = 0; i < cols[c].length; i++) {
      const y = rowY0 + i * pitch;
      fillRect(colX[c], y + 6, 8, 8, RED);
      drawText(colX[c] + 16, y, cols[c][i], 2, INK);
    }
  }

  hline(20, W - 20, 950, INK, 2);
  drawTextCentered(
    W / 2,
    964,
    "ALL STORIES FIRST REPORTED 26 NOVEMBER 2026 - REUTERS, AP, BBC",
    2,
    INK
  );
}

// ---------------------------------------------------------------------------
function main(): void {
  render();
  const png = encodePNG();
  const outDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";
  fs.mkdirSync(outDir, { recursive: true });
  const outPath = path.join(outDir, "entry.png");
  fs.writeFileSync(outPath, png);
  const sha = crypto.createHash("sha256").update(png).digest("hex");
  console.log(`wrote ${outPath} bytes=${png.length} sha256=${sha}`);
}

main();

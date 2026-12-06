// 像素風動物角色（48×48 高解析度）：10 種動物 × 4 種表情 × 14 樣配件
// renderAvatar({animal, head, face, neck, hand}, expr, sizePx) 回傳 SVG 字串
// expr: "normal" | "happy" | "sad" | "nervous"

const BW = 28, BH = 24;        // 基本座標：角色在左邊 24 格，右邊留給手上的東西
let S = 2;                      // 解析度倍率：2 = 56×48 個像素點
let W = BW * S, H = BH * S;
export function setResolution(k) { S = k; W = BW * S; H = BH * S; cache.clear(); }
const INK = "#23305a";          // 描邊
const PINK = "#ff9eb5", RED = "#e5566c", WHITE = "#ffffff", BLUE_TEAR = "#6cc6ff";

class Grid {
  constructor() { this.g = Array.from({ length: H }, () => Array(W).fill(null)); }
  setPx(X, Y, c) { if (X >= 0 && X < W && Y >= 0 && Y < H) this.g[Y][X] = c; }
  set(x, y, c) { for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) this.setPx(x * S + i, y * S + j, c); }
  get(X, Y) { return X >= 0 && X < W && Y >= 0 && Y < H ? this.g[Y][X] : null; }
  // 用基本座標畫橢圓，但在高解析度下逐點判斷，所以邊緣比較圓
  ell(cx, cy, rx, ry, c, yMax = 99) {
    for (let Y = 0; Y < H; Y++) for (let X = 0; X < W; X++) {
      const u = (X + 0.5) / S - 0.5, v = (Y + 0.5) / S - 0.5;
      if (v <= yMax + 0.5 && ((u - cx) / rx) ** 2 + ((v - cy) / ry) ** 2 <= 1) this.setPx(X, Y, c);
    }
  }
  rect(x, y, w, h, c) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, c); }
  pts(list, c) { for (const [x, y] of list) this.set(x, y, c); }
  mir(list, c) { for (const [x, y] of list) { this.set(x, y, c); this.set(23 - x, y, c); } }
  row(y, x1, x2, c) { for (let x = x1; x <= x2; x++) this.set(x, y, c); }
  dot(x, y, c) { this.setPx(Math.floor((x + 0.5) * S), Math.floor((y + 0.5) * S), c); } // 單一個高解析度小點
  poly(P, c) {
    for (let Y = 0; Y < H; Y++) for (let X = 0; X < W; X++) {
      const u = (X + 0.5) / S - 0.5, v = (Y + 0.5) / S - 0.5;
      let inside = false;
      for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
        const [xi, yi] = P[i], [xj, yj] = P[j];
        if ((yi > v) !== (yj > v) && u < ((xj - xi) * (v - yi)) / (yj - yi) + xi) inside = !inside;
      }
      if (inside) this.setPx(X, Y, c);
    }
  }
  mirPoly(P, c) { this.poly(P, c); this.poly(P.map(([x, y]) => [23 - x, y]), c); }
  // 用基本座標畫一條細線（粗細 t 個高解析度點）
  line(pts, c, t = 2) {
    for (let k = 0; k < pts.length - 1; k++) {
      const [x1, y1] = pts[k], [x2, y2] = pts[k + 1];
      const n = Math.ceil(Math.hypot(x2 - x1, y2 - y1) * S * 2) + 1;
      for (let i = 0; i <= n; i++) {
        const X = ((x1 + (x2 - x1) * (i / n)) + 0.5) * S, Y = ((y1 + (y2 - y1) * (i / n)) + 0.5) * S;
        for (let a = 0; a < t; a++) for (let b = 0; b < t; b++) this.setPx(Math.floor(X - t / 2 + a), Math.floor(Y - t / 2 + b), c);
      }
    }
  }
  // 陰影：在 base 顏色的區域裡，橢圓往左上偏移後沒蓋到的部分（右下月牙）塗成 shade
  shade(cx, cy, rx, ry, base, color, d = 1.1) {
    for (let Y = 0; Y < H; Y++) for (let X = 0; X < W; X++) {
      if (this.g[Y][X] !== base) continue;
      const u = (X + 0.5) / S - 0.5, v = (Y + 0.5) / S - 0.5;
      const inA = ((u - cx) / rx) ** 2 + ((v - cy) / ry) ** 2 <= 1;
      const inB = ((u - cx + d) / rx) ** 2 + ((v - cy + d) / ry) ** 2 <= 1;
      if (inA && !inB) this.setPx(X, Y, color);
    }
  }
  stamp(other, outline) {
    if (outline) {
      for (let Y = 0; Y < H; Y++) for (let X = 0; X < W; X++) {
        if (other.get(X, Y)) continue;
        if (other.get(X - 1, Y) || other.get(X + 1, Y) || other.get(X, Y - 1) || other.get(X, Y + 1)) this.setPx(X, Y, INK);
      }
    }
    for (let Y = 0; Y < H; Y++) for (let X = 0; X < W; X++) { const c = other.get(X, Y); if (c) this.setPx(X, Y, c); }
  }
}

// ---------- 動物 ----------
// 每隻動物：名稱、顏色、底圖（耳朵、花紋）、臉部參數
export const ANIMALS = {
  dog:     { name: "狗狗",   main: "#f5d6a3", light: "#fffaf0", dark: "#a86a3a" },
  cat:     { name: "貓咪",   main: "#ffcb52", light: "#fff2c8", dark: "#ee9a2e" },
  hamster: { name: "倉鼠",   main: "#fbf1e6", light: "#ffffff", dark: "#e7a865" },
  fox:     { name: "狐狸",   main: "#f58a32", light: "#fff4ea", dark: "#3b2a2a" },
  bear:    { name: "棕熊",   main: "#a8693c", light: "#e8c497", dark: "#5a3518" },
  panda:   { name: "熊貓",   main: "#ffffff", light: "#ffffff", dark: "#2b2d3a", eyeColor: "#ffffff" },
  pig:     { name: "小豬",   main: "#ffd6de", light: "#fff1f4", dark: "#ffadbd", my: 17.7, noNose: true },
  monkey:  { name: "猴子",   main: "#9a6538", light: "#f4cfa6", dark: "#6b4224" },
  koala:   { name: "無尾熊", main: "#a9adbd", light: "#e9eaf2", dark: "#4a4e60" },
  rabbit:  { name: "兔子",   main: "#f7f4f2", light: "#ffffff", dark: "#d9d2cf" },
};
// 舊版動物換成新的（之前選過的學生不會壞掉）
const RENAMED = { shiba: "dog", chick: "cat", penguin: "panda", frog: "cat" };
export const ANIMAL_IDS = Object.keys(ANIMALS);

function pointyEars(g, c, inner) {
  g.mirPoly([[3.4, 7.5], [5.4, 1.3], [10.8, 6.2]], c);
  if (inner) g.mirPoly([[5, 6.4], [5.8, 3.4], [8.8, 6.2]], inner);
}

function drawBase(a, id, hasHand) {
  const g = new Grid();
  // 耳朵等頭上的東西（在頭的後面）
  if (id === "cat") pointyEars(g, a.main, PINK);
  if (id === "bear") { g.ell(5, 6.3, 2.7, 2.7, a.main); g.ell(18, 6.3, 2.7, 2.7, a.main); g.ell(5, 6.5, 1.4, 1.4, a.light); g.ell(18, 6.5, 1.4, 1.4, a.light); }
  if (id === "pig") { g.mirPoly([[4.6, 8], [5.2, 3.6], [9.4, 6]], a.main); g.mirPoly([[5.6, 7], [5.9, 4.8], [8.2, 6.2]], a.dark); }
  if (id === "monkey") { g.ell(2.9, 12.6, 2, 2.1, a.main); g.ell(20.1, 12.6, 2, 2.1, a.main); g.ell(2.9, 12.6, 1.1, 1.2, a.light); g.ell(20.1, 12.6, 1.1, 1.2, a.light); }
  if (id === "fox") { pointyEars(g, a.main, a.light); g.mirPoly([[4.4, 4.3], [5.4, 1.3], [7.4, 3.2]], a.dark); }
  if (id === "rabbit") { g.rect(6, 0, 3, 8, a.main); g.rect(15, 0, 3, 8, a.main); g.rect(7, 1, 1, 6, PINK); g.rect(16, 1, 1, 6, PINK); }
  if (id === "panda") { g.ell(5.5, 6, 2.6, 2.6, a.dark); g.ell(17.5, 6, 2.6, 2.6, a.dark); }
  if (id === "hamster") { g.ell(5.5, 6.5, 2.2, 2.2, a.main); g.ell(17.5, 6.5, 2.2, 2.2, a.main); g.ell(5.5, 6.6, 1.2, 1.2, PINK); g.ell(17.5, 6.6, 1.2, 1.2, PINK); }
  if (id === "koala") { g.ell(4, 8, 3.8, 3.8, a.main); g.ell(19, 8, 3.8, 3.8, a.main); g.ell(4, 8.5, 2, 2, a.light); g.ell(19, 8.5, 2, 2, a.light); }
  if (id === "frog") { g.ell(7, 6.5, 2.8, 2.8, a.main); g.ell(16, 6.5, 2.8, 2.8, a.main); }
  if (id === "chick") g.pts([[11, 3], [12, 3], [11, 4], [12, 4], [10, 4], [13, 2]], a.dark);
  // 頭、身體
  g.ell(11.5, 12.5, 8.6, 7.2, a.main);
  g.ell(11.5, 22.6, 6.6, 3.6, a.main);
  if (hasHand) g.ell(19, 20, 1.6, 1.5, a.main);
  return g;
}

function drawMarkings(g, a, id) {
  if (id === "dog") { g.ell(11.5, 16.2, 4, 2.6, a.light); g.ell(15.6, 11.8, 2.2, 2.4, "#e9b67c"); }
  if (id === "bear") { g.ell(11.5, 16.1, 3.4, 2.5, a.light); }
  if (id === "pig") { g.ell(11.5, 15.5, 2.7, 1.9, a.dark); g.ell(10.6, 15.5, 0.5, 0.75, "#e0788f"); g.ell(12.4, 15.5, 0.5, 0.75, "#e0788f"); }
  if (id === "monkey") { g.ell(9, 12.7, 2.6, 2.9, a.light); g.ell(14, 12.7, 2.6, 2.9, a.light); g.ell(11.5, 16, 4.4, 2.8, a.light); g.mirPoly([[10, 6], [11.5, 4.2], [11.5, 6.6]], a.dark); }
  if (id === "shiba") { g.ell(11.5, 16, 4.2, 2.6, a.light); g.ell(6.5, 15, 2, 1.6, a.light); g.ell(16.5, 15, 2, 1.6, a.light); g.pts([[8, 10], [15, 10]], a.light); }
  if (id === "cat") { g.pts([[11, 6], [12, 6], [11, 7], [12, 7], [9, 7], [14, 7]], a.dark); g.ell(11.5, 16, 3, 2, a.light); }
  if (id === "fox") { g.ell(7, 16, 3.4, 2.6, a.light); g.ell(16, 16, 3.4, 2.6, a.light); g.ell(11.5, 17.5, 2.4, 1.6, a.light); }
  if (id === "hamster") { // 頭頂和眼睛周圍的橘色斑紋，中間一條白線
    g.ell(11.5, 7.6, 7, 2.8, a.dark); g.ell(7.4, 10.6, 3.5, 3.1, a.dark); g.ell(15.6, 10.6, 3.5, 3.1, a.dark);
    g.ell(11.5, 9.2, 0.95, 3.4, a.main);
    g.ell(11.5, 16, 5, 3, a.light);
  }
  if (id === "panda") { g.ell(8, 12.6, 2.1, 2.4, a.dark); g.ell(15, 12.6, 2.1, 2.4, a.dark); }
  if (id === "penguin") { g.ell(8.6, 13.2, 3.4, 4.3, a.light); g.ell(14.4, 13.2, 3.4, 4.3, a.light); g.ell(11.5, 16, 4.6, 3, a.light); }
  if (id === "frog") { g.ell(7, 6.5, 1.8, 1.8, WHITE); g.ell(16, 6.5, 1.8, 1.8, WHITE); g.ell(11.5, 16.8, 5, 2.5, a.light); }
  if (id === "koala") { g.ell(11.5, 14.5, 1.9, 2.4, a.dark); }
  if (id === "rabbit") { g.ell(11.5, 16, 3, 1.8, a.light); }
  if (id === "chick") { g.ell(11.5, 16.5, 3.5, 1.8, a.light); }
  // 肚子
  g.ell(11.5, 23.4, 3.6, 2.2, a.light);
  if (id !== "panda" && id !== "penguin") { g.ell(6.3, 15.2, 1.3, 0.75, "#ffb3c4"); g.ell(16.7, 15.2, 1.3, 0.75, "#ffb3c4"); }
}

const darken = (hex, f = 0.82) => "#" + [1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * f).toString(16).padStart(2, "0")).join("");
const lighten = (hex, f = 0.45) => "#" + [1, 3, 5].map((i) => { const v = parseInt(hex.slice(i, i + 2), 16); return Math.round(v + (255 - v) * f).toString(16).padStart(2, "0"); }).join("");

// 立體感：頭和身體右下角加陰影、左上角加一點亮光
function drawShading(g, a) {
  const sh = a.main === "#ffffff" || a.main === "#f7f4f2" ? "#e4e1ea" : darken(a.main);
  g.shade(11.5, 12.5, 8.6, 7.2, a.main, sh, 1.0);
  g.shade(11.5, 22.6, 6.6, 3.6, a.main, sh, 0.9);
  if (a.main !== "#ffffff" && a.main !== "#f7f4f2") {
    const hl = lighten(a.main, 0.35);
    for (const [x, y] of [[5.6, 9.2], [6.2, 8.6], [6.8, 8.2], [5.4, 9.8]]) g.dot(x, y, hl);
  }
}

function drawFace(g, a, id, expr, eyesOnly = false) {
  const E = a.eyeColor || INK;
  const frog = id === "frog";
  const ey = frog ? 6.6 : 12.6;
  const xs = frog ? [7, 16] : [8, 15];
  for (const [i, x] of xs.entries()) {
    const s = i === 0 ? 1 : -1;
    if (expr === "happy") {
      g.line([[x - 1.1, ey + 0.5], [x - 0.5, ey - 0.4], [x + 0.5, ey - 0.4], [x + 1.1, ey + 0.5]], E);
    } else if (expr === "sad") {
      g.line([[x - 1, ey + 0.2], [x + 1, ey + 0.2]], E);
      g.line([[x - s * 0.2, ey - 1.6], [x + s * 1.2, ey - 2.3]], E);           // 八字眉
    } else {
      const big = expr === "nervous" ? 1.25 : 1;
      g.ell(x, ey, 0.95 * big, 1.25 * big, E);
      g.dot(x - 0.3, ey - 0.5, E === INK ? WHITE : INK);                      // 眼睛反光
      if (expr === "nervous") g.dot(x + 0.3, ey + 0.4, E === INK ? WHITE : INK);
    }
  }
  if (expr === "sad") g.ell(frog ? 7 : 8, ey + 2.2, 0.55, 0.9, BLUE_TEAR);
  if (expr === "nervous") { g.ell(20.3, 8.6, 0.7, 1.1, BLUE_TEAR); g.dot(20.1, 8.1, WHITE); }
  if (eyesOnly) return;

  const my = a.my || 16.2;
  if (a.beak) {
    const B = "#ff9a3c";
    g.ell(11.5, my - 0.4, 1.7, 1.1, B);
    g.line([[10.2, my - 0.3], [12.8, my - 0.3]], darken(B, 0.8), 1);
    if (expr === "happy") g.ell(11.5, my + 0.9, 1.1, 0.8, RED);
    return;
  }
  if (id === "koala") g.ell(11.5, 14.6, 1.9, 2.3, a.dark);
  else if (id === "dog" || id === "bear") g.ell(11.5, my - 1.3, 1.3, 0.85, INK);
  else if (!a.noNose) g.ell(11.5, my - 1.2, 0.9, 0.6, id === "rabbit" || id === "cat" || id === "hamster" ? "#ff7a9a" : INK);
  const M = INK;
  if (expr === "happy") {
    g.ell(11.5, my + 0.7, 1.5, 1.2, RED, 99);
    g.line([[10, my], [13, my]], M);
    g.ell(11.5, my + 1.2, 0.7, 0.4, "#ff9eb5");
  } else if (expr === "sad") g.line([[10.2, my + 1], [11, my + 0.3], [12, my + 0.3], [12.8, my + 1]], M);
  else if (expr === "nervous") g.line([[10, my + 0.4], [10.8, my - 0.2], [11.5, my + 0.4], [12.2, my - 0.2], [13, my + 0.4]], M);
  else g.line([[10.1, my - 0.2], [10.8, my + 0.5], [11.5, my - 0.1], [12.2, my + 0.5], [12.9, my - 0.2]], M);
}

// ---------- 配件 ----------
export const SLOTS = [
  { id: "head", name: "頭飾" },
  { id: "face", name: "臉部" },
  { id: "neck", name: "脖子" },
  { id: "hand", name: "手持" },
];

export const ACCESSORIES = {
  cap:        { slot: "head", name: "棒球帽", outline: true },
  crown:      { slot: "head", name: "皇冠", outline: true },
  bow:        { slot: "head", name: "蝴蝶結", outline: true },
  beanie:     { slot: "head", name: "毛帽", outline: true },
  gradcap:    { slot: "head", name: "學士帽", outline: true },
  glasses:    { slot: "face", name: "眼鏡", outline: false },
  sunglasses: { slot: "face", name: "墨鏡", outline: false },
  bowtie:     { slot: "neck", name: "領結", outline: true },
  scarf:      { slot: "neck", name: "圍巾", outline: true },
  medal:      { slot: "neck", name: "金牌", outline: true },
  silverchain:{ slot: "neck", name: "銀項鍊", outline: true },
  goldchain:  { slot: "neck", name: "金項鍊", outline: true },
  pencil:     { slot: "hand", name: "鉛筆", outline: true },
  ruler:      { slot: "hand", name: "三角尺", outline: true },
  flag:       { slot: "hand", name: "小旗子", outline: true },
  sword:      { slot: "hand", name: "寶劍", outline: true },
};

const GOLD = "#ffcf33", GOLD_D = "#e0a100";

function drawAccessory(id, a) {
  const g = new Grid();
  const ey = 12.6;
  const circle = (cx, cy, r, n = 28) => Array.from({ length: n + 1 }, (_, i) => [cx + r * Math.cos((i / n) * 2 * Math.PI), cy + r * Math.sin((i / n) * 2 * Math.PI)]);
  switch (id) {
    case "cap": {
      const R = "#e63946", RD = "#b51f2b";
      g.ell(11.5, 7.6, 6.9, 4.8, R, 7.6);
      g.shade(11.5, 7.6, 6.9, 4.8, R, RD, 1.2);
      g.line([[11.5, 3], [11.5, 7.4]], RD, 1); g.line([[8.2, 3.8], [7, 7.4]], RD, 1); g.line([[14.8, 3.8], [16, 7.4]], RD, 1);
      g.ell(11.5, 2.9, 0.8, 0.55, RD);
      g.poly([[10.6, 7.3], [21.6, 7.3], [22.2, 8.8], [10.6, 9]], RD);
      g.line([[11, 8.2], [21.6, 8.1]], "#8f1520", 1);
      g.ell(9.2, 5.6, 1.1, 1.1, WHITE); g.ell(9.2, 5.6, 0.5, 0.5, "#ffd43b");
      g.dot(7.4, 4.6, "#ff8a93"); g.dot(7.9, 4.1, "#ff8a93");
      break;
    }
    case "crown":
      g.poly([[6.6, 7], [16.4, 7], [16.4, 4.2], [6.6, 4.2]], GOLD);
      g.poly([[6.6, 4.6], [6.6, 1.8], [9.4, 4.6]], GOLD); g.poly([[8.8, 4.6], [11.5, 0.9], [14.2, 4.6]], GOLD); g.poly([[13.6, 4.6], [16.4, 1.8], [16.4, 4.6]], GOLD);
      g.ell(6.6, 1.5, 0.65, 0.65, GOLD); g.ell(11.5, 0.6, 0.65, 0.65, GOLD); g.ell(16.4, 1.5, 0.65, 0.65, GOLD);
      g.poly([[6.6, 7], [16.4, 7], [16.4, 6.1], [6.6, 6.1]], GOLD_D);
      g.ell(11.5, 5.1, 0.95, 0.95, "#e63946"); g.dot(11.2, 4.8, "#ffb3b8");
      g.ell(8.4, 5.2, 0.65, 0.65, "#4dabf7"); g.ell(14.6, 5.2, 0.65, 0.65, "#4dabf7");
      g.line([[7.2, 4.4], [7.2, 2.6]], "#fff3bf", 1); g.line([[10.6, 3.8], [11.3, 2.4]], "#fff3bf", 1);
      break;
    case "bow": {
      const P = "#ff6fa5", PD = "#d6336c";
      g.ell(15.2, 5, 2.5, 2, P); g.ell(19.8, 5, 2.5, 2, P);
      g.line([[13.6, 4.2], [16.4, 5]], PD, 1); g.line([[13.7, 5.9], [16.4, 5.1]], PD, 1);
      g.line([[21.4, 4.2], [18.6, 5]], PD, 1); g.line([[21.3, 5.9], [18.6, 5.1]], PD, 1);
      g.ell(17.5, 5, 1.1, 1.2, PD);
      g.dot(14.4, 3.9, "#ffc9dd"); g.dot(19.2, 3.9, "#ffc9dd"); g.dot(17.2, 4.6, "#ff8fb8");
      break;
    }
    case "beanie": {
      const B = "#4dabf7", BD = "#1c7ed6";
      g.ell(11.5, 8.6, 7.9, 5.8, B, 8);
      g.shade(11.5, 8.6, 7.9, 5.8, B, "#339af0", 1.2);
      for (let x = 6; x <= 17; x += 1.8) for (let y = 4.4; y <= 7.4; y += 1.5) g.dot(x, y, "#a5d8ff");
      g.poly([[3.4, 7.6], [19.6, 7.6], [19.8, 9.8], [3.2, 9.8]], BD);
      for (let x = 4.2; x <= 19; x += 1.2) g.line([[x, 7.9], [x, 9.6]], "#4b9be8", 1);
      g.ell(11.5, 2.4, 2.1, 1.9, WHITE); g.shade(11.5, 2.4, 2.1, 1.9, WHITE, "#dee2e6", 0.8);
      break;
    }
    case "gradcap":
      g.poly([[2.4, 4.6], [11.5, 2], [20.6, 4.6], [11.5, 7.2]], "#2b2d42");
      g.line([[3.2, 4.6], [11.5, 2.5]], "#4a4e69", 1);
      g.poly([[7, 6], [16, 6], [16, 8.6], [7, 8.6]], "#3d405b");
      g.line([[11.5, 4.6], [18.8, 5.4], [19, 9]], GOLD, 1);
      g.ell(11.5, 4.6, 0.6, 0.45, GOLD); g.ell(19, 9.7, 0.75, 1.1, GOLD); g.dot(19, 10.6, GOLD_D);
      break;
    case "glasses": {
      const F = "#3a3f58";
      g.line(circle(8, ey, 2), F); g.line(circle(15, ey, 2), F);
      g.line([[10, ey - 0.3], [11.5, ey - 0.8], [13, ey - 0.3]], F);
      g.line([[6, ey - 0.6], [3.6, ey - 1.2]], F); g.line([[17, ey - 0.6], [19.4, ey - 1.2]], F);
      g.dot(7, ey - 1.1, "#ffffff"); g.dot(14, ey - 1.1, "#ffffff");
      break;
    }
    case "sunglasses": {
      const K = "#1b1b2f";
      g.ell(8, ey + 0.2, 2.4, 1.7, K); g.ell(15, ey + 0.2, 2.4, 1.7, K);
      g.line([[10, ey - 0.6], [13, ey - 0.6]], K);
      g.line([[5.8, ey - 0.6], [3.6, ey - 1.2]], K); g.line([[17.2, ey - 0.6], [19.4, ey - 1.2]], K);
      g.line([[6.6, ey - 0.4], [7.6, ey - 1]], "#8fa3c8", 1); g.line([[13.6, ey - 0.4], [14.6, ey - 1]], "#8fa3c8", 1);
      break;
    }
    case "bowtie": {
      const R = "#e63946", RD = "#a4161a";
      g.poly([[11.5, 19.7], [8.1, 18], [8.1, 21.4]], R); g.poly([[11.5, 19.7], [14.9, 18], [14.9, 21.4]], R);
      g.line([[9, 19.2], [10.6, 19.7]], RD, 1); g.line([[9, 20.3], [10.6, 19.8]], RD, 1);
      g.line([[14, 19.2], [12.4, 19.7]], RD, 1); g.line([[14, 20.3], [12.4, 19.8]], RD, 1);
      g.ell(11.5, 19.7, 1, 1.05, RD); g.dot(8.7, 18.6, "#ff8a93");
      break;
    }
    case "scarf": {
      const R = "#ff6b6b";
      g.poly([[4.4, 17.4], [18.6, 17.4], [19, 20.2], [4, 20.2]], R);
      g.poly([[13.8, 19.6], [17, 19.6], [17.6, 23.8], [14.2, 23.9]], R);
      for (let x = 5; x <= 18; x += 2.2) g.line([[x, 17.6], [x + 0.6, 20]], WHITE);
      g.line([[14.1, 21.3], [17.3, 21.2]], WHITE); g.line([[14.2, 22.7], [17.4, 22.6]], WHITE);
      g.line([[4.4, 19.9], [18.8, 19.9]], "#e03131", 1);
      break;
    }
    case "medal":
      g.poly([[8.2, 17.4], [9.8, 17.4], [11.8, 21], [10.6, 21.4]], "#339af0");
      g.poly([[14.8, 17.4], [13.2, 17.4], [11.2, 21], [12.4, 21.4]], "#1c7ed6");
      g.ell(11.5, 21.9, 2, 2, GOLD); g.ell(11.5, 21.9, 1.25, 1.25, GOLD_D); g.ell(11.5, 21.9, 0.7, 0.7, GOLD);
      g.dot(10.6, 21, "#fff3bf");
      break;
    case "silverchain":
    case "goldchain": {
      const silver = id === "silverchain";
      const M = silver ? "#dee2e6" : GOLD, MD = silver ? "#868e96" : GOLD_D, HL = silver ? "#ffffff" : "#fff3bf";
      // 一顆一顆的鍊珠，沿著脖子成弧形
      for (let i = 0; i <= 10; i++) {
        const x = 6.6 + i * 0.98, y = 17.9 + Math.sin((i / 10) * Math.PI) * 1.6;
        g.ell(x, y, 0.55, 0.55, i % 2 ? MD : M);
      }
      if (silver) { // 墜子：藍色水滴寶石
        g.ell(11.5, 21.2, 1.25, 1.55, "#4dabf7"); g.ell(11.5, 20.1, 0.7, 0.6, M);
        g.dot(11, 20.8, "#d0ebff");
      } else {      // 墜子：紅寶石愛心＋金框
        g.ell(10.8, 21, 1.05, 1, GOLD_D); g.ell(12.2, 21, 1.05, 1, GOLD_D); g.poly([[9.8, 21.3], [13.2, 21.3], [11.5, 23.1]], GOLD_D);
        g.ell(10.85, 21, 0.7, 0.65, "#e63946"); g.ell(12.15, 21, 0.7, 0.65, "#e63946"); g.poly([[10.2, 21.2], [12.8, 21.2], [11.5, 22.5]], "#e63946");
        g.dot(10.6, 20.7, "#ffb3b8");
      }
      for (const x of [7.5, 15.5]) g.dot(x, 18.6, HL);
      break;
    }
    case "pencil":
      g.line([[19.4, 20.4], [24.2, 12.6]], "#ffd43b", 5);
      g.line([[19.9, 20.6], [24.6, 13]], "#f59f00", 2);
      g.line([[24.2, 12.6], [25.1, 11.1]], "#f1c27d", 4); g.ell(25.3, 10.7, 0.45, 0.45, "#495057");
      g.line([[18.9, 21.2], [19.4, 20.4]], "#adb5bd", 5); g.line([[18.3, 22.1], [18.8, 21.3]], "#ff8fab", 5);
      break;
    case "ruler":
      g.poly([[19.2, 9.4], [19.2, 19.8], [26.8, 19.8]], "#a5d8ff");
      g.poly([[20.6, 13.6], [20.6, 18.5], [24.3, 18.5]], null);
      for (let x = 20; x <= 26; x += 1) g.line([[x, 19.8], [x, x % 2 ? 19.2 : 18.9]], "#1c7ed6", 1);
      g.line([[19.5, 10.2], [19.5, 19.4]], "#d0ebff", 1);
      break;
    case "sword":
      g.line([[20.2, 18.6], [25.8, 10]], "#ced4da", 4);
      g.line([[20.6, 18.6], [26, 10.4]], "#868e96", 1);
      g.line([[20, 18], [25.2, 10]], "#ffffff", 1);
      g.poly([[25.2, 9.2], [26.9, 8.6], [26.4, 10.4]], "#ced4da");
      g.line([[18.6, 17.6], [21.8, 20]], GOLD, 3); g.ell(18.5, 17.5, 0.55, 0.55, GOLD_D); g.ell(21.9, 20.1, 0.55, 0.55, GOLD_D);
      g.line([[19.6, 20.2], [18.6, 21.7]], "#8d5524", 3);
      g.ell(18.3, 22.1, 0.7, 0.7, GOLD); g.ell(20.3, 19.3, 0.45, 0.45, "#e63946");
      break;
    case "flag":
      g.line([[21.4, 6.8], [21.4, 21.8]], "#8d5524", 2);
      g.ell(21.4, 6.3, 0.65, 0.65, GOLD);
      g.poly([[21.8, 7], [27.2, 7.6], [26.6, 9.4], [27.2, 11.2], [21.8, 10.8]], GOLD);
      g.line([[21.9, 8.8], [26.6, 9.3]], "#ff6b6b", 2);
      g.ell(23.6, 8, 0.45, 0.45, WHITE);
      break;
  }
  return g;
}

// ---------- 組合與輸出 ----------
export const DEFAULT_AVATAR = { animal: "dog", head: null, face: null, neck: null, hand: null };

export function normalizeAvatar(av) {
  const a = { ...DEFAULT_AVATAR, ...(av || {}) };
  if (RENAMED[a.animal]) a.animal = RENAMED[a.animal];
  if (!ANIMALS[a.animal]) a.animal = "cat";
  for (const s of SLOTS) if (a[s.id] && ACCESSORIES[a[s.id]]?.slot !== s.id) a[s.id] = null;
  return a;
}

const cache = new Map();
export function renderAvatar(av, expr = "normal", size = 96, extraClass = "") {
  const A = normalizeAvatar(av);
  const key = JSON.stringify([A, expr, S]);
  let body = cache.get(key);
  if (!body) {
    const a = ANIMALS[A.animal];
    const g = new Grid();
    g.stamp(drawBase(a, A.animal, !!A.hand), true);
    drawShading(g, a);
    drawMarkings(g, a, A.animal);
    if (A.animal === "dog") {
      const ear = new Grid();
      ear.mirPoly([[6.6, 5.6], [3.4, 6.8], [2.4, 11.5], [3.3, 15], [5.2, 14.6], [6.8, 10]], a.dark);
      g.stamp(ear, true);
      g.mirPoly([[5.6, 7.2], [4.2, 8], [3.6, 11.2], [4.2, 13.2]], "#c4864f");
    }
    drawFace(g, a, A.animal, expr);
    for (const slot of ["neck", "face", "head", "hand"]) {
      const id = A[slot];
      if (!id) continue;
      g.stamp(drawAccessory(id, a), ACCESSORIES[id].outline);
      if (slot === "head" && A.animal === "frog") { // 青蛙的眼睛凸出在帽子上面
        const bump = new Grid(); bump.ell(7, 6.5, 2.8, 2.8, a.main); bump.ell(16, 6.5, 2.8, 2.8, a.main);
        g.stamp(bump, true);
        g.ell(7, 6.5, 1.8, 1.8, WHITE); g.ell(16, 6.5, 1.8, 1.8, WHITE);
        drawFace(g, a, "frog", expr, true);
      }
    }
    if (A.hand) { const hand = new Grid(); hand.ell(19, 20, 1.6, 1.5, a.main); g.stamp(hand, false); }
    // 每一列連續同色合併成一個 rect
    let rects = "";
    for (let y = 0; y < H; y++) {
      let x = 0;
      while (x < W) {
        const c = g.get(x, y);
        if (!c) { x++; continue; }
        let x2 = x; while (x2 + 1 < W && g.get(x2 + 1, y) === c) x2++;
        rects += `<rect x="${x}" y="${y}" width="${x2 - x + 1}" height="1" fill="${c}"/>`;
        x = x2 + 1;
      }
    }
    body = rects;
    cache.set(key, body);
  }
  const h = Math.round((size * BH) / BW);
  return `<svg class="avatar ${extraClass}" viewBox="0 0 ${W} ${H}" width="${size}" height="${h}" shape-rendering="crispEdges" aria-hidden="true">${body}</svg>`;
}

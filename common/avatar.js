// 像素風動物角色：10 種動物 × 4 種表情 × 14 樣配件
// renderAvatar({animal, head, face, neck, hand}, expr, sizePx) 回傳 SVG 字串
// expr: "normal" | "happy" | "sad" | "nervous"

const W = 28, H = 24;          // 畫布：角色在左邊 24 格，右邊留給手上的東西
const INK = "#23305a";          // 描邊
const PINK = "#ff9eb5", RED = "#e5566c", WHITE = "#ffffff", BLUE_TEAR = "#6cc6ff";

class Grid {
  constructor() { this.g = Array.from({ length: H }, () => Array(W).fill(null)); }
  set(x, y, c) { if (x >= 0 && x < W && y >= 0 && y < H) this.g[y][x] = c; }
  get(x, y) { return x >= 0 && x < W && y >= 0 && y < H ? this.g[y][x] : null; }
  ell(cx, cy, rx, ry, c, yMax = 99) {
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (y <= yMax && ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1) this.set(x, y, c);
    }
  }
  rect(x, y, w, h, c) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, c); }
  pts(list, c) { for (const [x, y] of list) this.set(x, y, c); }
  mir(list, c) { for (const [x, y] of list) { this.set(x, y, c); this.set(23 - x, y, c); } } // 左右對稱
  row(y, x1, x2, c) { for (let x = x1; x <= x2; x++) this.set(x, y, c); }
  // 把 other 疊上來；outline=true 時在 other 外圍畫一圈描邊
  stamp(other, outline) {
    if (outline) {
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        if (other.get(x, y)) continue;
        if (other.get(x - 1, y) || other.get(x + 1, y) || other.get(x, y - 1) || other.get(x, y + 1)) this.set(x, y, INK);
      }
    }
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const c = other.get(x, y); if (c) this.set(x, y, c); }
  }
}

// ---------- 動物 ----------
// 每隻動物：名稱、顏色、底圖（耳朵、花紋）、臉部參數
export const ANIMALS = {
  cat:     { name: "貓",     main: "#f6a84a", light: "#ffe2bd", dark: "#d9802a" },
  shiba:   { name: "柴犬",   main: "#e99a4f", light: "#fff4e3", dark: "#c77632" },
  rabbit:  { name: "兔子",   main: "#f7f4f2", light: "#ffffff", dark: "#d9d2cf" },
  chick:   { name: "小雞",   main: "#ffd84a", light: "#fff2a8", dark: "#e9b500", beak: true },
  penguin: { name: "企鵝",   main: "#3a4a78", light: "#ffffff", dark: "#28345a", beak: true },
  panda:   { name: "熊貓",   main: "#ffffff", light: "#ffffff", dark: "#2b2d3a", eyeColor: "#ffffff" },
  fox:     { name: "狐狸",   main: "#f27a2e", light: "#fff4ea", dark: "#3b2a2a" },
  hamster: { name: "倉鼠",   main: "#f3c48d", light: "#fff7ec", dark: "#d79a5c" },
  frog:    { name: "青蛙",   main: "#79c96b", light: "#d8f5c4", dark: "#4e9a43", ey: 6 },
  koala:   { name: "無尾熊", main: "#a9adbd", light: "#e9eaf2", dark: "#4a4e60" },
};
export const ANIMAL_IDS = Object.keys(ANIMALS);

function pointyEars(g, c, inner) {
  g.mir([[5, 2], [6, 2], [5, 3], [6, 3], [7, 3], [4, 4], [5, 4], [6, 4], [7, 4], [8, 4], [4, 5], [5, 5], [6, 5], [7, 5], [8, 5], [9, 5], [4, 6], [5, 6], [6, 6], [7, 6], [8, 6], [9, 6], [10, 6]], c);
  if (inner) g.mir([[6, 4], [5, 5], [6, 5], [7, 5]], inner);
}

function drawBase(a, id, hasHand) {
  const g = new Grid();
  // 耳朵等頭上的東西（在頭的後面）
  if (id === "cat" || id === "shiba") pointyEars(g, a.main, PINK);
  if (id === "fox") { pointyEars(g, a.main, a.light); g.mir([[5, 2], [6, 2], [5, 3], [6, 3], [7, 3]], a.dark); }
  if (id === "rabbit") { g.rect(6, 0, 3, 8, a.main); g.rect(15, 0, 3, 8, a.main); g.rect(7, 1, 1, 6, PINK); g.rect(16, 1, 1, 6, PINK); }
  if (id === "panda") { g.ell(5.5, 6, 2.6, 2.6, a.dark); g.ell(17.5, 6, 2.6, 2.6, a.dark); }
  if (id === "hamster") { g.ell(5.5, 6.5, 2.2, 2.2, a.main); g.ell(17.5, 6.5, 2.2, 2.2, a.main); g.pts([[5, 6], [18, 6]], PINK); }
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
  if (id === "shiba") { g.ell(11.5, 16, 4.2, 2.6, a.light); g.ell(6.5, 15, 2, 1.6, a.light); g.ell(16.5, 15, 2, 1.6, a.light); g.pts([[8, 10], [15, 10]], a.light); }
  if (id === "cat") { g.pts([[11, 6], [12, 6], [11, 7], [12, 7], [9, 7], [14, 7]], a.dark); g.ell(11.5, 16, 3, 2, a.light); }
  if (id === "fox") { g.ell(7, 16, 3.4, 2.6, a.light); g.ell(16, 16, 3.4, 2.6, a.light); g.ell(11.5, 17.5, 2.4, 1.6, a.light); }
  if (id === "hamster") { g.ell(11.5, 16, 5, 3, a.light); }
  if (id === "panda") { g.ell(8, 12.6, 2.1, 2.4, a.dark); g.ell(15, 12.6, 2.1, 2.4, a.dark); }
  if (id === "penguin") { g.ell(8.6, 13.2, 3.4, 4.3, a.light); g.ell(14.4, 13.2, 3.4, 4.3, a.light); g.ell(11.5, 16, 4.6, 3, a.light); }
  if (id === "frog") { g.ell(7, 6.5, 1.7, 1.7, WHITE); g.ell(16, 6.5, 1.7, 1.7, WHITE); g.ell(11.5, 16.5, 5, 2.5, a.light); }
  if (id === "koala") { g.ell(11.5, 14.5, 1.9, 2.4, a.dark); }
  if (id === "rabbit") { g.ell(11.5, 16, 3, 1.8, a.light); }
  if (id === "chick") { g.ell(11.5, 16.5, 3.5, 1.8, a.light); }
  // 肚子
  g.ell(11.5, 23.4, 3.6, 2.2, a.light);
}

function drawFace(g, a, id, expr, eyesOnly = false) {
  const E = a.eyeColor || INK;
  const ey = a.ey || 12, xL = 8, xR = 15;
  const eyes = (fn) => { fn(xL, 1); fn(xR, -1); };
  if (id === "frog") { // 青蛙眼睛在頭頂的凸起上
    if (expr === "happy") eyes((x) => g.pts([[x - 1, 7], [x, 6], [x + 1, 7]], E));
    else if (expr === "sad") eyes((x) => g.pts([[x - 1, 7], [x, 7], [x + 1, 7]], E));
    else if (expr === "nervous") eyes((x) => g.pts([[x, 6], [x, 7]], E));
    else eyes((x) => g.pts([[x, 6], [x, 7]], E));
    if (eyesOnly) return;
  } else if (expr === "happy") {
    eyes((x) => g.pts([[x - 1, ey + 1], [x, ey], [x + 1, ey + 1]], E));
  } else if (expr === "sad") {
    eyes((x, s) => { g.pts([[x - s, ey + 1], [x, ey + 1], [x + s, ey + 1]], E); });
    g.pts([[xL, ey + 2], [xL, ey + 3]], BLUE_TEAR);
  } else if (expr === "nervous") {
    eyes((x, s) => g.pts([[x, ey - 1], [x, ey], [x, ey + 1], [x - s, ey], [x - s, ey + 1]], E));
    g.pts([[20, 8], [20, 9], [19, 10], [20, 10], [21, 10]], BLUE_TEAR);
  } else {
    eyes((x) => g.pts([[x, ey], [x, ey + 1]], E));
  }
  // 嘴巴 / 鳥嘴
  const my = 16;
  if (a.beak) {
    const B = "#ff9a3c";
    g.pts([[11, my - 1], [12, my - 1], [11, my], [12, my]], B);
    if (expr === "happy") g.pts([[11, my + 1], [12, my + 1]], RED);
    if (expr === "sad") g.pts([[10, my], [13, my]], B);
    return;
  }
  if (id !== "koala") g.pts([[11, my - 1], [12, my - 1]], id === "rabbit" || id === "cat" || id === "hamster" ? PINK : INK); // 鼻子
  const M = id === "koala" ? [[10, my + 1], [13, my + 1]] : null;
  if (expr === "happy") { g.row(my, 10, 13, INK); g.pts([[11, my + 1], [12, my + 1]], RED); }
  else if (expr === "sad") g.pts([[10, my + 1], [11, my], [12, my], [13, my + 1]], INK);
  else if (expr === "nervous") g.pts([[10, my], [11, my + 1], [12, my], [13, my + 1]], INK);
  else g.pts(M || [[10, my], [11, my + 1], [12, my + 1], [13, my]], INK);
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
  blush:      { slot: "face", name: "腮紅", outline: false },
  bowtie:     { slot: "neck", name: "領結", outline: true },
  scarf:      { slot: "neck", name: "圍巾", outline: true },
  medal:      { slot: "neck", name: "金牌", outline: true },
  pencil:     { slot: "hand", name: "鉛筆", outline: true },
  ruler:      { slot: "hand", name: "三角尺", outline: true },
  flag:       { slot: "hand", name: "小旗子", outline: true },
};

const GOLD = "#ffcf33", GOLD_D = "#e0a100";

function drawAccessory(id, a) {
  const g = new Grid();
  const ey = a.ey || 12;
  switch (id) {
    case "cap":
      g.row(3, 9, 14, "#e63946"); g.row(4, 7, 16, "#e63946"); g.row(5, 6, 17, "#e63946"); g.row(6, 5, 18, "#e63946"); g.row(7, 5, 18, "#e63946");
      g.row(8, 12, 22, "#c1121f"); g.pts([[11, 5], [12, 5]], WHITE); break;
    case "crown":
      g.pts([[7, 2], [11, 1], [12, 1], [16, 2]], GOLD);
      g.row(3, 7, 8, GOLD); g.row(3, 10, 13, GOLD); g.row(3, 15, 16, GOLD);
      g.row(4, 7, 16, GOLD); g.row(5, 7, 16, GOLD_D); g.row(6, 7, 16, GOLD);
      g.pts([[11, 4], [12, 4]], "#e63946"); g.pts([[8, 5], [15, 5]], "#4fc3f7"); break;
    case "bow":
      g.ell(15.5, 5, 2.2, 1.7, "#ff6fa5"); g.ell(20, 5, 2.2, 1.7, "#ff6fa5"); g.pts([[17, 4], [17, 5], [18, 5], [18, 6]], "#d6336c"); g.pts([[15, 4], [20, 4]], "#ffb3cf"); break;
    case "beanie":
      g.ell(11.5, 8, 7.6, 5, "#4dabf7", 8); g.row(8, 4, 19, "#1c7ed6"); g.row(9, 4, 19, "#1c7ed6");
      for (let x = 6; x <= 17; x += 3) g.pts([[x, 5], [x, 6]], "#a5d8ff");
      g.ell(11.5, 2, 1.9, 1.7, WHITE); break;
    case "gradcap":
      g.row(4, 3, 20, "#2b2d42"); g.row(5, 3, 20, "#2b2d42"); g.row(3, 7, 16, "#2b2d42"); g.rect(7, 6, 10, 2, "#3d405b");
      g.pts([[11, 3], [12, 3]], GOLD); g.pts([[19, 6], [19, 7], [19, 8], [18, 9], [19, 9], [20, 9]], GOLD); break;
    case "glasses": {
      const F = "#3a3f58";
      for (const x of [8, 15]) { g.row(ey - 1, x - 1, x + 1, F); g.row(ey + 2, x - 1, x + 1, F); g.pts([[x - 2, ey], [x - 2, ey + 1], [x + 2, ey], [x + 2, ey + 1]], F); }
      g.row(ey, 11, 12, F); break;
    }
    case "sunglasses":
      g.rect(6, ey, 5, 2, "#1b1b2f"); g.rect(13, ey, 5, 2, "#1b1b2f"); g.row(ey, 11, 12, "#1b1b2f");
      g.pts([[7, ey], [14, ey]], "#8fa3c8"); break;
    case "blush": g.pts([[5, 15], [6, 15], [17, 15], [18, 15]], PINK); break;
    case "bowtie":
      g.pts([[8, 18], [9, 18], [14, 18], [15, 18]], "#e63946"); g.row(19, 8, 15, "#e63946"); g.pts([[8, 20], [9, 20], [14, 20], [15, 20]], "#e63946");
      g.pts([[11, 19], [12, 19]], "#a4161a"); break;
    case "scarf":
      g.rect(5, 18, 14, 2, "#ff6b6b"); for (let x = 6; x <= 17; x += 3) g.pts([[x, 18], [x, 19]], WHITE);
      g.rect(14, 20, 3, 3, "#ff6b6b"); g.row(21, 14, 16, WHITE); break;
    case "medal":
      g.pts([[8, 18], [9, 19], [10, 20], [15, 18], [14, 19], [13, 20]], "#339af0");
      g.ell(11.5, 21.5, 1.9, 1.7, GOLD); g.pts([[11, 21], [12, 21]], GOLD_D); break;
    case "pencil":
      g.pts([[24, 11], [25, 11]], PINK);
      for (let i = 0; i < 7; i++) g.pts([[24 - Math.floor(i / 1.4), 12 + i], [25 - Math.floor(i / 1.4), 12 + i]], "#ffd43b");
      g.pts([[19, 19], [20, 19], [19, 20]], "#f1c27d"); g.pts([[18, 21]], INK); break;
    case "ruler":
      for (let y = 10; y <= 19; y++) g.set(19, y, "#74c0fc");
      g.row(19, 19, 26, "#74c0fc");
      for (let i = 0; i <= 7; i++) g.set(19 + i, Math.round(10 + i * (9 / 7)), "#74c0fc");
      g.pts([[20, 18], [22, 18], [24, 18], [20, 16], [20, 14]], "#1c7ed6"); break;
    case "flag":
      for (let y = 7; y <= 21; y++) g.set(21, y, "#8d5524");
      g.rect(22, 7, 5, 4, GOLD); g.row(8, 22, 26, "#ff6b6b"); g.pts([[24, 9]], WHITE); break;
  }
  return g;
}

// ---------- 組合與輸出 ----------
export const DEFAULT_AVATAR = { animal: "cat", head: null, face: null, neck: null, hand: null };

export function normalizeAvatar(av) {
  const a = { ...DEFAULT_AVATAR, ...(av || {}) };
  if (!ANIMALS[a.animal]) a.animal = "cat";
  for (const s of SLOTS) if (a[s.id] && ACCESSORIES[a[s.id]]?.slot !== s.id) a[s.id] = null;
  return a;
}

const cache = new Map();
export function renderAvatar(av, expr = "normal", size = 96, extraClass = "") {
  const A = normalizeAvatar(av);
  const key = JSON.stringify([A, expr]);
  let body = cache.get(key);
  if (!body) {
    const a = ANIMALS[A.animal];
    const g = new Grid();
    g.stamp(drawBase(a, A.animal, !!A.hand), true);
    drawMarkings(g, a, A.animal);
    drawFace(g, a, A.animal, expr);
    for (const slot of ["neck", "face", "head", "hand"]) {
      const id = A[slot];
      if (!id) continue;
      g.stamp(drawAccessory(id, a), ACCESSORIES[id].outline);
      if (slot === "head" && A.animal === "frog") { // 青蛙的眼睛凸出在帽子上面
        const bump = new Grid(); bump.ell(7, 6.5, 2.8, 2.8, a.main); bump.ell(16, 6.5, 2.8, 2.8, a.main);
        g.stamp(bump, true);
        g.ell(7, 6.5, 1.7, 1.7, WHITE); g.ell(16, 6.5, 1.7, 1.7, WHITE);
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
  const h = Math.round((size * H) / W);
  return `<svg class="avatar ${extraClass}" viewBox="0 0 ${W} ${H}" width="${size}" height="${h}" shape-rendering="crispEdges" aria-hidden="true">${body}</svg>`;
}

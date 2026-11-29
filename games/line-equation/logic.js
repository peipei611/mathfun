// 直線方程式：出題、檢查答案、解法說明（純邏輯，不碰畫面）

// ---------- 小工具 ----------
export const rand = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
const randNZ = (a, b) => { let x; do { x = rand(a, b); } while (x === 0); return x; };
export const gcd = (a, b) => { a = Math.abs(a); b = Math.abs(b); while (b) [a, b] = [b, a % b]; return a; };
const pick = (arr) => arr[rand(0, arr.length - 1)];
const shuffle = (arr) => { for (let i = arr.length - 1; i > 0; i--) { const j = rand(0, i); [arr[i], arr[j]] = [arr[j], arr[i]]; } return arr; };

// 分數：{n, d}，已約分、d > 0
export function frac(n, d) {
  if (d === 0) throw new Error("分母為 0");
  if (d < 0) { n = -n; d = -d; }
  const g = gcd(n, d) || 1;
  return { n: n / g, d: d / g };
}
const NONE = { none: true }; // 不存在
const num = (n, d = 1) => frac(n, d);

// 答案轉成學生應輸入的字串，例如 "-1/2"、"3"、"不存在"
export function answerText(v) {
  if (v.none) return "不存在";
  return v.d === 1 ? String(v.n) : `${v.n}/${v.d}`;
}

// ---------- 顯示用 HTML ----------
const MINUS = "−";
export function fracHTML(v) {
  if (v.none) return "不存在";
  const sign = v.n < 0 ? MINUS : "";
  const n = Math.abs(v.n);
  if (v.d === 1) return sign + n;
  return `${sign}<span class="frac"><span>${n}</span><span>${v.d}</span></span>`;
}
const numStr = (k) => (k < 0 ? MINUS + Math.abs(k) : String(k));
const pointHTML = (x, y) => `(${numStr(x)}, ${numStr(y)})`;

// ax + by + c = 0 的顯示，例如 3x − y + 6 = 0、x − 4 = 0
export function equationHTML(a, b, c) {
  const terms = [];
  const add = (coef, v) => {
    if (coef === 0) return;
    const abs = Math.abs(coef);
    const body = v ? (abs === 1 ? v : abs + v) : String(abs);
    if (terms.length === 0) terms.push((coef < 0 ? MINUS : "") + body);
    else terms.push((coef < 0 ? ` ${MINUS} ` : " + ") + body);
  };
  add(a, "<i>x</i>"); add(b, "<i>y</i>"); add(c, "");
  return `<span class="math">${terms.join("")} = 0</span>`;
}

// ---------- 題型設定 ----------
export const TYPES = {
  1: { name: "已知兩點求斜率", time: 20, count: 3 },
  2: { name: "由一般式求斜率與截距", time: 40, count: 3 },
  3: { name: "由斜率與一點寫一般式", time: 50, count: 4 },
};

// 每題的結構：
// { type, key(去重用), promptHTML, blanks:[{label, answer}], intOnly, allowNone, explain:[HTML 每行] }

// ---------- 題型 1：兩點求斜率 ----------
function genType1(kind) {
  let x1, y1, x2, y2;
  if (kind === "horizontal") {
    x1 = rand(-10, 10); do { x2 = rand(-10, 10); } while (x2 === x1);
    y1 = y2 = rand(-10, 10);
  } else if (kind === "vertical") {
    y1 = rand(-10, 10); do { y2 = rand(-10, 10); } while (y2 === y1);
    x1 = x2 = rand(-10, 10);
  } else {
    x1 = rand(-10, 10); do { x2 = rand(-10, 10); } while (x2 === x1);
    y1 = rand(-10, 10); do { y2 = rand(-10, 10); } while (y2 === y1);
  }
  const dy = y2 - y1, dx = x2 - x1;
  const ans = dx === 0 ? NONE : num(dy, dx);
  const p = (k) => (k < 0 ? `(${numStr(k)})` : String(k));
  const explain = [
    `斜率 = (y₂ − y₁) ÷ (x₂ − x₁)`,
    `= (${numStr(y2)} − ${p(y1)}) ÷ (${numStr(x2)} − ${p(x1)}) = ${numStr(dy)} ÷ ${numStr(dx)}`,
    dx === 0 ? "分母為 0（兩點的 x 坐標相同，是鉛直線），所以斜率不存在"
      : dy === 0 ? "分子為 0（兩點的 y 坐標相同，是水平線），所以斜率 = 0"
      : `= ${fracHTML(ans)}（記得化成最簡分數）`,
  ];
  return {
    type: 1, key: `1:${x1},${y1},${x2},${y2}`,
    promptHTML: `求通過 <span class="math">${pointHTML(x1, y1)}</span> 與 <span class="math">${pointHTML(x2, y2)}</span> 兩點的直線斜率`,
    blanks: [{ label: "斜率", answer: ans }],
    intOnly: false, allowNone: true, explain,
  };
}

// ---------- 題型 2：一般式求斜率、x 截距、y 截距 ----------
function genType2(kind) {
  let a, b, c;
  for (;;) {
    if (kind === "horizontal") { a = 0; b = rand(1, 4); c = randNZ(-19, 19); }      // 不出 y = 0
    else if (kind === "vertical") { a = rand(1, 4); b = 0; c = randNZ(-19, 19); }   // 不出 x = 0
    else { a = rand(1, 4); b = randNZ(-4, 4); c = rand(-19, 19); }
    if (gcd(gcd(a, b), c) === 1) break; // 係數要約到最簡
  }
  const slope = b === 0 ? NONE : num(-a, b);
  const xInt = a === 0 ? NONE : num(-c, a);
  const yInt = b === 0 ? NONE : num(-c, b);
  const explain = [];
  if (b === 0) {
    explain.push(`沒有 y 項，是鉛直線 <span class="math"><i>x</i> = ${fracHTML(xInt)}</span>`);
    explain.push("鉛直線的斜率不存在；和 x 軸交於一點，所以 x 截距 = " + fracHTML(xInt) + "；和 y 軸不相交，所以 y 截距不存在");
  } else if (a === 0) {
    explain.push(`沒有 x 項，是水平線 <span class="math"><i>y</i> = ${fracHTML(yInt)}</span>`);
    explain.push("水平線的斜率 = 0；和 x 軸不相交，所以 x 截距不存在；y 截距 = " + fracHTML(yInt));
  } else {
    explain.push(`斜率 = −a ÷ b = ${fracHTML(slope)}`);
    explain.push(`x 截距：令 y = 0，得 ${equationHTML(a, 0, c)}，x = ${fracHTML(xInt)}`);
    explain.push(`y 截距：令 x = 0，得 ${equationHTML(0, b, c)}，y = ${fracHTML(yInt)}`);
  }
  return {
    type: 2, key: `2:${a},${b},${c}`,
    promptHTML: `已知直線 ${equationHTML(a, b, c)}，求斜率、x 截距、y 截距`,
    blanks: [
      { label: "斜率", answer: slope },
      { label: "x 截距", answer: xInt },
      { label: "y 截距", answer: yInt },
    ],
    intOnly: false, allowNone: true, explain,
  };
}

// ---------- 題型 3：斜率＋一點 → 一般式 a, b, c ----------
function genType3(kind) {
  let a, b, x0, y0, c;
  for (;;) {
    x0 = rand(-10, 10); y0 = rand(-10, 10);
    if (kind === "horizontal") { a = 0; b = 1; }
    else if (kind === "vertical") { a = 1; b = 0; }
    else { a = rand(1, 4); b = randNZ(-4, 4); if (gcd(a, b) !== 1) continue; }
    c = -(a * x0 + b * y0);
    if (Math.abs(c) <= 19) break;
  }
  const slope = b === 0 ? NONE : num(-a, b);
  const slopeText = slope.none ? "不存在" : fracHTML(slope);
  const shift = (v, k) => (k === 0 ? v : k < 0 ? `(${v} + ${-k})` : `(${v} ${MINUS} ${k})`);
  const explain = [];
  if (b === 0) {
    explain.push(`斜率不存在 → 鉛直線，通過 ${pointHTML(x0, y0)}，所以 <span class="math"><i>x</i> = ${numStr(x0)}</span>`);
  } else if (a === 0) {
    explain.push(`斜率 0 → 水平線，通過 ${pointHTML(x0, y0)}，所以 <span class="math"><i>y</i> = ${numStr(y0)}</span>`);
  } else {
    const lhs = shift("<i>y</i>", y0).replace(/^\((.*)\)$/, "$1");
    explain.push(`點斜式：<span class="math">${lhs} = ${slopeText} ${shift("<i>x</i>", x0)}</span>`);
    explain.push(`去分母、移項整理，並讓 a 為正、係數約到最簡`);
  }
  explain.push(`→ ${equationHTML(a, b, c)}，所以 a = ${numStr(a)}、b = ${numStr(b)}、c = ${numStr(c)}`);
  return {
    type: 3, key: `3:${a},${b},${x0},${y0}`,
    promptHTML: `斜率${slope.none ? "" : " "}${slopeText}，通過點 <span class="math">${pointHTML(x0, y0)}</span>，寫成一般式 <span class="math"><i>ax</i> + <i>by</i> + <i>c</i> = 0</span>`,
    blanks: [
      { label: "a", answer: num(a) },
      { label: "b", answer: num(b) },
      { label: "c", answer: num(c) },
    ],
    intOnly: true, allowNone: false, explain,
  };
}

const GEN = { 1: genType1, 2: genType2, 3: genType3 };

// 產生一回合 10 題：題型 1 三題、題型 2 三題、題型 3 四題，各含 1 題特殊題，依題型順序
export function generateRound() {
  const out = [];
  const seen = new Set();
  for (const t of [1, 2, 3]) {
    const kinds = shuffle([pick(["horizontal", "vertical"]), ...Array(TYPES[t].count - 1).fill("general")]);
    for (const k of kinds) {
      let q;
      do { q = GEN[t](k); } while (seen.has(q.key));
      seen.add(q.key);
      q.time = TYPES[t].time;
      out.push(q);
    }
  }
  return out;
}

// ---------- 檢查答案 ----------
// inputs: 每格的字串，"不存在" 或像 "-3/4" 的字串
// 回傳 {status:"hint", message} 或 {status:"done", correct, perBlank:[bool]}
export function parseInput(s) {
  if (s === "不存在") return NONE;
  const m = /^(-?)(\d+)(?:\/(-?)(\d+))?$/.exec(s);
  if (!m) return null;
  if (m[2].length > 1 && m[2][0] === "0") return null;
  if (m[4] !== undefined && m[4].length > 1 && m[4][0] === "0") return null;
  const n = parseInt(m[2], 10) * (m[1] ? -1 : 1);
  if (m[4] === undefined) return { n: n === 0 ? 0 : n, d: 1, raw: true };
  const d = parseInt(m[4], 10) * (m[3] ? -1 : 1);
  if (d === 0) return null;
  return { n, d, raw: false };
}

const isSimplest = (v) => v.none || v.raw || (v.d > 1 && gcd(v.n, v.d) === 1);
const same = (v, ans) => (v.none || ans.none ? !!v.none === !!ans.none : v.n * ans.d === ans.n * v.d);

export function checkAnswer(q, inputs) {
  if (inputs.some((s) => !s)) return { status: "hint", message: "還有格子沒填" };
  const vals = inputs.map(parseInput);
  if (vals.some((v) => v === null)) return { status: "hint", message: "格式不正確，請檢查負號或分數線的位置" };
  if (q.intOnly) {
    if (vals.some((v) => v.none || !v.raw)) return { status: "hint", message: "這題只能填整數" };
    const [a, b, c] = vals.map((v) => v.n);
    if ((a === 0 && b === 0) || gcd(gcd(a, b), c) !== 1 || a < 0 || (a === 0 && b <= 0)) {
      return { status: "hint", message: "請約到最簡，且 a 要是正數（a = 0 時 b 要是正數）" };
    }
  } else if (vals.some((v) => !isSimplest(v))) {
    return { status: "hint", message: "請化成最簡分數" };
  }
  const perBlank = vals.map((v, i) => same(v, q.blanks[i].answer));
  return { status: "done", correct: perBlank.every(Boolean), perBlank };
}

// 計分：全對才得分；100 + 100 × 剩餘時間 ÷ 時限
export function scoreFor(correct, usedSec, limitSec) {
  if (!correct) return 0;
  const remain = Math.max(0, limitSec - usedSec);
  return 100 + Math.round((100 * remain) / limitSec);
}

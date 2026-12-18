// 距離與不等式：出題、檢查答案（純邏輯，不碰畫面）
//
// 題型 1：點到直線的距離（數字鍵盤，可輸入根號、分數）
// 題型 2：兩平行線的距離（數字鍵盤）
// 題型 3：一個不等式 → 點選解所在的半平面＋選邊界實線／虛線
// 題型 4：聯立不等式 → 點選四個區域之一（有時還要選兩條邊界的實線／虛線）
// 題型 5：兩點在直線的同側或異側（兩個按鈕選一個）

// ---------- 小工具 ----------
export const rand = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
const randNZ = (a, b) => { let x; do { x = rand(a, b); } while (x === 0); return x; };
export const gcd = (a, b) => { a = Math.abs(a); b = Math.abs(b); while (b) [a, b] = [b, a % b]; return a; };
const pick = (arr) => arr[rand(0, arr.length - 1)];
const shuffle = (arr) => { for (let i = arr.length - 1; i > 0; i--) { const j = rand(0, i); [arr[i], arr[j]] = [arr[j], arr[i]]; } return arr; };
const MINUS = "−";

// ---------- 根號數：k√m / d（k ≥ 0、m 無平方因數、d > 0、k 與 d 互質） ----------
// 把 √n 化成 s√t
function sqrtSplit(n) {
  let s = 1, t = n;
  for (let f = 2; f * f <= t; f++) while (t % (f * f) === 0) { t /= f * f; s *= f; }
  return { s, t };
}
// N ÷ (D × √S) 化成最簡根號數（分母有理化）
export function radical(N, D, S) {
  N = Math.abs(N);
  if (N === 0) return { k: 0, m: 1, d: 1 };
  const { s, t } = sqrtSplit(S);          // √S = s√t
  // N / (D s √t) = N √t / (D s t)
  let k = N, d = D * s * t;
  const g = gcd(k, d);
  return { k: k / g, m: t, d: d / g };
}
// 學生要輸入的字串，例如 "3√5/5"、"√5"、"7/5"、"0"
export function radicalText(v) {
  if (v.k === 0) return "0";
  const top = v.m === 1 ? String(v.k) : (v.k === 1 ? "" : v.k) + "√" + v.m;
  return v.d === 1 ? top : `${top}/${v.d}`;
}
// 漂亮的 HTML
export function radicalHTML(v) {
  if (v.k === 0) return "0";
  const top = v.m === 1 ? String(v.k) : `${v.k === 1 ? "" : v.k}<span class="sqrt"><span class="rad">√</span><span class="in">${v.m}</span></span>`;
  return v.d === 1 ? top : `<span class="frac"><span>${top}</span><span>${v.d}</span></span>`;
}
// 學生正在輸入的字串轉成 HTML（可以是還沒打完的樣子）
export function inputHTML(s) {
  if (!s) return "";
  const part = (p) => {
    const i = p.indexOf("√");
    if (i < 0) return p;
    return `${p.slice(0, i)}<span class="sqrt"><span class="rad">√</span><span class="in">${p.slice(i + 1) || "&nbsp;"}</span></span>`;
  };
  const j = s.indexOf("/");
  if (j < 0) return part(s);
  return `<span class="frac"><span>${part(s.slice(0, j)) || "&nbsp;"}</span><span>${part(s.slice(j + 1)) || "&nbsp;"}</span></span>`;
}

// ---------- 顯示用 ----------
const numStr = (k) => (k < 0 ? MINUS + Math.abs(k) : String(k));
const pointHTML = (x, y) => `(${numStr(x)}, ${numStr(y)})`;
// ax + by + c，後面接 tail（例如 " = 0"、" < 0"）
export function exprHTML(a, b, c, tail = "", plain = false) {
  const X = plain ? "x" : "<i>x</i>", Y = plain ? "y" : "<i>y</i>";
  const terms = [];
  const add = (coef, v) => {
    if (coef === 0) return;
    const abs = Math.abs(coef);
    const body = v ? (abs === 1 ? v : abs + v) : String(abs);
    if (terms.length === 0) terms.push((coef < 0 ? MINUS : "") + body);
    else terms.push((coef < 0 ? ` ${MINUS} ` : " + ") + body);
  };
  add(a, X); add(b, Y); add(c, "");
  const s = terms.join("") + tail;
  return plain ? s : `<span class="math">${s}</span>`;
}

// ---------- 題型設定 ----------
// time 是正式挑戰的限時；題型 4 有兩種：只點區域 30 秒、區域＋邊界 40 秒
export const TYPES = {
  1: { name: "點到直線的距離", time: 40, count: 2 },
  2: { name: "兩平行線的距離", time: 40, count: 1 },
  3: { name: "不等式的解區域（半平面）", time: 15, count: 2 },
  4: { name: "聯立不等式的解區域", time: 30, timeBoth: 40, count: 3 },
  5: { name: "兩點在直線的同側或異側", time: 15, count: 2 },
};

// 每題的結構：
// 鍵盤題 { type, input:"keypad", key, promptHTML, promptText, answer:{k,m,d} }
// 點圖題 { type, input:"region", key, withStyle, lines:[{a,b,c,op}], regions:[{signs, poly}], answer, promptHTML, promptText }

// ---------- 題型 1：點到直線距離 ----------
function genType1() {
  let a, b, c;
  for (;;) {
    const r = Math.random();
    if (r < 0.12) { a = 0; b = randNZ(-5, 5); }        // 偶爾水平線
    else if (r < 0.24) { a = randNZ(-5, 5); b = 0; }   // 偶爾鉛直線
    else { a = randNZ(-5, 5); b = randNZ(-5, 5); }
    c = rand(-5, 5);
    if (gcd(gcd(a, b), c) === 1) break;                 // 係數約到最簡
  }
  const x0 = rand(-5, 5), y0 = rand(-5, 5);
  const N = a * x0 + b * y0 + c;                        // 有時剛好是 0（點在線上）
  return {
    type: 1, input: "keypad", key: `1:${a},${b},${c},${x0},${y0}`,
    promptHTML: `求點 <span class="math">${pointHTML(x0, y0)}</span> 到直線 ${exprHTML(a, b, c, " = 0")} 的距離`,
    promptText: `點 (${x0}, ${y0}) 到 ${exprHTML(a, b, c, " = 0", true)} 的距離`,
    answer: radical(N, 1, a * a + b * b),
  };
}

// ---------- 題型 2：兩平行線距離 ----------
// kind = "same"（x、y 係數相同）或 "scaled"（其中一條整條乘了 2 或 3 倍，除回去常數仍是整數）
function genType2(kind) {
  for (;;) {
    const A = randNZ(-5, 5), B = randNZ(-5, 5);        // 不出水平、鉛直線
    if (gcd(A, B) !== 1) continue;
    if (kind === "same") {
      const c1 = rand(-10, 10), c2 = rand(-10, 10);
      if (c1 === c2) continue;
      const L1 = [A, B, c1], L2 = [A, B, c2];
      return makeType2(L1, L2, radical(c1 - c2, 1, A * A + B * B));
    }
    const m = pick([2, 3]);
    const c1 = rand(-6, 6), c2 = rand(-8, 8);
    const C1 = m * c1;                                   // 放大那條：mA x + mB y + m c1 = 0，除回去常數還是整數
    if (c1 === c2 || Math.abs(C1) > 12) continue;        // 不能是同一條線
    if (Math.abs(m * A) > 10 || Math.abs(m * B) > 10) continue;
    if (gcd(gcd(A, B), c2) !== 1) continue;
    const big = [m * A, m * B, C1], small = [A, B, c2];
    const [L1, L2] = Math.random() < 0.5 ? [big, small] : [small, big];
    // 距離 = |C1 − m c2| ÷ (m √(A² + B²))
    return makeType2(L1, L2, radical(C1 - m * c2, m, A * A + B * B));
  }
}
function makeType2(L1, L2, answer) {
  return {
    type: 2, input: "keypad", key: `2:${L1}|${L2}`,
    promptHTML: `求兩平行線 ${exprHTML(...L1, " = 0")} 與 ${exprHTML(...L2, " = 0")} 的距離`,
    promptText: `${exprHTML(...L1, " = 0", true)} 與 ${exprHTML(...L2, " = 0", true)} 的距離`,
    answer,
  };
}

// ---------- 平面區域的幾何 ----------
export const VIEW = 10;                       // 畫面座標 −10 ～ 10
const SQUARE = [[-VIEW, -VIEW], [VIEW, -VIEW], [VIEW, VIEW], [-VIEW, VIEW]];
const OPS = ["<", "≤", ">", "≥"];
export const lineVal = (L, x, y) => L.a * x + L.b * y + L.c;
export const isSolid = (L) => L.op === "≤" || L.op === "≥";
const wantSign = (L) => (L.op === "<" || L.op === "≤" ? -1 : 1);

function randIneq() {
  for (;;) {
    const r = Math.random();
    let a, b;
    if (r < 0.15) { a = 0; b = randNZ(-8, 8); }          // 水平線
    else if (r < 0.30) { a = randNZ(-8, 8); b = 0; }     // 鉛直線
    else { a = randNZ(-8, 8); b = randNZ(-8, 8); }
    const c = rand(-8, 8);
    if (gcd(gcd(a, b), c) !== 1) continue;
    return { a, b, c, op: pick(OPS) };
  }
}
// 多邊形被半平面 s(ax+by+c) ≥ 0 截切
function clip(poly, L, s) {
  const out = [];
  for (let i = 0; i < poly.length; i++) {
    const P = poly[i], Q = poly[(i + 1) % poly.length];
    const vp = s * lineVal(L, P[0], P[1]), vq = s * lineVal(L, Q[0], Q[1]);
    if (vp >= 0) out.push(P);
    if ((vp >= 0) !== (vq >= 0)) { const t = vp / (vp - vq); out.push([P[0] + t * (Q[0] - P[0]), P[1] + t * (Q[1] - P[1])]); }
  }
  return out;
}
const area = (p) => Math.abs(p.reduce((s, P, i) => { const Q = p[(i + 1) % p.length]; return s + P[0] * Q[1] - Q[0] * P[1]; }, 0)) / 2;

// 把平面切成區域；signs 是每條線的正負號
function buildRegions(lines) {
  let list = [{ signs: [], poly: SQUARE }];
  for (const L of lines) {
    const next = [];
    for (const r of list) for (const s of [1, -1]) next.push({ signs: [...r.signs, s], poly: clip(r.poly, L, s) });
    list = next;
  }
  return list;
}

// 點到的座標在哪一個區域
export function regionIndexAt(q, x, y) {
  const signs = q.lines.map((L) => (lineVal(L, x, y) >= 0 ? 1 : -1));
  return q.regions.findIndex((r) => r.signs.every((s, i) => s === signs[i]));
}

// 區域的文字描述（給老師後台看）
export function regionText(q, i) {
  if (i < 0) return "（未選）";
  return q.regions[i].signs.map((s, j) => exprHTML(q.lines[j].a, q.lines[j].b, q.lines[j].c, s > 0 ? " > 0" : " < 0", true)).join(" 且 ") + " 的區域";
}
export function stylesText(q, styles) {
  return q.lines.map((L, i) => `${q.lines.length > 1 ? (i ? "L₂" : "L₁") : "邊界"}${styles[i] === "solid" ? "實線" : styles[i] === "dash" ? "虛線" : "未選"}`).join("、");
}
const ineqHTML = (L) => exprHTML(L.a, L.b, L.c, ` ${L.op} 0`);
const ineqText = (L) => exprHTML(L.a, L.b, L.c, ` ${L.op} 0`, true);

// ---------- 題型 3：一個不等式 → 半平面 ----------
function genType3() {
  for (;;) {
    const L = randIneq();
    const dist = Math.abs(L.c) / Math.hypot(L.a, L.b);
    if (dist > 6) continue;                              // 直線要通過畫面中間附近
    const regions = buildRegions([L]);
    if (regions.some((r) => r.poly.length < 3 || area(r.poly) < 70)) continue;
    const answer = regions.findIndex((r) => r.signs[0] === wantSign(L));
    return {
      type: 3, input: "region", withStyle: true, key: `3:${L.a},${L.b},${L.c},${L.op}`,
      lines: [L], regions, answer,
      promptHTML: `點出 ${ineqHTML(L)} 的解所在的半平面，並選出邊界要畫實線還是虛線`,
      promptText: ineqText(L),
    };
  }
}

// ---------- 題型 4：聯立不等式 → 四個區域之一 ----------
function genType4(withStyle) {
  for (;;) {
    const L1 = randIneq(), L2 = randIneq();
    const det = L1.a * L2.b - L2.a * L1.b;
    if (det === 0) continue;                                       // 不要平行
    const x0 = (L1.b * L2.c - L2.b * L1.c) / det, y0 = (L2.a * L1.c - L1.a * L2.c) / det;
    if (Math.abs(x0) > 5.5 || Math.abs(y0) > 5.5) continue;        // 交點在畫面中間附近
    const cos = Math.abs(L1.a * L2.a + L1.b * L2.b) / Math.hypot(L1.a, L1.b) / Math.hypot(L2.a, L2.b);
    if (cos > Math.cos((28 * Math.PI) / 180)) continue;            // 夾角不要太小
    const regions = buildRegions([L1, L2]);
    if (regions.some((r) => r.poly.length < 3 || area(r.poly) < 30)) continue;  // 每塊都夠大
    const answer = regions.findIndex((r) => r.signs[0] === wantSign(L1) && r.signs[1] === wantSign(L2));
    return {
      type: 4, input: "region", withStyle, key: `4:${L1.a},${L1.b},${L1.c},${L2.a},${L2.b},${L2.c}`,
      lines: [L1, L2], regions, answer,
      promptHTML: withStyle ? "點出聯立不等式的解所在的區域，並選出 L₁、L₂ 各要畫實線還是虛線" : "點出聯立不等式的解所在的區域",
      systemHTML: [ineqHTML(L1), ineqHTML(L2)],
      promptText: `{ ${ineqText(L1)}，${ineqText(L2)} }`,
    };
  }
}

// ---------- 題型 5：兩點在直線的同側或異側 ----------
// 直線寫法隨機：一般式 ax+by+c=0、常數移到右邊 ax+by=k、移項 ax=by+k、斜截式 y=mx+k
// 陷阱：常數在等號右邊的題目，大多出成「忘了移常數就會判斷錯」
const sideTerm = (terms) => {           // [[coef, "x"|"y"|""], ...] → 字串（係數 0 的略過）
  const parts = [];
  for (const [k, v] of terms) {
    if (k === 0) continue;
    const abs = Math.abs(k);
    const body = v ? (abs === 1 ? `<i>${v}</i>` : abs + `<i>${v}</i>`) : String(abs);
    parts.push(parts.length === 0 ? (k < 0 ? MINUS : "") + body : (k < 0 ? ` ${MINUS} ` : " + ") + body);
  }
  return parts.length ? parts.join("") : "0";
};
function genType5() {
  for (;;) {
    const form = pick(["std", "std", "rhs", "move", "slope", "slope"]);
    let a, b, c, text;                    // 直線：ax + by + c = 0
    if (form === "slope") {
      const m = randNZ(-4, 4), k = randNZ(-5, 5);
      a = m; b = -1; c = k;
      text = `<i>y</i> = ${sideTerm([[m, "x"], [k, ""]])}`;
    } else {
      a = rand(-5, 5); b = rand(-5, 5); c = rand(-6, 6);
      if (a === 0 && b === 0) continue;
      if (gcd(gcd(a, b), c) !== 1) continue;
      if (a < 0 || (a === 0 && b < 0)) { a = -a; b = -b; c = -c; }   // 首項係數為正，比較自然
      const useY = Math.random() < 0.5;
      if (form === "move" && useY && b < 0) { a = -a; b = -b; c = -c; }
      if (form === "std") text = `${sideTerm([[a, "x"], [b, "y"], [c, ""]])} = 0`;
      else if (form === "rhs") { if (c === 0) continue; text = `${sideTerm([[a, "x"], [b, "y"]])} = ${numStr(-c)}`; }
      else { // move：ax = −by − c（或 by = −ax − c）
        if (c === 0 || a === 0 || b === 0) continue;
        text = !useY ? `${sideTerm([[a, "x"]])} = ${sideTerm([[-b, "y"], [-c, ""]])}` : `${sideTerm([[b, "y"]])} = ${sideTerm([[-a, "x"], [-c, ""]])}`;
      }
    }
    const want = Math.random() < 0.5 ? "same" : "opposite";
    let A, B, ok = false;
    for (let t = 0; t < 200 && !ok; t++) {
      A = [rand(-5, 5), rand(-5, 5)]; B = [rand(-5, 5), rand(-5, 5)];
      if (A[0] === B[0] && A[1] === B[1]) continue;
      const vA = a * A[0] + b * A[1] + c, vB = a * B[0] + b * B[1] + c;
      if (vA === 0 || vB === 0) continue;                         // 避開點在直線上
      if ((vA * vB > 0 ? "same" : "opposite") !== want) continue;
      // 常數不在左邊的寫法：盡量出成「忽略常數就會判斷錯」的陷阱
      if (form !== "std" && c !== 0 && Math.random() < 0.7) {
        const nA = a * A[0] + b * A[1], nB = a * B[0] + b * B[1];
        const naive = nA * nB > 0 ? "same" : nA * nB < 0 ? "opposite" : null;
        if (naive === want) continue;
      }
      ok = true;
    }
    if (!ok) continue;
    return {
      type: 5, input: "choice", key: `5:${a},${b},${c},${A},${B}`,
      choices: [["same", "同側"], ["opposite", "異側"]],
      promptHTML: `<span class="math">A${pointHTML(...A)}</span>、<span class="math">B${pointHTML(...B)}</span> 在直線 <span class="math">L：${text}</span> 的同側還是異側？`,
      promptText: `A(${A}), B(${B}) 對 L：${text.replace(/<\/?i>/g, "")}`,
      answer: want,
      line: { a, b, c },
    };
  }
}

// ---------- 一回合 10 題，依題型順序 ----------
// 題型 1 兩題、題型 2 一題（隨機係數相同或乘倍）、題型 3 兩題、
// 題型 4 三題（1 題只點區域、2 題區域＋邊界，順序隨機）、題型 5 兩題
export function generateRound() {
  const plan = [
    [1, null], [1, null],
    [2, pick(["same", "scaled"])],
    [3, null], [3, null],
    ...shuffle([[4, false], [4, true], [4, true]]),
    [5, null], [5, null],
  ];
  const seen = new Set(), out = [];
  for (const [t, kind] of plan) {
    let q;
    do {
      q = t === 1 ? genType1() : t === 2 ? genType2(kind) : t === 3 ? genType3() : t === 4 ? genType4(kind) : genType5();
    } while (seen.has(q.key));
    seen.add(q.key);
    q.time = t === 4 && q.withStyle ? TYPES[4].timeBoth : TYPES[t].time;
    out.push(q);
  }
  return out;
}

// ---------- 檢查鍵盤題答案 ----------
// 可接受：整數、分數、k√m、√m、k√m/d、√m/d
// 回傳 {status:"hint", message} 或 {status:"done", correct}
export function parseRadical(s) {
  if (/^\d*√?\d*\/√/.test(s)) return { err: "分母不能有根號，請有理化" };
  const m = /^(\d*)(√(\d+))?(\/(\d+))?$/.exec(s);
  if (!m || (!m[1] && !m[2])) return null;
  const lead0 = (x) => x && x.length > 1 && x[0] === "0";
  if (lead0(m[1]) || lead0(m[3]) || lead0(m[5])) return null;
  const k = m[1] === "" ? 1 : parseInt(m[1], 10);
  const r = m[3] ? parseInt(m[3], 10) : 1;
  const d = m[5] ? parseInt(m[5], 10) : 1;
  if (d === 0) return null;
  if (m[2] && r === 0) return null;
  // 是否最簡
  let simplest = true;
  if (m[2] && (r === 1 || sqrtSplit(r).s !== 1)) simplest = false;   // √1、√12 這種
  if (m[5] && (d === 1 || gcd(k, d) !== 1)) simplest = false;        // /1、6/4 這種
  if (k === 0 && (m[2] || m[5])) simplest = false;                   // 0√5、0/3
  return { k, r, d, simplest };
}
export function checkAnswer(q, s) {
  if (!s) return { status: "hint", message: "還沒填答案" };
  const v = parseRadical(s);
  if (v === null) return { status: "hint", message: "格式不正確，請檢查根號或分數線的位置" };
  if (v.err) return { status: "hint", message: v.err };
  const a = q.answer;
  // 比較 (k√r/d)² 和 (a.k√a.m/a.d)²
  const same = v.k * v.k * v.r * a.d * a.d === a.k * a.k * a.m * v.d * v.d;
  if (same && !v.simplest) return { status: "hint", message: "還沒化簡：根號內要化到最簡、分數要約分" };
  return { status: "done", correct: same };
}

// 點圖題：區域對、（有的話）邊界實線虛線也都要對
export function checkRegion(q, chosen, styles) {
  const regionOk = chosen === q.answer;
  const styleOk = !q.withStyle || q.lines.every((L, i) => styles[i] === (isSolid(L) ? "solid" : "dash"));
  return { correct: regionOk && styleOk, regionOk, styleOk };
}

// 選擇題（題型 5）
export const choiceLabel = (q, v) => q.choices.find((c) => c[0] === v)?.[1] ?? "（未作答）";
export const checkChoice = (q, v) => ({ correct: v === q.answer });

// 計分：全對才得分；100 + 100 × 剩餘時間 ÷ 時限
export function scoreFor(correct, usedSec, limitSec) {
  if (!correct) return 0;
  const remain = Math.max(0, limitSec - usedSec);
  return 100 + Math.round((100 * remain) / limitSec);
}

// ---------- 雙人對戰：一場 5 題 ----------
// 題型 1～5 各一題，依題型順序。
// 題型 2 隨機「係數相同」或「乘倍」；題型 4 隨機「只點區域」或「區域＋邊界」。
export const BATTLE_COUNT = 5;
export function generateBattleRound() {
  const types = [1, 2, 3, 4, 5];
  const seen = new Set(), out = [];
  for (const t of types) {
    let q;
    do {
      q = t === 1 ? genType1() : t === 2 ? genType2(pick(["same", "scaled"])) : t === 3 ? genType3() : t === 4 ? genType4(Math.random() < 0.5) : genType5();
    } while (seen.has(q.key));
    seen.add(q.key);
    q.time = t === 4 && q.withStyle ? TYPES[4].timeBoth : TYPES[t].time;
    out.push(q);
  }
  return out;
}

// 對戰勝負：先比答對題數，再比總時間（相差 3 秒內平手）；兩人都 0 題答對算平手
// a、b 為 {correct, time}；回傳 1（a 勝）、-1（b 勝）、0（平手）
export function battleOutcome(a, b) {
  if (a.correct === 0 && b.correct === 0) return 0;
  if (a.correct !== b.correct) return a.correct > b.correct ? 1 : -1;
  if (Math.abs(a.time - b.time) <= 3) return 0;
  return a.time < b.time ? 1 : -1;
}

// 圓與直線：出題、檢查答案、計分、解法（純邏輯，不碰畫面）
//
// 題型 1：標準式求圓心與半徑（數字鍵盤，三格，半徑可輸入根號）
// 題型 2：判斷方程式的圖形（圓／一點／圖形不存在）
// 題型 3：點與圓的位置（圓外／圓上／圓內）
// 題型 4：直線與圓的關係（交兩點／相切／不相交）

// ---------- 小工具 ----------
export const rand = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
export const gcd = (a, b) => { a = Math.abs(a); b = Math.abs(b); while (b) [a, b] = [b, a % b]; return a; };
const pick = (arr) => arr[rand(0, arr.length - 1)];
const shuffle = (arr) => { arr = arr.slice(); for (let i = arr.length - 1; i > 0; i--) { const j = rand(0, i); [arr[i], arr[j]] = [arr[j], arr[i]]; } return arr; };
const M = "−";

// ---------- 顯示用 ----------
const num = (n) => (n < 0 ? M + -n : String(n));
const paren = (n) => (n < 0 ? `(${M}${-n})` : String(n));
const pt = (x, y) => `(${num(x)}, ${num(y)})`;
const italic = (s) => s.replace(/x/g, "<i>x</i>").replace(/y/g, "<i>y</i>");
const math = (s) => `<span class="math">${s}</span>`;
const cmp = (a, b) => (a > b ? "&gt;" : a < b ? "&lt;" : "=");
// 把一串 [係數, 文字] 接成 3x − 4y + 5（係數 0 的略過）
function joinTerms(list, start = "") {
  let s = start;
  for (const [c, v] of list) {
    if (!c) continue;
    const a = Math.abs(c);
    const body = v === "" ? String(a) : a === 1 ? v : a + v;
    s += s === "" ? (c < 0 ? M : "") + body : (c < 0 ? ` ${M} ` : " + ") + body;
  }
  return s;
}
const lineEq = (a, b, c) => italic(joinTerms([[a, "x"], [b, "y"], [c, ""]]) + " = 0");
const sqTerm = (v, h) => (h === 0 ? v + "²" : `(${v} ${h > 0 ? M : "+"} ${Math.abs(h)})²`);
const stdEq = (h, k, r2) => italic(`${sqTerm("x", h)} + ${sqTerm("y", k)} = ${num(r2)}`);
const genEq = (D, E, F) => italic(joinTerms([[D, "x"], [E, "y"], [F, ""]], "x² + y²") + " = 0");

// √n 化成 s√t
function sqrtSplit(n) {
  let s = 1, t = n;
  for (let f = 2; f * f <= t; f++) while (t % (f * f) === 0) { t /= f * f; s *= f; }
  return { s, t };
}
export function rootText(n) {
  const { s, t } = sqrtSplit(n);
  return t === 1 ? String(s) : (s === 1 ? "" : s) + "√" + t;
}
// 輸入中的字串（例如 "-3"、"2√5"）轉成 HTML
export function inputHTML(s) {
  if (!s) return "";
  const i = s.indexOf("√");
  if (i < 0) return s.replace(/-/g, M);
  return `${s.slice(0, i)}<span class="sqrt"><span class="rad">√</span><span class="in">${s.slice(i + 1) || "&nbsp;"}</span></span>`;
}
const rootHTML = (n) => inputHTML(rootText(n));
const fracText = (p, q) => { const g = gcd(p, q) || 1; return q / g === 1 ? String(p / g) : `${p / g}/${q / g}`; };

// ---------- 題型設定 ----------
export const TYPES = {
  1: { name: "標準式求圓心與半徑", time: 25, count: 2 },
  2: { name: "判斷方程式的圖形", time: 40, count: 2 },
  3: { name: "點與圓的位置", time: 40, count: 3 },
  4: { name: "直線與圓的關係", time: 60, count: 3 },
};

// 每題的結構（都是純資料，對戰時要存成 JSON）：
// 鍵盤題 { type, input:"keypad", key, time, promptHTML, promptText, answer:{h,k,r2}, explain:[...] }
// 選擇題 { type, input:"choice", key, time, promptHTML, promptText, choices:[...], answer:索引, explain:[...] }
function make(type, ask, eqs, rest) {
  const body = eqs.map(([tag, e]) => `<div>${tag ? `<span class="eq-tag">${tag}：</span>` : ""}${math(e)}</div>`).join("");
  const strip = (s) => s.replace(/<[^>]+>/g, "");
  return {
    type, time: TYPES[type].time, key: `${type}:${ask}${eqs.map((e) => strip(e[1])).join("|")}`,
    promptHTML: `${ask}<div class="eqbox">${body}</div>`,
    promptText: `${strip(ask)} ${eqs.map(([t, e]) => (t ? t + "：" : "") + strip(e)).join("；")}`,
    ...rest,
  };
}

// ---------- 題型 1 ----------
const SURDS = [];
for (let n = 2; n <= 100; n++) if (sqrtSplit(n).t !== 1 && sqrtSplit(n).t <= 15) SURDS.push(n);
function gen1(kind) {                       // "int" 半徑整數、"surd" 半徑含根號
  const h = rand(-10, 10), k = rand(-10, 10);
  const r2 = kind === "int" ? rand(1, 10) ** 2 : pick(SURDS);
  const { s, t } = sqrtSplit(r2);
  const r = t === 1 || s === 1 ? rootHTML(r2) : `√${r2} = ${rootHTML(r2)}`;
  return make(1, "寫出圓的圓心座標與半徑", [["", stdEq(h, k, r2)]], {
    input: "keypad", answer: { h, k, r2 },
    explain: [
      `對照標準式 ${math("(<i>x</i> − <i>h</i>)² + (<i>y</i> − <i>k</i>)² = <i>r</i>²")}`,
      `圓心 ${math(pt(h, k))}`,
      `${math(`<i>r</i>² = ${r2}`)}，所以 ${math(`<i>r</i> = ${r}`)}`,
    ],
  });
}

// ---------- 題型 2 ----------
const NAMES2 = ["圓", "一點", "圖形不存在"];
function gen2(kind) {                       // 0 圓、1 一點、2 不存在
  let h, k;
  do { h = rand(-5, 5); k = rand(-5, 5); } while (h === 0 && k === 0);
  const R = kind === 0 ? rand(1, 30) : kind === 1 ? 0 : -rand(1, 20);
  const F = h * h + k * k - R;
  const calc = joinTerms([[-F, ""]], `${h * h} + ${k * k}`);
  const end = R > 0 ? `右邊 &gt; 0 → <b>圓</b>（圓心 ${math(pt(h, k))}、半徑 ${math(rootHTML(R))}）`
    : R === 0 ? `右邊 = 0 → <b>一點</b> ${math(pt(h, k))}`
    : "右邊 &lt; 0 → 平方和不會是負的，<b>圖形不存在</b>";
  return make(2, "判斷這個方程式的圖形", [["", genEq(-2 * h, -2 * k, F)]], {
    input: "choice", choices: NAMES2, answer: kind,
    explain: [`配方：${math(stdEq(h, k, R))}`, `（右邊 = ${math(`${calc} = ${num(R)}`)}）`, end],
  });
}

// ---------- 題型 3 ----------
const NAMES3 = ["點在圓外", "點在圓上", "點在圓內"];
const RULE3 = '<span class="muted small">左式 &gt; 右式：圓外；左式 = 右式：圓上；左式 &lt; 右式：圓內</span>';
function gen3(kind, form) {                 // kind 0 外、1 上、2 內；form "std" 標準式、"gen" 一般式
  for (;;) {
    const x0 = rand(-5, 5), y0 = rand(-5, 5);
    const ask = `判斷點 ${math(`<i>P</i>${pt(x0, y0)}`)} 和圓 ${math("<i>C</i>")} 的位置關係`;
    const result = (L, R) => [`左式 ${math(`${num(L)} ${cmp(L, R)} ${R}`)} 右式 → <b>${NAMES3[kind]}</b>`, RULE3];
    if (form === "std") {
      const h = rand(-5, 5), k = rand(-5, 5), dx = x0 - h, dy = y0 - k;
      if (!dx && !dy) continue;             // 點不要剛好是圓心
      const L = dx * dx + dy * dy;
      const r2 = kind === 1 ? L : kind === 2 ? L + rand(1, 6) : L - rand(1, 6);
      if (r2 < 1) continue;
      const part = (v, c) => (c === 0 ? `${paren(v)}²` : `(${num(v)} ${c > 0 ? M : "+"} ${Math.abs(c)})²`);
      return make(3, ask, [["圓 C", stdEq(h, k, r2)]], {
        input: "choice", choices: NAMES3, answer: kind,
        explain: [`把 P 代入左式：${math(`${part(x0, h)} + ${part(y0, k)} = ${dx * dx} + ${dy * dy} = ${L}`)}`, ...result(L, r2)],
      });
    }
    const D = rand(-5, 5), E = rand(-5, 5);
    const S = x0 * x0 + y0 * y0 + D * x0 + E * y0;
    const L = kind === 1 ? 0 : kind === 2 ? -rand(1, 8) : rand(1, 8);
    const F = L - S;
    if (Math.abs(F) > 30 || D * D + E * E - 4 * F <= 0) continue;   // 一定要是真的圓
    const times = (c, v) => (c ? ` ${c < 0 ? M : "+"} ${Math.abs(c) === 1 ? "" : Math.abs(c) + "·"}${paren(v)}` : "");
    const sub = `${paren(x0)}² + ${paren(y0)}²${times(D, x0)}${times(E, y0)}${F ? ` ${F < 0 ? M : "+"} ${Math.abs(F)}` : ""}`;
    return make(3, ask, [["圓 C", genEq(D, E, F)]], {
      input: "choice", choices: NAMES3, answer: kind,
      explain: [`把 P 代入左式：${math(`${sub} = ${num(L)}`)}`, ...result(L, 0)],
    });
  }
}

// ---------- 題型 4 ----------
const NAMES4 = ["交兩點", "相切", "不相交"];
// 法向量用畢氏數，圓心到直線的距離就不會有根號
const NORMALS = [[3, 4], [4, 3], [3, -4], [4, -3], [5, 12], [12, 5], [5, -12], [12, -5]];
function gen4(kind) {                       // 0 交兩點、1 相切、2 不相交
  for (;;) {
    const [a, b] = Math.random() < 0.2 ? pick([[1, 0], [0, 1]]) : pick(NORMALS);
    const q = Math.round(Math.hypot(a, b)), h = rand(-5, 5), k = rand(-5, 5);
    let n, r;                               // 距離 = n / q
    if (kind === 1) { r = rand(1, 6); n = r * q; }
    else if (kind === 0) { n = rand(0, 6 * q); r = Math.floor(n / q) + rand(1, 2); }
    else { n = rand(q + 1, 7 * q); r = Math.ceil(n / q) - rand(1, 2); }
    if (r < 1 || r > 7) continue;
    if (kind === 2 && r * q >= n) continue;
    const c = n * pick([1, -1]) - a * h - b * k;
    if (Math.abs(c) > 30) continue;
    let sub = "";
    for (const [co, v] of [[a, h], [b, k], [c, null]]) {
      if (!co) continue;
      const abs = Math.abs(co), body = v === null ? String(abs) : abs === 1 ? paren(v) : `${abs}·${paren(v)}`;
      sub += sub === "" ? (co < 0 ? M : "") + body : (co < 0 ? ` ${M} ` : " + ") + body;
    }
    const d = fracText(n, q);
    const dist = q === 1 ? `|${sub}| = ${d}` : `|${sub}| / √(${a * a} + ${b * b}) = ${n}/${q}${d === `${n}/${q}` ? "" : ` = ${d}`}`;
    return make(4, `判斷直線 ${math("<i>L</i>")} 和圓 ${math("<i>C</i>")} 的關係`, [["直線 L", lineEq(a, b, c)], ["圓 C", stdEq(h, k, r * r)]], {
      input: "choice", choices: NAMES4, answer: kind,
      explain: [
        `圓心 ${math(pt(h, k))}，半徑 ${math(`<i>r</i> = ${r}`)}`,
        `圓心到 L 的距離 ${math(`<i>d</i> = ${dist}`)}`,
        `${math(`<i>d</i> = ${d} ${cmp(n, r * q)} <i>r</i> = ${r}`)} → <b>${NAMES4[kind]}</b>`,
      ],
    });
  }
}

// ---------- 組成一回合 ----------
const anyOf = (t) => (t === 1 ? gen1(pick(["int", "surd"])) : t === 2 ? gen2(rand(0, 2)) : t === 3 ? gen3(rand(0, 2), pick(["std", "gen"])) : gen4(rand(0, 2)));
// 不重複的題目
function unique(makers) {
  const seen = new Set();
  return makers.map((f) => { let q; do { q = f(); } while (seen.has(q.key)); seen.add(q.key); return q; });
}
// 三題的情形：一半機率三種各一題，一半機率兩題同一種＋一題不同
function threeKinds() {
  const [a, b, c] = shuffle([0, 1, 2]);
  return Math.random() < 0.5 ? [a, b, c] : shuffle([a, a, b]);
}
export const ROUND_COUNT = 10;
// onlyType：練習區只練某一種題型時傳 1～4
export function generateRound(onlyType = 0) {
  if (onlyType) return unique(Array.from({ length: ROUND_COUNT }, () => () => anyOf(onlyType)));
  const forms = shuffle(["std", "gen", pick(["std", "gen"])]);    // 標準式、一般式至少各一題
  return unique([
    ...shuffle(["int", "surd"]).map((k) => () => gen1(k)),
    ...shuffle([0, 1, 2]).slice(0, 2).map((k) => () => gen2(k)),
    ...threeKinds().map((k, i) => () => gen3(k, forms[i])),
    ...threeKinds().map((k) => () => gen4(k)),
  ]);
}

// ---------- 檢查答案 ----------
const parseIntInput = (s) => (/^-?\d+$/.test(s) ? Number(s) : null);
function parseRoot(s) {                     // "5"、"√5"、"2√5" → { v: 平方後的值, simple: 是否最簡 }
  const m = /^(\d*)(?:√(\d+))?$/.exec(s);
  if (!m || s === "") return null;
  if (m[2] === undefined) return { v: Number(m[1]) ** 2, simple: true };
  const o = m[1] === "" ? 1 : Number(m[1]), i = Number(m[2]);
  return { v: o * o * i, simple: i > 1 && sqrtSplit(i).s === 1 && m[1] !== "1" };
}
// 鍵盤題：inputs = [圓心 x, 圓心 y, 半徑]；回傳 {status:"hint", message} 或 {status:"done", correct, perBlank}
export function checkAnswer(q, inputs) {
  if (inputs.some((s) => !s)) return { status: "hint", message: "還有格子沒填" };
  const h = parseIntInput(inputs[0]), k = parseIntInput(inputs[1]), r = parseRoot(inputs[2]);
  if (h === null || k === null || !r) return { status: "hint", message: "格式不對，再檢查一下" };
  const perBlank = [h === q.answer.h, k === q.answer.k, r.v === q.answer.r2];
  const correct = perBlank.every(Boolean);
  if (correct && !r.simple) return { status: "hint", message: "半徑的值對了，但還沒化簡" };
  return { status: "done", correct, perBlank };
}
// 正確答案的 HTML 和純文字
export function answerHTML(q) {
  return q.input === "choice" ? q.choices[q.answer]
    : `圓心 ${math(pt(q.answer.h, q.answer.k))}、半徑 ${math(rootHTML(q.answer.r2))}`;
}
export function answerList(q) {
  return q.input === "choice" ? [q.choices[q.answer]] : [String(q.answer.h), String(q.answer.k), rootText(q.answer.r2)];
}

export function scoreFor(correct, usedSec, limitSec) {
  if (!correct) return 0;
  const remain = Math.max(0, limitSec - usedSec);
  return 100 + Math.round((100 * remain) / limitSec);
}

// ---------- 雙人對戰：一場 5 題 ----------
// 題型 1～4 各一題，再隨機多抽一題；依題型順序
export const BATTLE_COUNT = 5;
export function generateBattleRound() {
  return unique([1, 2, 3, 4, rand(1, 4)].sort((a, b) => a - b).map((t) => () => anyOf(t)));
}
// 對戰勝負：先比答對題數，再比總時間（相差 3 秒內平手）；兩人都 0 題答對算平手
export function battleOutcome(a, b) {
  if (a.correct === 0 && b.correct === 0) return 0;
  if (a.correct !== b.correct) return a.correct > b.correct ? 1 : -1;
  if (Math.abs(a.time - b.time) <= 3) return 0;
  return a.time < b.time ? 1 : -1;
}

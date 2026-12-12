// 座標平面：畫直線與可點選的區域（題型 3、4 用）
import { VIEW as R, isSolid } from "./logic.js";

const SIZE = 400, U = SIZE / (2 * R);
const sx = (x) => (x + R) * U, sy = (y) => (R - y) * U;
export const LINE_COLORS = ["#1c7ed6", "#e8590c"];
const GRAY = "#868e96";

// 直線在畫面內的兩個端點
function ends(L) {
  const pts = [];
  const add = (x, y) => {
    if (Math.abs(x) <= R + 1e-9 && Math.abs(y) <= R + 1e-9 && !pts.some((p) => Math.hypot(p[0] - x, p[1] - y) < 1e-6)) pts.push([x, y]);
  };
  if (L.b !== 0) { add(-R, (-L.c + L.a * R) / L.b); add(R, (-L.c - L.a * R) / L.b); }
  if (L.a !== 0) { add((-L.c + L.b * R) / L.a, -R); add((-L.c - L.b * R) / L.a, R); }
  return pts.slice(0, 2);
}

const lineAttrs = (style, i) => {
  if (style === "none") return `stroke="${GRAY}" stroke-width="3.2" opacity=".75"`;
  return `stroke="${LINE_COLORS[i]}" stroke-width="3.2"${style === "dash" ? ' stroke-dasharray="10 7"' : ""}`;
};
export const answerStyles = (q) => q.lines.map((L) => (isSolid(L) ? "solid" : "dash"));

// 產生 SVG 字串
// styles：每條線 "solid" / "dash" / "none"（灰色，還沒決定）
// marks：{ chosen, right, wrong } 區域編號，用來上色
export function planeSVG(q, styles, marks = {}, small = false) {
  const p = [];
  p.push(`<svg viewBox="0 0 ${SIZE} ${SIZE}" class="plane${small ? " small" : ""}" xmlns="http://www.w3.org/2000/svg">`);
  p.push(`<rect x="0" y="0" width="${SIZE}" height="${SIZE}" fill="#fbfdff"/>`);
  q.regions.forEach((r, i) => {
    const cls = i === marks.right ? "right" : i === marks.wrong ? "wrong" : i === marks.chosen ? "sel" : "";
    p.push(`<polygon class="region ${cls}" data-i="${i}" points="${r.poly.map((pt) => sx(pt[0]).toFixed(1) + "," + sy(pt[1]).toFixed(1)).join(" ")}"/>`);
  });
  p.push('<g pointer-events="none">');
  for (let i = -R; i <= R; i++) {
    p.push(`<line x1="${sx(i)}" y1="0" x2="${sx(i)}" y2="${SIZE}" stroke="#dbe6f0"/>`);
    p.push(`<line x1="0" y1="${sy(i)}" x2="${SIZE}" y2="${sy(i)}" stroke="#dbe6f0"/>`);
  }
  p.push(`<line x1="0" y1="${sy(0)}" x2="${SIZE}" y2="${sy(0)}" stroke="#23305a" stroke-width="1.6"/>`);
  p.push(`<line x1="${sx(0)}" y1="0" x2="${sx(0)}" y2="${SIZE}" stroke="#23305a" stroke-width="1.6"/>`);
  if (!small) {
    for (let i = -8; i <= 8; i += 2) if (i) {
      p.push(`<text x="${sx(i)}" y="${sy(0) + 14}" font-size="11" text-anchor="middle" fill="#5d6b8c">${i}</text>`);
      p.push(`<text x="${sx(0) - 5}" y="${sy(i) + 4}" font-size="11" text-anchor="end" fill="#5d6b8c">${i}</text>`);
    }
    p.push(`<text x="${SIZE - 6}" y="${sy(0) - 6}" font-size="14" text-anchor="end" font-style="italic" fill="#23305a">x</text>`);
    p.push(`<text x="${sx(0) + 7}" y="14" font-size="14" font-style="italic" fill="#23305a">y</text>`);
    p.push(`<text x="${sx(0) - 5}" y="${sy(0) + 14}" font-size="11" text-anchor="end" fill="#5d6b8c">O</text>`);
  }
  let firstLabel = null;
  q.lines.forEach((L, i) => {
    const [P, Q] = ends(L);
    p.push(`<line class="bline" data-line="${i}" x1="${sx(P[0])}" y1="${sy(P[1])}" x2="${sx(Q[0])}" y2="${sy(Q[1])}" ${lineAttrs(styles[i], i)}/>`);
    if (q.lines.length < 2) return;            // 只有一條線就不用標 L₁、L₂
    let end;
    if (firstLabel) end = Math.hypot(P[0] - firstLabel[0], P[1] - firstLabel[1]) > Math.hypot(Q[0] - firstLabel[0], Q[1] - firstLabel[1]) ? P : Q;
    else end = P[1] > Q[1] || (P[1] === Q[1] && P[0] > Q[0]) ? P : Q;
    firstLabel = firstLabel || end;
    const n = Math.hypot(L.a, L.b), side = i ? -1 : 1;
    const px = sx(end[0] * 0.86) + (16 * L.a / n) * side, py = sy(end[1] * 0.86) - (16 * L.b / n) * side;
    p.push(`<rect x="${px - 15}" y="${py - 11}" width="30" height="21" fill="${LINE_COLORS[i]}" stroke="#23305a" stroke-width="2"/>`);
    p.push(`<text x="${px}" y="${py + 5}" font-size="14" text-anchor="middle" fill="#fff" font-weight="700">L${i ? "₂" : "₁"}</text>`);
  });
  p.push("</g></svg>");
  return p.join("");
}

// 把畫面上點到的位置換成數學座標
export function toMath(svg, evt) {
  const pt = svg.createSVGPoint(); pt.x = evt.clientX; pt.y = evt.clientY;
  const m = pt.matrixTransform(svg.getScreenCTM().inverse());
  return { x: m.x / U - R, y: R - m.y / U };
}

// 只改某一條線的樣子（學生選實線／虛線時）
export function setLineStyle(svg, i, style) {
  const el = svg.querySelector(`.bline[data-line="${i}"]`);
  if (!el) return;
  el.setAttribute("stroke", style === "none" ? GRAY : LINE_COLORS[i]);
  el.setAttribute("opacity", style === "none" ? ".75" : "1");
  if (style === "dash") el.setAttribute("stroke-dasharray", "10 7"); else el.removeAttribute("stroke-dasharray");
}

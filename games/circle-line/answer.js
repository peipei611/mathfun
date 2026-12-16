// 作答區：鍵盤題三格、選擇題三個按鈕（單人和對戰共用）
import { createKeypad } from "../../common/keypad.js";
import { checkAnswer, inputHTML } from "./logic.js";

const $ = (id) => document.getElementById(id);

// onDone(res)：送出答案時呼叫，res = { correct, perBlank?, chosen? }
export function createAnswerArea(onDone) {
  let q = null, inputs = [], active = 0, chosen = -1, locked = true;
  const keypad = createKeypad($("keypad"), onKey, {
    layout: [["7", "8", "9", "back"], ["4", "5", "6", "clear"], ["1", "2", "3", "sqrt"], ["-", "0", "next"]],
  });

  const blank = (i, name) => `<button type="button" class="blank" data-i="${i}" aria-label="${name}"><span class="val"></span></button>`;

  function showQuestion(question) {
    q = question; inputs = ["", "", ""]; active = 0; chosen = -1; locked = false;
    const kp = q.input === "keypad";
    $("blanks").classList.toggle("hidden", !kp);
    $("keypad").classList.toggle("hidden", !kp);
    $("choices").classList.toggle("hidden", kp);
    $("hint").textContent = "";
    if (kp) {
      $("blanks").innerHTML = `<div class="fill"><span>圓心 (</span>${blank(0, "圓心 x 座標")}<span>,</span>${blank(1, "圓心 y 座標")}<span>)</span></div>
        <div class="fill"><span>半徑 <i class="math">r</i> =</span>${blank(2, "半徑")}</div>`;
      $("blanks").querySelectorAll(".blank").forEach((el) => el.addEventListener("click", () => { if (!locked) { active = +el.dataset.i; render(); } }));
      render();
    } else {
      $("choices").innerHTML = q.choices.map((c, i) => `<button type="button" data-i="${i}">${c}</button>`).join("");
      $("choices").querySelectorAll("button").forEach((el) => el.addEventListener("click", () => choose(+el.dataset.i)));
    }
  }

  function render() {
    $("blanks").querySelectorAll(".blank").forEach((el, i) => {
      el.classList.toggle("active", i === active && !locked);
      el.querySelector(".val").innerHTML = inputHTML(inputs[i]);
    });
    keypad.setAllEnabled(!locked);
    if (!locked) { keypad.setEnabled("-", active !== 2); keypad.setEnabled("sqrt", active === 2); }
  }

  function onKey(k) {
    if (locked || q?.input !== "keypad") return;
    let s = inputs[active];
    if (k === "submit") return submit();
    if (k === "next") { active = (active + 1) % 3; return render(); }
    if (k === "back") s = s.slice(0, -1);
    else if (k === "clear") s = "";
    else if (k === "-") { if (s === "") s = "-"; }
    else if (k === "sqrt") { if (!s.includes("√")) s += "√"; }
    else if (s.length < 6) s += k;
    inputs[active] = s;
    $("hint").textContent = "";
    render();
  }

  function submit() {
    const res = checkAnswer(q, inputs);
    if (res.status === "hint") {
      $("hint").textContent = res.message;
      const b = $("blanks"); b.classList.remove("shake"); void b.offsetWidth; b.classList.add("shake");
      if (res.message === "還有格子沒填") { active = inputs.findIndex((s) => !s); render(); }
      return;
    }
    onDone(res);
  }

  function choose(i) {
    if (locked) return;
    chosen = i;
    onDone({ correct: i === q.answer, chosen: i });
  }

  // 鎖住作答。reveal：是否標出對錯（對戰時先只標自己選的，等揭曉再標）
  function lock(res = {}, reveal = true) {
    locked = true;
    if (q.input === "keypad") {
      render();
      if (reveal) $("blanks").querySelectorAll(".blank").forEach((el, i) => el.classList.add(res.perBlank?.[i] ? "right" : "wrong"));
      return;
    }
    $("choices").querySelectorAll("button").forEach((el, i) => {
      el.disabled = true;
      el.classList.toggle("sel", i === chosen);
      if (reveal) { el.classList.toggle("right", i === q.answer); el.classList.toggle("wrong", i === chosen && i !== q.answer); }
    });
  }

  return { showQuestion, lock, inputs: () => inputs.slice(), chosen: () => chosen };
}

// 作答內容的純文字（存紀錄用）
export const givenList = (q, inputs, chosen) => (q.input === "choice" ? [chosen < 0 ? "" : q.choices[chosen]] : inputs);
// 作答內容的 HTML（逐題檢討用）
export function givenHTML(q, inputs, chosen) {
  if (q.input === "choice") return chosen < 0 ? "（未作答）" : q.choices[chosen];
  if (inputs.every((s) => !s)) return "（未作答）";
  const v = (s) => inputHTML(s) || "＿";
  return `圓心 <span class="math">(${v(inputs[0])}, ${v(inputs[1])})</span>、半徑 <span class="math">${v(inputs[2])}</span>`;
}

// 共用：計算機式數字鍵盤（學生不會叫出手機系統鍵盤）
// 用法：const kp = createKeypad(容器, (key) => {...});  kp.setEnabled("/", false)
// key 會是 "0"~"9"、"-"、"/"、"back"、"clear"、"none"（不存在）、"next"、"submit"、"sqrt"（√）
// 第三個參數可以換鍵盤排列：createKeypad(容器, onKey, { layout: [[...], ...] })

const LAYOUT = [
  ["7", "8", "9", "back"],
  ["4", "5", "6", "clear"],
  ["1", "2", "3", "/"],
  ["-", "0", "none", "next"],
];
const LABEL = { back: "⌫", clear: "清除", "/": "/", "-": "−", none: "不存在", next: "下一格", sqrt: "√" };

export function createKeypad(container, onKey, opts = {}) {
  container.classList.add("keypad");
  container.innerHTML = "";
  const buttons = {};
  for (const row of opts.layout || LAYOUT) {
    for (const k of row) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "key key-" + (/\d/.test(k) ? "num" : k);
      b.textContent = LABEL[k] ?? k;
      if (k === "back") b.setAttribute("aria-label", "退格");
      b.addEventListener("click", () => { if (!b.disabled) onKey(k); });
      container.appendChild(b);
      buttons[k] = b;
    }
  }
  const submit = document.createElement("button");
  submit.type = "button";
  submit.className = "key key-submit";
  submit.textContent = "送出";
  submit.addEventListener("click", () => { if (!submit.disabled) onKey("submit"); });
  container.appendChild(submit);
  buttons.submit = submit;

  // 電腦上也可以用實體鍵盤
  const onKeyDown = (e) => {
    if (container.offsetParent === null) return;
    let k = null;
    if (/^[0-9]$/.test(e.key)) k = e.key;
    else if (e.key === "-" || e.key === "/") k = e.key;
    else if (e.key === "r" || e.key === "R" || e.key === "√") k = "sqrt";
    else if (e.key === "Backspace") k = "back";
    else if (e.key === "Enter") k = "submit";
    else if (e.key === "Tab") { k = "next"; e.preventDefault(); }
    if (k && buttons[k] && !buttons[k].disabled) { e.preventDefault(); onKey(k); }
  };
  document.addEventListener("keydown", onKeyDown);

  return {
    setEnabled(key, on) { if (buttons[key]) buttons[key].disabled = !on; },
    setAllEnabled(on) { Object.values(buttons).forEach((b) => (b.disabled = !on)); },
  };
}

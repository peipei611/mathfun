import {
  generateRound, checkAnswer, checkRegion, scoreFor, radicalHTML, radicalText, inputHTML,
  regionIndexAt, regionText, stylesText, TYPES, choiceLabel, checkChoice,
} from "./logic.js";
import { planeSVG, toMath, setLineStyle, answerStyles, LINE_COLORS } from "./plane.js";
import { createKeypad } from "../../common/keypad.js";
import { renderAvatar, ACCESSORIES } from "../../common/avatar.js";
import { levelFor, levelBadge } from "../../common/progress.js";
import { isGuest, enterAsGuest } from "../../common/guest.js";

const GAME_ID = "distance-inequality";
const GAME_TITLE = "距離與不等式大挑戰";
const params = new URLSearchParams(location.search);
const MODE = params.get("mode") === "practice" ? "practice" : "ranked";
const FEEDBACK_MS = 2000; // 正式挑戰：送出後顯示答案的時間（不計時）

const $ = (id) => document.getElementById(id);
const show = (id) => {
  for (const x of ["loading", "startBox", "playBox", "resultBox"]) $(x).classList.add("hidden");
  $(id).classList.remove("hidden");
  window.scrollTo(0, 0);
};

let fb = null, sc = null, pl = null;   // firebase、成績、角色模組（訪客模式不載入）
let profile = null, avatar = null;
let questions = [], idx = 0, results = [], streak = 0;
let input = "";                         // 鍵盤題的輸入
let chosen = -1, picks = [];            // 點圖題：選的區域、每條線選的實線／虛線
let choice = null;                      // 選擇題（題型 5）選的答案
let qStart = 0, timerId = null, locked = false, expr = "normal";

const keypad = createKeypad($("keypad"), onKey, {
  layout: [["7", "8", "9", "back"], ["4", "5", "6", "clear"], ["1", "2", "3", "sqrt"], ["0", "/"]],
});

// ---------- 初始化 ----------
async function init() {
  if (isGuest) {
    const guest = await enterAsGuest(GAME_ID);
    if (!guest) return;                  // 這個遊戲沒有開放給訪客
    ({ profile, avatar } = guest);
  } else {
    fb = await import("../../common/firebase.js");
    sc = await import("../../common/scores.js");
    pl = await import("../../common/player.js");
    const r = await fb.requireLogin();
    profile = r.profile;
    if (profile.role !== "admin") {
      if (!profile.avatar) { location.href = "../../index.html"; return; } // 還沒選動物
      const games = await fb.loadGames();
      const g = games.find((x) => x.id === GAME_ID);
      if (!g || !g.open) { location.href = "../../index.html"; return; }   // 未開放：學生進不來
      await pl.loadStats(profile);
    }
    avatar = profile.avatar || { animal: "panda", head: "gradcap", face: "glasses" };
    $("who").textContent = profile.role === "admin" ? "老師" : profile.nickname;
  }
  renderStart();
}

async function renderStart() {
  const ranked = MODE === "ranked";
  const rows = Object.keys(TYPES).map((t) => {
    const T = TYPES[t];
    const time = !ranked ? "" : T.timeBoth ? `，只點區域 ${T.time} 秒、要選邊界的 ${T.timeBoth} 秒` : `，每題 ${T.time} 秒`;
    return `<li>題型 ${t}：${T.name}（${T.count} 題${time}）</li>`;
  }).join("");
  const howto = `<p class="muted">距離題用鍵盤作答，可以輸入根號 √ 和分數，答案要化到最簡（分母不能有根號）。<br>
    點圖題：<b>點一下選取區域，同一塊再點一下送出</b>；要選邊界的題目，先選好實線／虛線再送出。<br>同側異側題：點「同側」或「異側」，點了就送出。</p>`;
  $("startAvatar").innerHTML = renderAvatar(avatar, "happy", 80);
  $("startTitle").textContent = ranked ? GAME_TITLE : "距離與不等式・練習區";
  $("startRules").innerHTML = ranked
    ? `<ul>${rows}</ul>${howto}
       <p class="muted">每題全對才得分：100 分＋速度加分（越快越多，最多 100 分）。時間到自動跳下一題、該題 0 分。滿分 2000 分${isGuest ? "" : "，排行榜只留你的最高分"}。中途離開這回合不記分。</p>`
    : `<ul>${rows}</ul>${howto}<p class="muted">練習區不計時${isGuest ? "" : "、不上排行榜"}。答錯時會顯示正確答案，看懂再按下一題。</p>`;
  $("startLevel").innerHTML = "";
  show("startBox");
  if (ranked && sc && profile.role !== "admin") {
    try {
      const b = await sc.myBest(GAME_ID, profile.account);
      $("startLevel").innerHTML = b ? `${levelBadge(b.score)} <span class="muted small">本期最佳 ${b.score} 分</span>` : `<span class="muted small">本期還沒挑戰，玩一次就有等級！</span>`;
    } catch (e) {}
  }
}

$("startBtn").addEventListener("click", startRound);
$("againBtn").addEventListener("click", startRound);

function startRound() {
  questions = generateRound();
  idx = 0; results = []; streak = 0;
  show("playBox");
  $("combo").classList.add("hidden");
  $("timerWrap").classList.toggle("hidden", MODE !== "ranked");
  $("timerText").classList.toggle("hidden", MODE !== "ranked");
  showQuestion();
}

window.addEventListener("beforeunload", (e) => {
  if (MODE === "ranked" && !$("playBox").classList.contains("hidden")) { e.preventDefault(); e.returnValue = ""; }
});

// ---------- 角色表情與特效 ----------
function setExpr(e, anim) {
  const el = $("hudAvatar");
  if (e !== expr || !el.innerHTML) { expr = e; el.innerHTML = renderAvatar(avatar, e, 72); }
  if (anim) { el.classList.remove("bounce", "wobble"); void el.offsetWidth; el.classList.add(anim); }
}
function burstStars() {
  const fx = $("fx");
  for (let i = 0; i < 8; i++) {
    const s = document.createElement("div");
    s.className = "star";
    const ang = (Math.PI * 2 * i) / 8;
    s.style.setProperty("--dx", Math.round(Math.cos(ang) * 46) + "px");
    s.style.setProperty("--dy", Math.round(Math.sin(ang) * 40) + "px");
    fx.appendChild(s);
    setTimeout(() => s.remove(), 900);
  }
}
function showCombo() {
  const c = $("combo");
  if (streak < 3) { c.classList.add("hidden"); return; }
  c.textContent = `COMBO ×${streak}`;
  c.classList.remove("hidden", "pop"); void c.offsetWidth; c.classList.add("pop");
}
function shake(id) { const b = $(id); b.classList.remove("shake"); void b.offsetWidth; b.classList.add("shake"); }

// ---------- 出題 ----------
function showQuestion() {
  const q = questions[idx];
  locked = false;
  setExpr("normal");
  $("qNo").textContent = `${idx + 1} / ${questions.length}`;
  $("scoreNow").textContent = MODE === "ranked" ? `${totalScore()} 分` : `答對 ${results.filter((r) => r.correct).length}`;
  $("qType").textContent = `題型 ${q.type}・${TYPES[q.type].name}`;
  $("qPrompt").innerHTML = q.promptHTML;
  $("hint").textContent = "";
  $("feedback").classList.add("hidden");

  const isKeypad = q.input === "keypad";
  $("keypadArea").classList.toggle("hidden", !isKeypad);
  $("keypad").classList.toggle("hidden", !isKeypad);
  $("planeArea").classList.toggle("hidden", q.input !== "region");
  $("choiceArea").classList.toggle("hidden", q.input !== "choice");
  choice = null; chosen = -1; picks = [];

  if (q.systemHTML) {
    $("qSystem").innerHTML = `<span class="brace">{</span><span class="eqs">${q.systemHTML.map((h, i) =>
      `<span class="eq"><span class="ltag" style="background:${LINE_COLORS[i]}">L${i ? "₂" : "₁"}</span>${h}</span>`).join("")}</span>`;
    $("qSystem").classList.remove("hidden");
  } else $("qSystem").classList.add("hidden");

  if (isKeypad) {
    input = "";
    $("blanks").innerHTML = `<div class="blank active"><span class="lbl">距離</span><span class="val"></span></div>`;
    keypad.setAllEnabled(true);
    renderInput();
  } else if (q.input === "choice") {
    showChoices(q);
  } else {
    showPlane(q);
  }
  qStart = performance.now();
  if (MODE === "ranked") { tick(); timerId = setInterval(tick, 100); }
}

function renderInput() {
  const el = $("blanks").querySelector(".blank");
  el.querySelector(".val").innerHTML = inputHTML(input);
}

function elapsed() { return (performance.now() - qStart) / 1000; }

function tick() {
  const q = questions[idx];
  const remain = Math.max(0, q.time - elapsed());
  $("timerBar").style.width = (remain / q.time) * 100 + "%";
  $("timerBar").classList.toggle("low", remain <= 5);
  $("timerText").textContent = `剩 ${Math.ceil(remain)} 秒`;
  if (remain <= 5 && remain > 0 && expr === "normal") setExpr("nervous", "wobble");
  if (remain <= 0) finishQuestion({ timeout: true });
}

// ---------- 鍵盤題 ----------
function onKey(k) {
  if (locked || questions[idx]?.input !== "keypad") return;
  if (/^\d$/.test(k)) { if (input.length < 9) input += k; }
  else if (k === "/") { if (!input.includes("/") && input.length < 9) input += "/"; }
  else if (k === "sqrt") { if (input.length < 9) input += "√"; }
  else if (k === "back") input = input.slice(0, -1);
  else if (k === "clear") input = "";
  else if (k === "submit") return submitKeypad();
  else return;
  $("hint").textContent = "";
  renderInput();
}

function submitKeypad() {
  const res = checkAnswer(questions[idx], input);
  if (res.status === "hint") { $("hint").textContent = res.message; shake("blanks"); return; }
  finishQuestion(res);
}

// ---------- 選擇題（題型 5）：點一下就送出 ----------
function showChoices(q) {
  $("choiceArea").innerHTML = q.choices.map(([v, label]) => `<button type="button" data-v="${v}">${label}</button>`).join("");
  $("choiceArea").querySelectorAll("button").forEach((b) => b.addEventListener("click", () => {
    if (locked) return;
    choice = b.dataset.v;
    b.classList.add("sel");
    finishQuestion(checkChoice(q, choice));
  }));
}

// ---------- 點圖題 ----------
function setTapHint(text, cls = "") { const h = $("tapHint"); h.textContent = text; h.className = "tap-hint " + cls; }

function showPlane(q) {
  chosen = -1;
  picks = q.lines.map(() => null);
  $("planeBox").innerHTML = planeSVG(q, q.withStyle ? q.lines.map(() => "none") : answerStyles(q));
  setTapHint("點一下選取區域，同一塊再點一下送出");
  const sp = $("stylePick");
  if (q.withStyle) {
    const one = q.lines.length === 1;
    sp.innerHTML = `<div class="muted small">邊界線要怎麼畫？</div>` + q.lines.map((L, i) => `
      <div class="style-row"><span class="lbl" style="background:${one ? "#23305a" : LINE_COLORS[i]}">${one ? "邊界" : "L" + (i ? "₂" : "₁")}</span>
        <button type="button" data-line="${i}" data-v="solid">實線 ───</button>
        <button type="button" data-line="${i}" data-v="dash">虛線 - - -</button></div>`).join("");
    sp.classList.remove("hidden");
    sp.querySelectorAll("button").forEach((b) => b.addEventListener("click", () => pickStyle(+b.dataset.line, b.dataset.v)));
  } else sp.classList.add("hidden");

  const svg = $("planeBox").querySelector("svg");
  svg.addEventListener("pointerdown", (e) => onPlaneTap(e, svg));
  svg.addEventListener("pointermove", (e) => {
    if (locked || e.pointerType !== "mouse") return;
    const { x, y } = toMath(svg, e);
    const k = regionIndexAt(q, x, y);
    svg.querySelectorAll(".region").forEach((el, i) => el.classList.toggle("hover", i === k && i !== chosen));
  });
  svg.addEventListener("pointerleave", () => svg.querySelectorAll(".region").forEach((el) => el.classList.remove("hover")));
}

const stylesReady = () => picks.every(Boolean);

function onPlaneTap(e, svg) {
  if (locked) return;
  const q = questions[idx];
  const { x, y } = toMath(svg, e);
  const k = regionIndexAt(q, x, y);
  if (k < 0) return;
  if (k === chosen) {                                   // 同一塊點第二下：送出
    if (q.withStyle && !stylesReady()) { setTapHint("先選好邊界的實線／虛線，再點一次送出", "warn"); shake("stylePick"); return; }
    const r = checkRegion(q, chosen, picks);
    return finishQuestion({ correct: r.correct, regionOk: r.regionOk });
  }
  chosen = k;
  svg.querySelectorAll(".region").forEach((el, i) => { el.classList.toggle("sel", i === k); el.classList.remove("hover"); });
  if (q.withStyle && !stylesReady()) setTapHint("已選取。也要選好邊界畫法，再點這塊一次送出", "go");
  else setTapHint("再點一次這一塊就送出", "go");
}

function pickStyle(i, v) {
  if (locked) return;
  picks[i] = v;
  $("stylePick").querySelectorAll(`button[data-line="${i}"]`).forEach((x) => x.classList.toggle("on", x.dataset.v === v));
  setLineStyle($("planeBox").querySelector("svg"), i, v);
  if (chosen >= 0 && stylesReady()) setTapHint("再點一次選取的區域就送出", "go");
}

// ---------- 一題結束 ----------
function finishQuestion(res) {
  if (locked) return;
  locked = true;
  clearInterval(timerId);
  const q = questions[idx];
  const used = res.timeout ? q.time : Math.min(elapsed(), q.time);
  const correct = !res.timeout && !!res.correct;
  const score = MODE === "ranked" ? scoreFor(correct, used, q.time) : 0;
  results.push({ q, input, chosen, picks: picks.slice(), choice, correct, timeout: !!res.timeout, used, score });
  keypad.setAllEnabled(false);
  streak = correct ? streak + 1 : 0;
  showCombo();
  if (correct) { setExpr("happy", "bounce"); burstStars(); } else setExpr("sad", "wobble");

  let answerLine = "";
  if (q.input === "keypad") {
    const b = $("blanks").querySelector(".blank");
    b.classList.remove("active"); b.classList.add(correct ? "right" : "wrong");
    if (!correct) shake("blanks");
    answerLine = `正確答案：<span class="math">${radicalHTML(q.answer)}</span>`;
  } else if (q.input === "choice") {
    $("choiceArea").querySelectorAll("button").forEach((b) => {
      b.disabled = true;
      if (b.dataset.v === q.answer) b.classList.add("right");
      else if (b.dataset.v === choice) b.classList.add("wrong");
    });
    answerLine = `正確答案：${choiceLabel(q, q.answer)}`;
  } else {
    const ans = answerStyles(q);
    $("planeBox").innerHTML = planeSVG(q, ans, { right: q.answer, wrong: chosen !== q.answer && chosen >= 0 ? chosen : undefined });
    if (q.withStyle) {
      $("stylePick").querySelectorAll("button").forEach((b) => {
        const i = +b.dataset.line;
        b.classList.remove("on");
        if (b.dataset.v === ans[i]) b.classList.add("right");
        else if (picks[i] === b.dataset.v) b.classList.add("wrong");
      });
    }
    setTapHint("");
    answerLine = "綠色是正確的解區域" + (q.withStyle ? `；邊界：${stylesText(q, ans)}` : "");
  }

  if (MODE === "ranked") $("scoreNow").textContent = `${totalScore()} 分`;
  const fbEl = $("feedback");
  fbEl.className = "feedback " + (correct ? "ok" : "bad");
  let html = `<div class="title">${correct ? `答對了！${MODE === "ranked" ? `＋${score}` : ""}` : res.timeout ? "時間到！" : "答錯了…"}</div>`;
  if (!correct) html += `<div>${answerLine}</div>`;
  if (MODE === "practice") html += `<button class="btn-primary next-btn" id="nextBtn">${idx + 1 < questions.length ? "下一題" : "看結果"}</button>`;
  fbEl.innerHTML = html;
  fbEl.classList.remove("hidden");
  if (q.input === "region") fbEl.scrollIntoView({ block: "nearest", behavior: "smooth" });

  if (MODE === "practice") $("nextBtn").addEventListener("click", next);
  else setTimeout(next, FEEDBACK_MS);
}

function next() {
  idx++;
  if (idx < questions.length) showQuestion();
  else endRound();
}

const totalScore = () => results.reduce((s, r) => s + r.score, 0);

// ---------- 結算 ----------
function detailOf(r) {
  const q = r.q;
  if (q.input === "keypad") return { a: [r.input], ans: [radicalText(q.answer)] };
  if (q.input === "choice") return { a: [r.choice ? choiceLabel(q, r.choice) : ""], ans: [choiceLabel(q, q.answer)] };
  const a = [regionText(q, r.chosen)], ans = [regionText(q, q.answer)];
  if (q.withStyle) { a.push(stylesText(q, r.picks)); ans.push(stylesText(q, answerStyles(q))); }
  return { a, ans };
}

async function endRound() {
  const score = totalScore();
  const correct = results.filter((r) => r.correct).length;
  const totalTime = results.reduce((s, r) => s + r.used, 0);
  show("resultBox");
  const good = correct >= 7;
  $("resultAvatar").innerHTML = renderAvatar(avatar, good ? "happy" : correct >= 4 ? "normal" : "sad", 120);
  $("resultMode").textContent = MODE === "ranked" ? "正式挑戰" : "練習區";
  $("resultScore").textContent = MODE === "ranked" ? `${score} 分` : `${correct} / ${results.length}`;
  $("resultStats").textContent = MODE === "ranked"
    ? `答對 ${correct} / ${results.length} 題・總用時 ${totalTime.toFixed(1)} 秒` : `答對 ${correct} 題`;
  $("resultLevel").innerHTML = ""; $("resultUnlock").innerHTML = "";
  renderReview();

  if (isGuest) {
    $("resultLevel").innerHTML = MODE === "ranked" ? `這回合等級：${levelBadge(score)}` : "";
    $("resultRank").textContent = "訪客模式不會儲存成績";
    return;
  }
  $("resultRank").textContent = "儲存成績中…";
  try {
    const details = results.map((r) => ({
      t: r.q.type, q: r.q.promptText, ...detailOf(r),
      ok: r.correct, to: r.timeout, s: r.score, sec: Math.round(r.used * 10) / 10,
    }));
    const saved = await sc.saveResult({ profile, gameId: GAME_ID, mode: MODE, score, correct, total: results.length, totalTime, details });
    const unlocked = await pl.recordRound(profile, { mode: MODE, score, correct, total: results.length });
    if (unlocked.length) {
      $("resultUnlock").innerHTML = `<div class="unlock-box"><div class="t">獲得新配件！</div><div class="unlock-items">
        ${unlocked.map((id) => `<div>${renderAvatar({ ...avatar, [ACCESSORIES[id].slot]: id }, "happy", 72)}${ACCESSORIES[id].name}</div>`).join("")}
        </div><div class="muted small">到首頁「更換裝扮」就能戴上</div></div>`;
    }
    if (MODE !== "ranked" || profile.role === "admin") { $("resultRank").textContent = "紀錄已儲存"; return; }

    const oldL = levelFor(saved.oldBest), newL = levelFor(saved.newBest);
    $("resultLevel").innerHTML = (!oldL || newL.lv > oldL.lv ? `<div class="levelup">${oldL ? "升級！" : "獲得稱號！"}</div>` : "") + levelBadge(saved.newBest);
    const { list } = await sc.fetchLeaderboard(GAME_ID, saved.season);
    const mine = (arr) => arr.find((x) => x.account === profile.account);
    const cls = mine(sc.rankList(list, profile.classId));
    const all = mine(sc.rankList(list));
    $("resultRank").innerHTML = (saved.improved ? "<b>刷新個人最佳紀錄！</b><br>" : "")
      + (cls ? `本期最佳 ${cls.score} 分：${profile.classId} 班第 ${cls.rank} 名、全部第 ${all.rank} 名` : "");
  } catch (e) {
    console.error(e);
    $("resultRank").innerHTML = `<span style="color:var(--bad)">成績儲存失敗，請檢查網路後再玩一次（${e.code || e.message}）</span>`;
  }
}

function renderReview() {
  $("review").innerHTML = results.map((r, i) => {
    const q = r.q;
    let body;
    if (q.input === "keypad") {
      const yours = r.input ? `<span class="math">${inputHTML(r.input)}</span>` : "（未作答）";
      body = `<div class="line">你的答案：${yours}${r.timeout ? "（時間到）" : ""}</div>
        ${r.correct ? "" : `<div class="line">正確答案：<span class="math">${radicalHTML(q.answer)}</span></div>`}`;
    } else if (q.input === "choice") {
      body = `<div class="line">你的答案：${r.choice ? choiceLabel(q, r.choice) : "（未作答）"}${r.timeout ? "（時間到）" : ""}</div>
        ${r.correct ? "" : `<div class="line">正確答案：${choiceLabel(q, q.answer)}</div>`}`;
    } else {
      const sys = q.systemHTML ? `<div class="line">${q.systemHTML.join("，")}</div>` : "";
      const yourStyles = q.withStyle ? `<div class="line">你的邊界：${stylesText(q, r.picks)}${r.correct ? "" : `；正確：${stylesText(q, answerStyles(q))}`}</div>` : "";
      body = `${sys}<div class="line">${r.chosen < 0 ? "沒有選區域" : r.chosen === q.answer ? "區域選對了" : "區域選錯了（紅色是你選的，綠色是正確的）"}${r.timeout ? "（時間到）" : ""}</div>
        ${yourStyles}
        <div class="rv-planes">${planeSVG(q, answerStyles(q), { right: q.answer, wrong: r.chosen >= 0 && r.chosen !== q.answer ? r.chosen : undefined }, true)}</div>`;
    }
    return `<div class="rv">
      <div><span class="mark ${r.correct ? "ok" : "bad"}">${r.correct ? "○" : "✕"}</span>${i + 1}. ${q.promptHTML}</div>
      ${body}
      ${MODE === "ranked" ? `<div class="line">${r.score} 分・${r.used.toFixed(1)} 秒</div>` : ""}
    </div>`;
  }).join("");
}

init().catch((e) => { if (!String(e.message).includes("需要登入")) { console.error(e); $("loading").textContent = "載入失敗：" + e.message; } });

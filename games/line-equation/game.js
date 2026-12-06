import { generateRound, checkAnswer, scoreFor, answerText, fracHTML, TYPES } from "./logic.js";
import { createKeypad } from "../../common/keypad.js";
import { renderAvatar, ACCESSORIES, ANIMAL_IDS } from "../../common/avatar.js";
import { levelFor, levelBadge } from "../../common/progress.js";

const GAME_ID = "line-equation";
const params = new URLSearchParams(location.search);
const MODE = params.get("mode") === "practice" ? "practice" : "ranked";
const DEMO = params.get("demo") === "1";
const FEEDBACK_MS = 2000; // 正式挑戰：送出後顯示答案的時間（不計時）

const $ = (id) => document.getElementById(id);
const show = (id) => {
  for (const x of ["loading", "startBox", "playBox", "resultBox"]) $(x).classList.add("hidden");
  $(id).classList.remove("hidden");
  window.scrollTo(0, 0);
};

let fb = null, sc = null, pl = null;   // firebase、成績、角色模組（試玩模式不載入）
let profile = null, avatar = null;
let questions = [], idx = 0, results = [], streak = 0;
let inputs = [], active = 0;
let qStart = 0, timerId = null, locked = false, expr = "normal";

const keypad = createKeypad($("keypad"), onKey);

// ---------- 初始化 ----------
async function init() {
  if (DEMO) {
    profile = { nickname: "試玩", classId: "-", seat: 0, role: "demo" };
    avatar = { animal: ANIMAL_IDS[Math.floor(Math.random() * ANIMAL_IDS.length)] };
    $("who").textContent = "試玩模式（不存成績）";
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
      if (!g || !g.open) { location.href = "../../index.html"; return; }
      await pl.loadStats(profile); // 先算好累積統計（舊帳號會從過去紀錄補算），避免這回合被重複計算
    }
    avatar = profile.avatar || { animal: "panda", head: "gradcap", face: "glasses" };
    $("who").textContent = profile.role === "admin" ? "老師" : profile.nickname;
  }
  renderStart();
}

async function renderStart() {
  const rows = Object.keys(TYPES).map((t) => `<li>題型 ${t}：${TYPES[t].name}（${TYPES[t].count} 題${MODE === "ranked" ? `，每題 ${TYPES[t].time} 秒` : ""}）</li>`).join("");
  $("startAvatar").innerHTML = renderAvatar(avatar, "happy", 80);
  $("startTitle").textContent = MODE === "ranked" ? "直線方程式大挑戰" : "直線方程式・練習區";
  $("startRules").innerHTML = MODE === "ranked"
    ? `<ul>${rows}</ul>
       <p class="muted">每題全部格子都答對才得分：100 分＋速度加分（越快越多，最多 100 分）。時間到自動跳下一題、該題 0 分。滿分 2000 分，排行榜只留你的最高分。</p>
       <p class="muted">分數要化成最簡分數；中途離開這回合不記分。</p>`
    : `<ul>${rows}</ul><p class="muted">練習區不計時、不上排行榜。答錯時會顯示解法，看懂再按下一題。</p>`;
  $("startLevel").innerHTML = "";
  show("startBox");
  if (MODE === "ranked" && sc && profile.role !== "admin") {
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

// ---------- 出題 ----------
function showQuestion() {
  const q = questions[idx];
  locked = false;
  inputs = q.blanks.map(() => "");
  active = 0;
  setExpr("normal");
  $("qNo").textContent = `${idx + 1} / ${questions.length}`;
  $("scoreNow").textContent = MODE === "ranked" ? `${totalScore()} 分` : `答對 ${results.filter((r) => r.correct).length}`;
  $("qType").textContent = `題型 ${q.type}・${TYPES[q.type].name}`;
  $("qPrompt").innerHTML = q.promptHTML;
  $("hint").textContent = "";
  $("feedback").classList.add("hidden");
  $("blanks").innerHTML = q.blanks.map((b, i) =>
    `<button type="button" class="blank" data-i="${i}"><span class="lbl">${b.label}</span><span class="val"></span></button>`).join("");
  $("blanks").querySelectorAll(".blank").forEach((el) => el.addEventListener("click", () => {
    if (locked) return; active = +el.dataset.i; renderBlanks();
  }));
  keypad.setAllEnabled(true);
  keypad.setEnabled("none", q.allowNone);
  keypad.setEnabled("/", !q.intOnly);
  renderBlanks();
  qStart = performance.now();
  if (MODE === "ranked") { tick(); timerId = setInterval(tick, 100); }
}

function renderBlanks() {
  $("blanks").querySelectorAll(".blank").forEach((el, i) => {
    el.classList.toggle("active", i === active && !locked);
    el.querySelector(".val").innerHTML = displayInput(inputs[i]);
  });
}

function displayInput(s) {
  if (!s) return "";
  if (s === "不存在") return '<span style="font-family:var(--px);font-size:16px">不存在</span>';
  return s.replace(/-/g, "−");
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

// ---------- 鍵盤 ----------
function onKey(k) {
  if (locked) return;
  const q = questions[idx];
  let s = inputs[active];
  if (s === "不存在" && k !== "next" && k !== "submit") s = "";
  if (/^\d$/.test(k) || k === "-" || k === "/") { if (s.length < 7) s += k; }
  else if (k === "back") s = s.slice(0, -1);
  else if (k === "clear") s = "";
  else if (k === "none") s = "不存在";
  else if (k === "next") { active = (active + 1) % q.blanks.length; renderBlanks(); return; }
  else if (k === "submit") return submit();
  inputs[active] = s;
  $("hint").textContent = "";
  renderBlanks();
}

function submit() {
  const q = questions[idx];
  const res = checkAnswer(q, inputs);
  if (res.status === "hint") {
    const h = $("hint");
    h.textContent = res.message;
    const b = $("blanks"); b.classList.remove("shake"); void b.offsetWidth; b.classList.add("shake");
    if (res.message === "還有格子沒填") { active = inputs.findIndex((s) => !s); renderBlanks(); }
    return;
  }
  finishQuestion(res);
}

// ---------- 一題結束 ----------
function finishQuestion(res) {
  if (locked) return;
  locked = true;
  clearInterval(timerId);
  const q = questions[idx];
  const used = res.timeout ? q.time : Math.min(elapsed(), q.time);
  const correct = !!res.correct;
  const score = MODE === "ranked" ? scoreFor(correct, used, q.time) : 0;
  results.push({ q, inputs: inputs.slice(), correct, timeout: !!res.timeout, used, score, perBlank: res.perBlank });
  keypad.setAllEnabled(false);
  streak = correct ? streak + 1 : 0;
  showCombo();

  if (correct) { setExpr("happy", "bounce"); burstStars(); }
  else { setExpr("sad", "wobble"); const b = $("blanks"); b.classList.remove("shake"); void b.offsetWidth; b.classList.add("shake"); }

  $("blanks").querySelectorAll(".blank").forEach((el, i) => {
    el.classList.remove("active");
    el.classList.add(res.perBlank?.[i] ? "right" : "wrong");
  });
  if (MODE === "ranked") $("scoreNow").textContent = `${totalScore()} 分`;
  const ansHTML = q.blanks.map((b) => `${b.label} = ${fracHTML(b.answer)}`).join("　");
  const fbEl = $("feedback");
  fbEl.className = "feedback " + (correct ? "ok" : "bad");
  let html = `<div class="title">${correct ? `答對了！${MODE === "ranked" ? `＋${score}` : ""}` : res.timeout ? "時間到！" : "答錯了…"}</div>`;
  if (!correct) html += `<div>正確答案：${ansHTML}</div>`;
  if (MODE === "practice") {
    if (!correct) html += `<div class="explain">${q.explain.map((l) => `<div>${l}</div>`).join("")}</div>`;
    html += `<button class="btn-primary next-btn" id="nextBtn">${idx + 1 < questions.length ? "下一題" : "看結果"}</button>`;
  }
  fbEl.innerHTML = html;
  fbEl.classList.remove("hidden");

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

  if (DEMO) {
    $("resultLevel").innerHTML = MODE === "ranked" ? `這回合等級：${levelBadge(score)}` : "";
    $("resultRank").textContent = "試玩模式不存成績";
    return;
  }
  $("resultRank").textContent = "儲存成績中…";
  try {
    const details = results.map((r) => ({
      t: r.q.type, q: r.q.promptHTML.replace(/<[^>]+>/g, ""),
      a: r.inputs, ans: r.q.blanks.map((b) => answerText(b.answer)),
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
    const yours = r.timeout && r.inputs.every((s) => !s) ? "（未作答）" : r.q.blanks.map((b, j) => `${b.label} = ${displayInput(r.inputs[j]) || "（空）"}`).join("、");
    const ans = r.q.blanks.map((b) => `${b.label} = ${fracHTML(b.answer)}`).join("、");
    return `<div class="rv">
      <div><span class="mark ${r.correct ? "ok" : "bad"}">${r.correct ? "○" : "✕"}</span>${i + 1}. ${r.q.promptHTML}</div>
      <div class="line">你的答案：${yours}${r.timeout ? "（時間到）" : ""}</div>
      ${r.correct ? "" : `<div class="line">正確答案：${ans}</div>`}
      ${MODE === "ranked" ? `<div class="line">${r.score} 分・${r.used.toFixed(1)} 秒</div>` : ""}
    </div>`;
  }).join("");
}

init().catch((e) => { if (!String(e.message).includes("需要登入")) { console.error(e); $("loading").textContent = "載入失敗：" + e.message; } });

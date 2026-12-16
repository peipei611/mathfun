import { generateRound, scoreFor, answerHTML, answerList, TYPES } from "./logic.js";
import { createAnswerArea, givenHTML, givenList } from "./answer.js";
import { renderAvatar, ACCESSORIES } from "../../common/avatar.js";
import { levelFor, levelBadge } from "../../common/progress.js";
import { isGuest, enterAsGuest } from "../../common/guest.js";

const GAME_ID = "circle-line";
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
let onlyType = 0;                       // 練習區：0 全部題型、1～4 只練那一種
let qStart = 0, timerId = null, locked = false, expr = "normal";

const area = createAnswerArea(finishQuestion);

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
  $("startTitle").textContent = MODE === "ranked" ? "圓與直線大挑戰" : "圓與直線・練習區";
  $("startRules").innerHTML = MODE === "ranked"
    ? `<ul>${rows}</ul>
       <p class="muted">每題全對才得分：100 分＋速度加分（越快越多，最多 100 分）。時間到自動跳下一題、該題 0 分。滿分 2000 分${isGuest ? "" : "，排行榜只留你的最高分"}。</p>
       <p class="muted">半徑有根號時要化到最簡；選擇題點一下就送出。中途離開這回合不記分。</p>`
    : `<ul>${rows}</ul><p class="muted">練習區不計時${isGuest ? "" : "、不上排行榜"}。每題答完會顯示解法，看懂再按下一題。可以選一種題型專心練：</p>`;
  if (MODE === "practice") renderTypePick();
  $("startLevel").innerHTML = "";
  show("startBox");
  if (MODE === "ranked" && sc && profile.role !== "admin") {
    try {
      const b = await sc.myBest(GAME_ID, profile.account);
      $("startLevel").innerHTML = b ? `${levelBadge(b.score)} <span class="muted small">本期最佳 ${b.score} 分</span>` : `<span class="muted small">本期還沒挑戰，玩一次就有等級！</span>`;
    } catch (e) {}
  }
}

function renderTypePick() {
  const el = $("typePick");
  el.classList.remove("hidden");
  el.innerHTML = ["全部題型", ...Object.values(TYPES).map((t) => t.name)].map((n, i) =>
    `<button type="button" data-t="${i}" class="${i === onlyType ? "on" : ""}">${n}</button>`).join("");
  el.querySelectorAll("button").forEach((b) => b.addEventListener("click", () => { onlyType = +b.dataset.t; renderTypePick(); }));
}

$("startBtn").addEventListener("click", startRound);
$("againBtn").addEventListener("click", startRound);

function startRound() {
  questions = generateRound(MODE === "practice" ? onlyType : 0);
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
  setExpr("normal");
  $("qNo").textContent = `${idx + 1} / ${questions.length}`;
  $("scoreNow").textContent = MODE === "ranked" ? `${totalScore()} 分` : `答對 ${results.filter((r) => r.correct).length}`;
  $("qType").textContent = `題型 ${q.type}・${TYPES[q.type].name}`;
  $("qPrompt").innerHTML = q.promptHTML;
  $("feedback").classList.add("hidden");
  area.showQuestion(q);
  qStart = performance.now();
  if (MODE === "ranked") { tick(); timerId = setInterval(tick, 100); }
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

// ---------- 一題結束 ----------
function finishQuestion(res) {
  if (locked) return;
  locked = true;
  clearInterval(timerId);
  const q = questions[idx];
  const used = res.timeout ? q.time : Math.min(elapsed(), q.time);
  const correct = !!res.correct;
  const score = MODE === "ranked" ? scoreFor(correct, used, q.time) : 0;
  results.push({ q, inputs: area.inputs(), chosen: area.chosen(), correct, timeout: !!res.timeout, used, score });
  area.lock(res);
  streak = correct ? streak + 1 : 0;
  showCombo();

  if (correct) { setExpr("happy", "bounce"); burstStars(); }
  else setExpr("sad", "wobble");

  if (MODE === "ranked") $("scoreNow").textContent = `${totalScore()} 分`;
  const fbEl = $("feedback");
  fbEl.className = "feedback " + (correct ? "ok" : "bad");
  let html = `<div class="title">${correct ? `答對了！${MODE === "ranked" ? `＋${score}` : ""}` : res.timeout ? "時間到！" : "答錯了…"}</div>`;
  if (!correct) html += `<div>正確答案：${answerHTML(q)}</div>`;
  if (MODE === "practice") {
    html += `<div class="explain">${q.explain.map((l) => `<div>${l}</div>`).join("")}</div>`;
    html += `<button class="btn-primary next-btn" id="nextBtn">${idx + 1 < questions.length ? "下一題" : "看結果"}</button>`;
  }
  fbEl.innerHTML = html;
  fbEl.classList.remove("hidden");

  if (MODE === "practice") $("nextBtn").addEventListener("click", next);
  else setTimeout(next, FEEDBACK_MS);
  fbEl.scrollIntoView({ block: "nearest", behavior: "smooth" });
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

  if (isGuest) {
    $("resultLevel").innerHTML = MODE === "ranked" ? `這回合等級：${levelBadge(score)}` : "";
    $("resultRank").textContent = "訪客模式不會儲存成績";
    return;
  }
  $("resultRank").textContent = "儲存成績中…";
  try {
    const details = results.map((r) => ({
      t: r.q.type, q: r.q.promptText,
      a: givenList(r.q, r.inputs, r.chosen), ans: answerList(r.q),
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
    return `<div class="rv">
      <div><span class="mark ${r.correct ? "ok" : "bad"}">${r.correct ? "○" : "✕"}</span>${i + 1}. ${r.q.promptHTML}</div>
      <div class="line">你的答案：${givenHTML(r.q, r.inputs, r.chosen)}${r.timeout ? "（時間到）" : ""}</div>
      ${r.correct ? "" : `<div class="line">正確答案：${answerHTML(r.q)}</div>`}
      ${MODE === "ranked" ? `<div class="line">${r.score} 分・${r.used.toFixed(1)} 秒</div>` : ""}
    </div>`;
  }).join("");
}

init().catch((e) => { if (!String(e.message).includes("需要登入")) { console.error(e); $("loading").textContent = "載入失敗：" + e.message; } });

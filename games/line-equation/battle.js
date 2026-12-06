// 直線方程式・雙人對戰（同步作答：兩人都送出或時間到才一起跳下一題）
import { generateBattleRound, checkAnswer, answerText, fracHTML, TYPES, battleOutcome } from "./logic.js";
import { createKeypad } from "../../common/keypad.js";
import { renderAvatar, ACCESSORIES } from "../../common/avatar.js";
import { levelBadge } from "../../common/progress.js";
import * as fb from "../../common/firebase.js";
import * as sc from "../../common/scores.js";
import * as pl from "../../common/player.js";
import * as B from "../../common/battle.js";

const GAME_ID = "line-equation";
const REVEAL_MS = 1800;      // 兩人都答完後顯示結果的時間
const BEAT_MS = 4000;        // 心跳間隔
const LOST_MS = 15000;       // 對手多久沒心跳算離開

const $ = (id) => document.getElementById(id);
const BOXES = ["loading", "lobbyBox", "waitBox", "playBox", "resultBox", "abortBox"];
const show = (id) => { for (const x of BOXES) $(x).classList.add("hidden"); $(id).classList.remove("hidden"); window.scrollTo(0, 0); };

let profile, myBest = null;
let code = null, role = null, room = null, unsub = null;
let questions = [], idx = -1, phase = "idle";   // phase: answer / waitOpp / reveal / done
let inputs = [], active = 0, qStart = 0, timerId = null, locked = true;
let beatN = 0, beatTimer = null, oppBeat = -1, oppBeatAt = 0, waitTimer = null;
let ended = false;

const keypad = createKeypad($("keypad"), onKey);
const opp = () => (role === "h" ? "g" : "h");
const meInfo = () => (role === "h" ? room.host : room.guest);
const oppInfo = () => (role === "h" ? room.guest : room.host);

// ---------- 初始化 ----------
async function init() {
  const r = await fb.requireLogin();
  profile = r.profile;
  if (profile.role === "admin") { $("lobbyMsg").textContent = "老師帳號不能參加對戰，請用學生帳號測試"; }
  else {
    if (!profile.avatar) { location.href = "../../index.html"; return; }
    const g = (await fb.loadGames()).find((x) => x.id === GAME_ID);
    if (!g || !g.open) { location.href = "../../index.html"; return; }
  }
  $("who").textContent = profile.nickname || "老師";
  try { const b = await sc.myBest(GAME_ID, profile.account); myBest = b ? b.score : null; } catch (e) {}
  if (profile.role !== "admin") await pl.loadStats(profile);
  show("lobbyBox");
}

function lobby(msg = "") {
  cleanup();
  $("lobbyMsg").textContent = msg;
  $("codeInput").value = "";
  show("lobbyBox");
}

function cleanup() {
  if (unsub) unsub(); unsub = null;
  clearInterval(beatTimer); clearInterval(timerId); clearInterval(waitTimer);
  code = role = room = null; idx = -1; phase = "idle"; ended = false; oppBeat = -1;
}

const busy = (on) => { $("createBtn").disabled = on; $("joinBtn").disabled = on; };

$("createBtn").onclick = async () => {
  if (profile.role === "admin") return;
  busy(true); $("lobbyMsg").textContent = "";
  try {
    const qs = generateBattleRound();
    code = await B.createRoom(GAME_ID, B.playerInfo(profile, myBest), qs);
    role = "h";
    $("roomCode").textContent = code;
    $("waitAvatar").innerHTML = renderAvatar(profile.avatar, "normal", 110);
    show("waitBox");
    const until = Date.now() + B.ROOM_WAIT_MS;
    const tick = () => {
      const s = Math.max(0, Math.ceil((until - Date.now()) / 1000));
      $("waitTimer").textContent = `房間還有 ${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")} 失效`;
      if (s <= 0 && room?.status === "waiting") { B.setRoomStatus(code, "expired").catch(() => {}); lobby("2 分鐘內沒有人加入，房間已失效"); }
    };
    tick(); waitTimer = setInterval(tick, 500);
    listen();
  } catch (e) { $("lobbyMsg").textContent = e.message || "建立房間失敗"; }
  busy(false);
};

$("cancelBtn").onclick = async () => {
  if (code && room?.status === "waiting") await B.setRoomStatus(code, "cancelled").catch(() => {});
  lobby();
};

$("joinBtn").onclick = async () => {
  if (profile.role === "admin") return;
  const c = $("codeInput").value.trim();
  busy(true); $("lobbyMsg").textContent = "";
  try {
    await B.joinRoom(c, GAME_ID, B.playerInfo(profile, myBest));
    code = c; role = "g";
    listen();
  } catch (e) { $("lobbyMsg").textContent = e.message || "加入失敗"; }
  busy(false);
};
$("codeInput").addEventListener("keydown", (e) => { if (e.key === "Enter") $("joinBtn").click(); });

$("againBtn").onclick = () => lobby();
$("abortBack").onclick = () => lobby();

// ---------- 房間即時同步 ----------
function listen() {
  unsub = B.watchRoom(code, (r) => {
    const prev = room;
    room = r;
    if (r.status === "playing" && (!prev || prev.status !== "playing")) startMatch();
    if (r.status === "aborted" && !ended) return abort("對手離開了對戰，這場不計分。");
    if (r.status !== "playing" && r.status !== "finished") return;
    // 對手心跳
    const ob = r.beat?.[opp()] ?? 0;
    if (ob !== oppBeat) { oppBeat = ob; oppBeatAt = Date.now(); }
    onRoomUpdate();
  });
}

function startMatch() {
  clearInterval(waitTimer);
  questions = JSON.parse(room.questions);
  oppBeatAt = Date.now();
  beatTimer = setInterval(() => {
    beatN++; B.sendBeat(code, role, beatN).catch(() => {});
    if (!ended && room?.status === "playing" && Date.now() - oppBeatAt > LOST_MS) {
      B.setRoomStatus(code, "aborted").catch(() => {});
      abort("對手斷線了，這場不計分。");
    }
  }, BEAT_MS);
  show("playBox");
  renderSides();
  showQuestion(0);
}

function abort(msg) {
  if (ended) return;
  ended = true;
  $("abortMsg").textContent = msg;
  const c = code; cleanup(); code = c;
  show("abortBox");
}

// 中途離開：盡量通知對手（關閉分頁時不一定送得出去，對手也會從心跳發現）
window.addEventListener("pagehide", () => { if (code && room?.status === "playing" && !ended) B.setRoomStatus(code, "aborted").catch(() => {}); });
window.addEventListener("beforeunload", (e) => { if (code && room?.status === "playing" && !ended) { e.preventDefault(); e.returnValue = ""; } });

// ---------- 雙方資訊 ----------
const resOf = (who, i) => room?.res?.[who]?.[i];
const correctCount = (who, upto) => { let n = 0; for (let i = 0; i < upto; i++) if (resOf(who, i)?.ok) n++; return n; };
let exprMe = "normal", exprOpp = "normal";

function sideHTML(info, who, expr, isMe, revealedUpto) {
  const st = isMe ? (phase === "waitOpp" ? "等待對手作答…" : "")
    : (phase === "answer" && resOf(who, idx) ? "對手已作答" : phase === "answer" ? "作答中…" : "");
  return `<div class="nm">${fb.esc(info.nickname)}</div>
    ${renderAvatar(info.avatar, expr, 70)}
    <div>${levelBadge(info.best, { empty: '<span class="muted small">本期未挑戰</span>' })}</div>
    <div class="sc">答對 ${correctCount(who, revealedUpto)}</div>
    <div class="st ${st === "對手已作答" ? "done" : ""}">${st}</div>`;
}

function renderSides(anim = {}) {
  const upto = phase === "reveal" || phase === "done" ? idx + 1 : idx;
  $("meSide").className = "vs-side me";
  $("meSide").innerHTML = sideHTML(meInfo(), role, exprMe, true, upto);
  $("oppSide").className = "vs-side";
  $("oppSide").innerHTML = room.guest ? sideHTML(oppInfo(), opp(), exprOpp, false, upto) : "";
  if (phase === "reveal") {
    for (const [el, who] of [["meSide", role], ["oppSide", opp()]]) {
      const ok = resOf(who, idx)?.ok;
      $(el).insertAdjacentHTML("beforeend", `<span class="mark ${ok ? "ok" : "bad"}">${ok ? "○" : "✕"}</span>`);
      const av = $(el).querySelector(".avatar");
      if (av && anim[el]) av.classList.add(anim[el]);
    }
  }
}

// ---------- 出題與作答 ----------
function showQuestion(i) {
  idx = i; phase = "answer"; locked = false;
  exprMe = exprOpp = "normal";
  const q = questions[i];
  inputs = q.blanks.map(() => ""); active = 0;
  $("qNo").textContent = `${i + 1}/${questions.length}`;
  $("qType").textContent = `題型 ${q.type}・${TYPES[q.type].name}`;
  $("qPrompt").innerHTML = q.promptHTML;
  $("hint").textContent = "";
  $("feedback").classList.add("hidden");
  $("blanks").innerHTML = q.blanks.map((b, k) =>
    `<button type="button" class="blank" data-i="${k}"><span class="lbl">${b.label}</span><span class="val"></span></button>`).join("");
  $("blanks").querySelectorAll(".blank").forEach((el) => el.addEventListener("click", () => { if (!locked) { active = +el.dataset.i; renderBlanks(); } }));
  keypad.setAllEnabled(true);
  keypad.setEnabled("none", q.allowNone);
  keypad.setEnabled("/", !q.intOnly);
  renderBlanks(); renderSides();
  qStart = performance.now();
  clearInterval(timerId); tick(); timerId = setInterval(tick, 100);
}

function renderBlanks() {
  $("blanks").querySelectorAll(".blank").forEach((el, k) => {
    el.classList.toggle("active", k === active && !locked);
    el.querySelector(".val").innerHTML = displayInput(inputs[k]);
  });
}
const displayInput = (s) => !s ? "" : s === "不存在" ? '<span style="font-family:var(--px);font-size:16px">不存在</span>' : s.replace(/-/g, "−");
const elapsed = () => (performance.now() - qStart) / 1000;

function tick() {
  if (phase !== "answer" && phase !== "waitOpp") return;
  const q = questions[idx];
  const remain = Math.max(0, q.time - elapsed());
  $("timerBar").style.width = (remain / q.time) * 100 + "%";
  $("timerBar").classList.toggle("low", remain <= 5);
  $("timerText").textContent = phase === "answer" ? `剩 ${Math.ceil(remain)} 秒` : "";
  if (remain <= 0 && phase === "answer") myResult({ timeout: true });
}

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
  else if (k === "submit") {
    const res = checkAnswer(q, inputs);
    if (res.status === "hint") {
      $("hint").textContent = res.message;
      const b = $("blanks"); b.classList.remove("shake"); void b.offsetWidth; b.classList.add("shake");
      if (res.message === "還有格子沒填") { active = inputs.findIndex((x) => !x); renderBlanks(); }
      return;
    }
    return myResult(res);
  }
  inputs[active] = s;
  $("hint").textContent = "";
  renderBlanks();
}

async function myResult(res) {
  if (locked) return;
  locked = true;
  const q = questions[idx];
  const sec = res.timeout ? q.time : Math.round(Math.min(elapsed(), q.time) * 10) / 10;
  const r = { ok: !!res.correct, sec, a: inputs.slice(), to: !!res.timeout };
  keypad.setAllEnabled(false);
  $("blanks").querySelectorAll(".blank").forEach((el, k) => { el.classList.remove("active"); el.classList.add(res.perBlank?.[k] ? "right" : "wrong"); });
  phase = "waitOpp";
  $("timerText").textContent = "";
  renderSides();
  try { await B.submitResult(code, role, idx, r); }
  catch (e) { $("hint").textContent = "網路不穩，正在重試…"; setTimeout(() => B.submitResult(code, role, idx, r).catch(() => {}), 1500); }
}

// 房間資料更新時：雙方都答完就揭曉，再進下一題
function onRoomUpdate() {
  if (ended || idx < 0) return;
  if (phase === "answer") { renderSides(); return; }
  if (phase === "waitOpp" && resOf(role, idx) && resOf(opp(), idx)) reveal();
}

function reveal() {
  phase = "reveal";
  clearInterval(timerId);
  const q = questions[idx];
  const me = resOf(role, idx), op = resOf(opp(), idx);
  exprMe = me.ok ? "happy" : "sad"; exprOpp = op.ok ? "happy" : "sad";
  renderSides({ meSide: me.ok ? "bounce" : "wobble", oppSide: op.ok ? "bounce" : "wobble" });
  const ans = q.blanks.map((b) => `${b.label} = ${fracHTML(b.answer)}`).join("　");
  const fbEl = $("feedback");
  fbEl.className = "feedback " + (me.ok ? "ok" : "bad");
  fbEl.innerHTML = `<div class="title">${me.ok ? "答對了！" : me.to ? "時間到！" : "答錯了…"}</div>
    <div>你 ${me.sec} 秒・對手 ${op.ok ? "答對" : "答錯"} ${op.sec} 秒</div>
    ${me.ok ? "" : `<div>正確答案：${ans}</div>`}`;
  fbEl.classList.remove("hidden");
  setTimeout(() => {
    if (ended) return;
    if (idx + 1 < questions.length) showQuestion(idx + 1);
    else endMatch();
  }, REVEAL_MS);
}

// ---------- 結束 ----------
const summaryOf = (who) => {
  let correct = 0, time = 0;
  for (let i = 0; i < questions.length; i++) { const r = resOf(who, i); if (r?.ok) correct++; time += r?.sec || 0; }
  return { correct, time: Math.round(time * 10) / 10 };
};

async function endMatch() {
  phase = "done"; ended = true;
  const summary = { h: summaryOf("h"), g: summaryOf("g") };
  const outcome = battleOutcome(summary.h, summary.g);          // 以房主角度
  const mine = role === "h" ? outcome : -outcome;
  show("resultBox");
  const t = $("resultTitle");
  t.textContent = mine > 0 ? "勝利！" : mine === 0 ? "平手" : "落敗…";
  t.className = "battle-title " + (mine > 0 ? "win" : mine === 0 ? "draw" : "lose");
  const me = summary[role], op = summary[opp()];
  const side = (id, info, s, expr, win) => `<div id="${id}" class="vs-side ${win ? "winner" : ""}"><div class="nm">${fb.esc(info.nickname)}</div>${renderAvatar(info.avatar, expr, 80)}<div class="sc">答對 ${s.correct}/${questions.length}</div><div class="small muted">${s.time} 秒</div></div>`;
  $("resMe").outerHTML = side("resMe", meInfo(), me, mine >= 0 ? "happy" : "sad", mine > 0);
  $("resOpp").outerHTML = side("resOpp", oppInfo(), op, mine <= 0 ? "happy" : "sad", mine < 0);
  renderReview();
  $("resultPts").textContent = "計算積分中…";
  $("resultUnlock").innerHTML = "";

  try {
    let id = room.resultId;
    if (role === "h" && !id) id = await B.finishBattle(room, summary, outcome);
    if (!id) id = await waitResultId();
    clearInterval(beatTimer);
    const battle = await B.loadBattle(id);
    const unlocked = await B.applyMyResult(battle, role, profile);
    const pts = role === "h" ? battle.hPts : battle.gPts;
    $("resultPts").innerHTML = battle.counted ? `<b class="px">對戰積分 +${pts}</b>` : `這場不計分：${fb.esc(battle.reason)}`;
    if (unlocked.length) {
      $("resultUnlock").innerHTML = `<div class="unlock-box"><div class="t">獲得新配件！</div><div class="unlock-items">
        ${unlocked.map((u) => `<div>${renderAvatar({ ...profile.avatar, [ACCESSORIES[u].slot]: u }, "happy", 72)}${ACCESSORIES[u].name}</div>`).join("")}
        </div><div class="muted small">到首頁「更換裝扮」就能戴上</div></div>`;
    }
  } catch (e) {
    console.error(e);
    $("resultPts").innerHTML = `<span style="color:var(--bad)">${e.message === "timeout" ? "對手那邊沒有回應，這場不計分" : "積分儲存失敗（" + (e.code || e.message) + "）"}</span>`;
  }
  if (unsub) unsub(); unsub = null; clearInterval(beatTimer);
}

function waitResultId() {
  return new Promise((resolve, reject) => {
    const start = Date.now();
    const iv = setInterval(() => {
      if (room?.resultId) { clearInterval(iv); resolve(room.resultId); }
      else if (room?.status === "aborted" || Date.now() - start > 20000) { clearInterval(iv); reject(new Error("timeout")); }
    }, 300);
  });
}

function renderReview() {
  $("review").innerHTML = questions.map((q, i) => {
    const me = resOf(role, i) || {}, op = resOf(opp(), i) || {};
    const ans = q.blanks.map((b) => `${b.label} = ${fracHTML(b.answer)}`).join("、");
    const mk = (r) => `<span class="mark ${r.ok ? "ok" : "bad"}">${r.ok ? "○" : "✕"}</span>${r.sec ?? "-"} 秒`;
    return `<div class="rv">
      <div>${i + 1}. ${q.promptHTML}</div>
      <div class="line">正確答案：${ans}</div>
      <div class="line">你：${mk(me)}　對手：${mk(op)}</div>
    </div>`;
  }).join("");
}

init().catch((e) => { if (!String(e.message).includes("需要登入")) { console.error(e); $("loading").textContent = "載入失敗：" + e.message; } });

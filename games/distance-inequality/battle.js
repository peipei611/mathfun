// 距離與不等式・雙人對戰（同步作答：兩人都送出或時間到才一起跳下一題）
import {
  generateBattleRound, checkAnswer, checkRegion, radicalHTML, inputHTML, regionIndexAt, stylesText, TYPES, battleOutcome,
  choiceLabel, checkChoice,
} from "./logic.js";
import { planeSVG, toMath, setLineStyle, answerStyles, LINE_COLORS } from "./plane.js";
import { createKeypad } from "../../common/keypad.js";
import { renderAvatar, ACCESSORIES } from "../../common/avatar.js";
import { levelBadge } from "../../common/progress.js";
import * as fb from "../../common/firebase.js";
import * as sc from "../../common/scores.js";
import * as pl from "../../common/player.js";
import * as B from "../../common/battle.js";

const GAME_ID = "distance-inequality";
const REVEAL_MS = 1800;      // 兩人都答完後顯示結果的時間
const BEAT_MS = 4000;        // 心跳間隔
const LOST_MS = 15000;       // 對手多久沒心跳算離開

const $ = (id) => document.getElementById(id);
const BOXES = ["loading", "lobbyBox", "waitBox", "playBox", "resultBox", "abortBox"];
const show = (id) => { for (const x of BOXES) $(x).classList.add("hidden"); $(id).classList.remove("hidden"); window.scrollTo(0, 0); };

let profile, myBest = null;
let code = null, role = null, room = null, unsub = null;
let questions = [], idx = -1, phase = "idle";   // phase: answer / waitOpp / reveal / done
let input = "", chosen = -1, picks = [], choice = null, qStart = 0, timerId = null, locked = true;
let beatN = 0, beatTimer = null, oppBeat = -1, oppBeatAt = 0, waitTimer = null;
let ended = false;

const keypad = createKeypad($("keypad"), onKey, {
  layout: [["7", "8", "9", "back"], ["4", "5", "6", "clear"], ["1", "2", "3", "sqrt"], ["0", "/"]],
});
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
  $("qNo").textContent = `${i + 1}/${questions.length}`;
  $("qType").textContent = `題型 ${q.type}・${TYPES[q.type].name}`;
  $("qPrompt").innerHTML = q.promptHTML;
  $("hint").textContent = "";
  $("feedback").classList.add("hidden");
  const isKeypad = q.input === "keypad";
  $("keypadArea").classList.toggle("hidden", !isKeypad);
  $("keypad").classList.toggle("hidden", !isKeypad);
  $("planeArea").classList.toggle("hidden", q.input !== "region");
  $("choiceArea").classList.toggle("hidden", q.input !== "choice");
  if (q.systemHTML) {
    $("qSystem").innerHTML = `<span class="brace">{</span><span class="eqs">${q.systemHTML.map((h, k) =>
      `<span class="eq"><span class="ltag" style="background:${LINE_COLORS[k]}">L${k ? "₂" : "₁"}</span>${h}</span>`).join("")}</span>`;
    $("qSystem").classList.remove("hidden");
  } else $("qSystem").classList.add("hidden");
  input = ""; chosen = -1; picks = []; choice = null;
  if (isKeypad) {
    $("blanks").innerHTML = `<div class="blank active"><span class="lbl">距離</span><span class="val"></span></div>`;
    keypad.setAllEnabled(true);
    renderInput();
  } else if (q.input === "choice") showChoices(q);
  else showPlane(q);
  renderSides();
  qStart = performance.now();
  clearInterval(timerId); tick(); timerId = setInterval(tick, 100);
}

function renderInput() { $("blanks").querySelector(".val").innerHTML = inputHTML(input); }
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

function shake(id) { const b = $(id); b.classList.remove("shake"); void b.offsetWidth; b.classList.add("shake"); }

function onKey(k) {
  if (locked || questions[idx]?.input !== "keypad") return;
  if (/^\d$/.test(k)) { if (input.length < 9) input += k; }
  else if (k === "/") { if (!input.includes("/") && input.length < 9) input += "/"; }
  else if (k === "sqrt") { if (input.length < 9) input += "√"; }
  else if (k === "back") input = input.slice(0, -1);
  else if (k === "clear") input = "";
  else if (k === "submit") {
    const res = checkAnswer(questions[idx], input);
    if (res.status === "hint") { $("hint").textContent = res.message; shake("blanks"); return; }
    return myResult(res);
  } else return;
  $("hint").textContent = "";
  renderInput();
}

// ---------- 點圖題 ----------
function setTapHint(text, cls = "") { const h = $("tapHint"); h.textContent = text; h.className = "tap-hint " + cls; }
const stylesReady = () => picks.every(Boolean);

function showPlane(q) {
  picks = q.lines.map(() => null);
  $("planeBox").innerHTML = planeSVG(q, q.withStyle ? q.lines.map(() => "none") : answerStyles(q));
  setTapHint("點一下選取區域，同一塊再點一下送出");
  const sp = $("stylePick");
  if (q.withStyle) {
    const one = q.lines.length === 1;
    sp.innerHTML = `<div class="muted small">邊界線要怎麼畫？</div>` + q.lines.map((L, k) => `
      <div class="style-row"><span class="lbl" style="background:${one ? "#23305a" : LINE_COLORS[k]}">${one ? "邊界" : "L" + (k ? "₂" : "₁")}</span>
        <button type="button" data-line="${k}" data-v="solid">實線 ───</button>
        <button type="button" data-line="${k}" data-v="dash">虛線 - - -</button></div>`).join("");
    sp.classList.remove("hidden");
    sp.querySelectorAll("button").forEach((b) => b.addEventListener("click", () => pickStyle(+b.dataset.line, b.dataset.v)));
  } else sp.classList.add("hidden");
  const svg = $("planeBox").querySelector("svg");
  svg.addEventListener("pointerdown", (e) => onPlaneTap(e, svg));
  svg.addEventListener("pointermove", (e) => {
    if (locked || e.pointerType !== "mouse") return;
    const { x, y } = toMath(svg, e);
    const k = regionIndexAt(q, x, y);
    svg.querySelectorAll(".region").forEach((el, j) => el.classList.toggle("hover", j === k && j !== chosen));
  });
  svg.addEventListener("pointerleave", () => svg.querySelectorAll(".region").forEach((el) => el.classList.remove("hover")));
}

function onPlaneTap(e, svg) {
  if (locked) return;
  const q = questions[idx];
  const { x, y } = toMath(svg, e);
  const k = regionIndexAt(q, x, y);
  if (k < 0) return;
  if (k === chosen) {
    if (q.withStyle && !stylesReady()) { setTapHint("先選好邊界的實線／虛線，再點一次送出", "warn"); shake("stylePick"); return; }
    return myResult(checkRegion(q, chosen, picks));
  }
  chosen = k;
  svg.querySelectorAll(".region").forEach((el, j) => { el.classList.toggle("sel", j === k); el.classList.remove("hover"); });
  if (q.withStyle && !stylesReady()) setTapHint("已選取。也要選好邊界畫法，再點這塊一次送出", "go");
  else setTapHint("再點一次這一塊就送出", "go");
}

function pickStyle(k, v) {
  if (locked) return;
  picks[k] = v;
  $("stylePick").querySelectorAll(`button[data-line="${k}"]`).forEach((x) => x.classList.toggle("on", x.dataset.v === v));
  setLineStyle($("planeBox").querySelector("svg"), k, v);
  if (chosen >= 0 && stylesReady()) setTapHint("再點一次選取的區域就送出", "go");
}

// ---------- 選擇題（題型 5）：點一下就送出 ----------
function showChoices(q) {
  $("choiceArea").innerHTML = q.choices.map(([v, label]) => `<button type="button" data-v="${v}">${label}</button>`).join("");
  $("choiceArea").querySelectorAll("button").forEach((b) => b.addEventListener("click", () => {
    if (locked) return;
    choice = b.dataset.v;
    b.classList.add("sel");
    $("choiceArea").querySelectorAll("button").forEach((x) => (x.disabled = true));
    myResult(checkChoice(q, choice));
  }));
}

// 揭曉時把正確答案畫出來
function showAnswer(q) {
  if (q.input === "keypad") return `正確答案：<span class="math">${radicalHTML(q.answer)}</span>`;
  if (q.input === "choice") {
    $("choiceArea").querySelectorAll("button").forEach((b) => {
      b.disabled = true;
      if (b.dataset.v === q.answer) b.classList.add("right");
      else if (b.dataset.v === choice) b.classList.add("wrong");
    });
    return `正確答案：${choiceLabel(q, q.answer)}`;
  }
  const ans = answerStyles(q);
  $("planeBox").innerHTML = planeSVG(q, ans, { right: q.answer, wrong: chosen >= 0 && chosen !== q.answer ? chosen : undefined });
  if (q.withStyle) {
    $("stylePick").querySelectorAll("button").forEach((b) => {
      const k = +b.dataset.line;
      b.classList.remove("on");
      if (b.dataset.v === ans[k]) b.classList.add("right");
      else if (picks[k] === b.dataset.v) b.classList.add("wrong");
    });
  }
  setTapHint("");
  return "綠色是正確的解區域" + (q.withStyle ? `；邊界：${stylesText(q, ans)}` : "");
}

async function myResult(res) {
  if (locked) return;
  locked = true;
  const q = questions[idx];
  const sec = res.timeout ? q.time : Math.round(Math.min(elapsed(), q.time) * 10) / 10;
  const r = { ok: !res.timeout && !!res.correct, sec, to: !!res.timeout,
    a: q.input === "keypad" ? input : q.input === "choice" ? (choice || "") : JSON.stringify({ region: chosen, styles: picks }) };
  keypad.setAllEnabled(false);
  if (q.input === "keypad") {
    const b = $("blanks").querySelector(".blank");
    b.classList.remove("active"); b.classList.add(r.ok ? "right" : "wrong");
  } else if (q.input === "choice") $("choiceArea").querySelectorAll("button").forEach((x) => (x.disabled = true));
  else setTapHint(r.to ? "" : "已送出", "go");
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
  const ans = showAnswer(q);
  const fbEl = $("feedback");
  fbEl.className = "feedback " + (me.ok ? "ok" : "bad");
  fbEl.innerHTML = `<div class="title">${me.ok ? "答對了！" : me.to ? "時間到！" : "答錯了…"}</div>
    <div>你 ${me.sec} 秒・對手 ${op.ok ? "答對" : "答錯"} ${op.sec} 秒</div>
    ${me.ok ? "" : `<div>${ans}</div>`}`;
  fbEl.classList.remove("hidden");
  if (q.input === "region") fbEl.scrollIntoView({ block: "nearest", behavior: "smooth" });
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
    const ans = q.input === "keypad" ? `<span class="math">${radicalHTML(q.answer)}</span>`
      : q.input === "choice" ? choiceLabel(q, q.answer)
      : q.withStyle ? `邊界 ${stylesText(q, answerStyles(q))}` : "";
    const pic = q.input === "region" ? `<div class="rv-planes">${planeSVG(q, answerStyles(q), { right: q.answer }, true)}</div>` : "";
    const sys = q.systemHTML ? `<div class="line">${q.systemHTML.join("，")}</div>` : "";
    const mk = (r) => `<span class="mark ${r.ok ? "ok" : "bad"}">${r.ok ? "○" : "✕"}</span>${r.sec ?? "-"} 秒`;
    return `<div class="rv">
      <div>${i + 1}. ${q.promptHTML}</div>
      ${sys}
      ${ans ? `<div class="line">正確答案：${ans}</div>` : ""}
      ${pic}
      <div class="line">你：${mk(me)}　對手：${mk(op)}</div>
    </div>`;
  }).join("");
}

init().catch((e) => { if (!String(e.message).includes("需要登入")) { console.error(e); $("loading").textContent = "載入失敗：" + e.message; } });

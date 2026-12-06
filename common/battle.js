// 共用：雙人對戰的房間、結果、對戰排行榜（新遊戲的對戰頁面也可以直接用）
import {
  db, doc, getDoc, setDoc, updateDoc, addDoc, collection, query, where, getDocs,
  serverTimestamp, onSnapshot, runTransaction, Timestamp, increment, getSeason,
} from "./firebase.js";
import { loadStats } from "./player.js";
import { newlyUnlocked } from "./progress.js";

export const BATTLE_POINTS = { win: 10, draw: 5, loss: 1 };
export const DAILY_PAIR_LIMIT = 3;     // 同一對同學每天最多算幾場
export const DAILY_PLAYER_LIMIT = 10;  // 每人每天最多算幾場
export const ROOM_WAIT_MS = 120000;    // 2 分鐘沒人加入就失效

export const todayStr = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Taipei" });

export function playerInfo(profile, best) {
  return {
    uid: profile.uid, account: profile.account, classId: profile.classId,
    nickname: profile.nickname || "", avatar: profile.avatar || null, best: best ?? null,
  };
}

const roomRef = (code) => doc(db, "rooms", code);

function roomActive(r) {
  const exp = r.expireAt?.toMillis ? r.expireAt.toMillis() : 0;
  if (r.status === "waiting") return exp > Date.now();
  if (r.status === "playing") return exp + 30 * 60000 > Date.now();
  return false;
}

// 建立房間，回傳 4 位數房號
export async function createRoom(gameId, me, questions) {
  for (let tries = 0; tries < 25; tries++) {
    const code = String(1000 + Math.floor(Math.random() * 9000));
    const snap = await getDoc(roomRef(code));
    if (snap.exists() && roomActive(snap.data())) continue;
    await setDoc(roomRef(code), {
      code, gameId, status: "waiting", host: me, guest: null,
      questions: JSON.stringify(questions), res: { h: {}, g: {} }, beat: { h: 0, g: 0 },
      createdAt: serverTimestamp(), expireAt: Timestamp.fromMillis(Date.now() + ROOM_WAIT_MS), resultId: null,
    });
    return code;
  }
  throw new Error("目前房間太多，請稍後再試");
}

// 加入房間；錯誤時丟出中文訊息
export async function joinRoom(code, gameId, me) {
  if (!/^\d{4}$/.test(code)) throw new Error("房號是 4 位數字");
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(roomRef(code));
    if (!snap.exists()) throw new Error("找不到這個房間，請確認房號");
    const r = snap.data();
    if (r.gameId !== gameId) throw new Error("這是別的遊戲的房間");
    if (r.status !== "waiting" || r.guest) throw new Error("這個房間已經開始或結束了");
    if (!roomActive(r)) throw new Error("這個房間已經失效了");
    if (r.host.account === me.account) throw new Error("不能加入自己建的房間");
    tx.update(roomRef(code), { guest: me, status: "playing", startedAt: serverTimestamp() });
  });
}

export const watchRoom = (code, cb) => onSnapshot(roomRef(code), (s) => s.exists() && cb(s.data()));
export const submitResult = (code, role, i, r) => updateDoc(roomRef(code), { [`res.${role}.${i}`]: r });
export const sendBeat = (code, role, n) => updateDoc(roomRef(code), { [`beat.${role}`]: n });
export const setRoomStatus = (code, status) => updateDoc(roomRef(code), { status });

// 由房主寫入對戰結果（判斷今天是否還能計分），回傳紀錄 id
export async function finishBattle(room, summary, outcome) {
  const date = todayStr();
  const season = await getSeason();
  const h = room.host.account, g = room.guest.account;
  const pair = [h, g].sort().join("_");
  const snap = await getDocs(query(collection(db, "battles"), where("date", "==", date)));
  let pairN = 0, hN = 0, gN = 0;
  snap.forEach((d) => {
    const x = d.data();
    if (!x.counted) return;
    if (x.pair === pair) pairN++;
    if (x.players.includes(h)) hN++;
    if (x.players.includes(g)) gN++;
  });
  let reason = "";
  if (pairN >= DAILY_PAIR_LIMIT) reason = `你們今天已經對戰計分 ${DAILY_PAIR_LIMIT} 場了`;
  else if (hN >= DAILY_PLAYER_LIMIT) reason = `${room.host.nickname} 今天已經計分 ${DAILY_PLAYER_LIMIT} 場了`;
  else if (gN >= DAILY_PLAYER_LIMIT) reason = `${room.guest.nickname} 今天已經計分 ${DAILY_PLAYER_LIMIT} 場了`;
  const counted = !reason;
  const pts = (o) => (o > 0 ? BATTLE_POINTS.win : o === 0 ? BATTLE_POINTS.draw : BATTLE_POINTS.loss);
  const rec = {
    gameId: room.gameId, season, date, code: room.code, counted, reason,
    players: [h, g], pair,
    host: { account: h, classId: room.host.classId, nickname: room.host.nickname, correct: summary.h.correct, time: summary.h.time },
    guest: { account: g, classId: room.guest.classId, nickname: room.guest.nickname, correct: summary.g.correct, time: summary.g.time },
    winner: outcome > 0 ? "host" : outcome < 0 ? "guest" : "draw",
    hPts: counted ? pts(outcome) : 0, gPts: counted ? pts(-outcome) : 0,
    detail: JSON.stringify({ h: room.res.h, g: room.res.g }),
    createdAt: serverTimestamp(),
  };
  const ref = await addDoc(collection(db, "battles"), rec);
  await updateDoc(roomRef(room.code), { status: "finished", resultId: ref.id });
  return ref.id;
}

export async function loadBattle(id) {
  const snap = await getDoc(doc(db, "battles", id));
  return snap.exists() ? { id, ...snap.data() } : null;
}

export const bbDocId = (gameId, season, account) => `${gameId}__${String(season).replace(/\//g, "-")}__${account}`;

// 每個人各自把結果加到自己的對戰積分和統計；回傳新解鎖的配件
export async function applyMyResult(battle, role, profile) {
  if (!battle.counted || profile.role === "admin") return [];
  const mine = role === "h" ? "host" : "guest";
  const won = battle.winner === mine, draw = battle.winner === "draw";
  const pts = role === "h" ? battle.hPts : battle.gPts;
  await setDoc(doc(db, "battleboard", bbDocId(battle.gameId, battle.season, profile.account)), {
    gameId: battle.gameId, season: battle.season, account: profile.account, classId: profile.classId,
    nickname: profile.nickname, points: increment(pts),
    w: increment(won ? 1 : 0), d: increment(draw ? 1 : 0), l: increment(!won && !draw ? 1 : 0),
    updatedAt: serverTimestamp(),
  }, { merge: true });
  if (!won) return [];
  const before = await loadStats(profile);
  const after = { ...before, bWins: (before.bWins || 0) + 1 };
  await updateDoc(doc(db, "users", profile.uid), { stats: after });
  profile.stats = after;
  return newlyUnlocked(before, after);
}

// 對戰排行榜：某遊戲本期所有人（積分高的在前，同分看勝場）
export async function fetchBattleboard(gameId, season) {
  season = season || (await getSeason());
  const snap = await getDocs(query(collection(db, "battleboard"), where("gameId", "==", gameId)));
  const list = [];
  snap.forEach((d) => { const x = d.data(); if (x.season === season) list.push(x); });
  list.sort((a, b) => b.points - a.points || b.w - a.w || a.l - b.l);
  let rank = 0, prev = null;
  list.forEach((x, i) => { if (!prev || prev.points !== x.points || prev.w !== x.w || prev.l !== x.l) rank = i + 1; x.rank = rank; prev = x; });
  return { list, season };
}

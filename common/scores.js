// 共用：存作答紀錄、更新排行榜、讀排行榜
// 新遊戲只要在結束時呼叫 saveResult() 就好
import {
  db, doc, getDoc, setDoc, addDoc, collection, query, where, getDocs, serverTimestamp, getSeason,
} from "./firebase.js";

export function lbDocId(gameId, season, account) {
  return `${gameId}__${String(season).replace(/\//g, "-")}__${account}`;
}

// 排名規則：分數高的在前；同分時總時間短的在前
export function compareEntries(a, b) {
  if (b.score !== a.score) return b.score - a.score;
  return a.totalTime - b.totalTime;
}

/**
 * 儲存一回合結果
 * @param {object} p
 *   profile   登入者資料（requireLogin 拿到的）
 *   gameId    遊戲 id（跟 games.json 一樣）
 *   mode      "ranked" 正式挑戰 / "practice" 練習
 *   score     總分（練習模式可為 0）
 *   correct   答對題數
 *   total     總題數
 *   totalTime 總作答秒數
 *   details   每題紀錄陣列（給老師看）
 * @returns {Promise<{improved, season, oldBest, newBest}>} oldBest/newBest 為本期最佳分（用來判斷升級）
 */
export async function saveResult(p) {
  const season = await getSeason();
  const base = {
    account: p.profile.account,
    uid: p.profile.uid,
    classId: p.profile.classId,
    seat: p.profile.seat,
    nickname: p.profile.nickname || "",
    gameId: p.gameId,
    mode: p.mode,
    season,
  };
  await addDoc(collection(db, "attempts"), {
    ...base,
    score: Math.round(p.score || 0),
    correct: p.correct,
    total: p.total,
    totalTime: Math.round((p.totalTime || 0) * 10) / 10,
    details: JSON.stringify(p.details || []),
    createdAt: serverTimestamp(),
  });

  if (p.mode !== "ranked" || p.profile.role === "admin") return { improved: false, season, oldBest: null, newBest: null };

  const ref = doc(db, "leaderboard", lbDocId(p.gameId, season, p.profile.account));
  const old = await getDoc(ref);
  const entry = {
    gameId: p.gameId, season, account: p.profile.account, classId: p.profile.classId,
    nickname: p.profile.nickname || "", score: Math.round(p.score),
    totalTime: Math.round(p.totalTime * 10) / 10, updatedAt: serverTimestamp(),
  };
  const oldBest = old.exists() ? old.data().score : null;
  if (old.exists() && compareEntries(old.data(), entry) <= 0) return { improved: false, season, oldBest, newBest: oldBest };
  await setDoc(ref, entry);
  return { improved: true, season, oldBest, newBest: entry.score };
}

// 讀某個遊戲本期所有排行榜成績（已排序）
export async function fetchLeaderboard(gameId, season) {
  season = season || (await getSeason());
  const snap = await getDocs(query(collection(db, "leaderboard"), where("gameId", "==", gameId)));
  const list = [];
  snap.forEach((d) => { const x = d.data(); if (x.season === season) list.push(x); });
  list.sort(compareEntries);
  return { list, season };
}

// 依班級篩選並算名次（同分同時間同名次）
export function rankList(list, classId) {
  const arr = classId ? list.filter((x) => x.classId === classId) : list.slice();
  let rank = 0, prev = null;
  arr.forEach((x, i) => {
    if (!prev || compareEntries(prev, x) !== 0) rank = i + 1;
    x.rank = rank; prev = x;
  });
  return arr;
}

// 讀自己在某遊戲本期的最佳成績（沒有就回傳 null）
export async function myBest(gameId, account, season) {
  season = season || (await getSeason());
  const snap = await getDoc(doc(db, "leaderboard", lbDocId(gameId, season, account)));
  return snap.exists() ? snap.data() : null;
}

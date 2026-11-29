// 共用：學生的角色裝扮、累積統計（解鎖配件用）
import { db, doc, getDoc, setDoc, updateDoc, collection, query, where, getDocs } from "./firebase.js";
import { EMPTY_STATS, STATS_VERSION, addRound, newlyUnlocked } from "./progress.js";
import { normalizeAvatar } from "./avatar.js";

// 儲存裝扮：users（自己的資料）＋ profiles（排行榜上大家看得到的頭像）
export async function saveAvatar(profile, avatar) {
  const av = normalizeAvatar(avatar);
  if (profile.role === "admin") return av;
  await updateDoc(doc(db, "users", profile.uid), { avatar: av });
  await setDoc(doc(db, "profiles", profile.account), {
    account: profile.account, classId: profile.classId, nickname: profile.nickname, avatar: av,
  });
  profile.avatar = av;
  return av;
}

// 取得累積統計；舊帳號沒有統計（或統計格式較舊）時，從過去的作答紀錄重新算一次（之前玩過的也算）
export async function loadStats(profile) {
  if (profile.role === "admin") return { ...EMPTY_STATS };
  if (profile.stats && profile.stats.v === STATS_VERSION) return { ...EMPTY_STATS, ...profile.stats };
  let s = { ...EMPTY_STATS };
  try {
    const snap = await getDocs(query(collection(db, "attempts"), where("uid", "==", profile.uid)));
    snap.forEach((d) => { s = addRound(s, d.data()); });
  } catch (e) { console.warn("讀取舊紀錄失敗", e); }
  try { await updateDoc(doc(db, "users", profile.uid), { stats: s }); } catch (e) {}
  profile.stats = s;
  return s;
}

// 一回合結束後更新統計，回傳新解鎖的配件 id
export async function recordRound(profile, round) {
  if (profile.role === "admin") return [];
  const before = await loadStats(profile);
  const after = addRound(before, round);
  await updateDoc(doc(db, "users", profile.uid), { stats: after });
  profile.stats = after;
  return newlyUnlocked(before, after);
}

// 讀所有人的公開頭像，回傳 {帳號: profile}
export async function fetchProfiles() {
  const map = {};
  const snap = await getDocs(collection(db, "profiles"));
  snap.forEach((d) => { map[d.id] = d.data(); });
  return map;
}

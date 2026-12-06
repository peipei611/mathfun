// 等級與配件解鎖規則（老師要調整門檻，改這個檔案就好）

// ---------- 等級：看「這一期、這個遊戲」正式挑戰的最高分 ----------
export const LEVELS = [
  { lv: 1, min: 0, name: "新手村民" },
  { lv: 2, min: 800, name: "見習勇者" },
  { lv: 3, min: 1100, name: "初級術士" },
  { lv: 4, min: 1400, name: "數字獵人" },
  { lv: 5, min: 1700, name: "數學至尊" },
];

// score 為 null / undefined 代表這一期還沒挑戰過
export function levelFor(score) {
  if (score === null || score === undefined) return null;
  let found = LEVELS[0];
  for (const L of LEVELS) if (score >= L.min) found = L;
  return found;
}

export function levelBadge(score, opts = {}) {
  const L = levelFor(score);
  if (!L) return opts.empty ?? "";
  return `<span class="lv lv${L.lv}">Lv.${L.lv} ${L.name}</span>`;
}

// ---------- 學生累積統計（所有遊戲、所有期別都算，永久保留） ----------
// rCount 正式挑戰次數、rPerfect 正式全對次數、rMax 正式單回合最高分
// r1400 正式挑戰單回合 1400 分以上的次數、pCount 練習次數、pPerfect 練習全對次數
// v 是統計格式版本：新增統計項目時加 1，舊帳號會自動從過去紀錄重新計算
export const STATS_VERSION = 2;
// bWins 對戰勝場（只算有計分的場次）
export const EMPTY_STATS = { v: STATS_VERSION, rCount: 0, rPerfect: 0, rMax: 0, r1400: 0, pCount: 0, pPerfect: 0, bWins: 0 };

export function addRound(stats, { mode, score, correct, total }) {
  const s = { ...EMPTY_STATS, ...(stats || {}) };
  const perfect = correct === total;
  if (mode === "ranked") {
    s.rCount++; if (perfect) s.rPerfect++; s.rMax = Math.max(s.rMax, score || 0);
    if ((score || 0) >= 1400) s.r1400++;
  } else {
    s.pCount++; if (perfect) s.pPerfect++;
  }
  return s;
}

// ---------- 配件解鎖條件 ----------
export const UNLOCKS = {
  cap:        { text: "完成第 1 次正式挑戰",          ok: (s) => s.rCount >= 1,    prog: (s) => [s.rCount, 1] },
  flag:       { text: "練習區有 2 回合 10 題全對",     ok: (s) => s.pPerfect >= 2,  prog: (s) => [s.pPerfect, 2] },
  ruler:      { text: "正式挑戰累積玩 10 回",          ok: (s) => s.rCount >= 10,   prog: (s) => [s.rCount, 10] },
  gradcap:    { text: "練習區累積玩 20 回",            ok: (s) => s.pCount >= 20,   prog: (s) => [s.pCount, 20] },
  sunglasses: { text: "正式挑戰有 3 回合 10 題全對",   ok: (s) => s.rPerfect >= 3,  prog: (s) => [s.rPerfect, 3] },
  medal:      { text: "正式挑戰有 5 回合 10 題全對",   ok: (s) => s.rPerfect >= 5,  prog: (s) => [s.rPerfect, 5] },
  crown:      { text: "正式挑戰單回合拿到 1600 分以上", ok: (s) => s.rMax >= 1600,   prog: (s) => [Math.min(s.rMax, 1600), 1600] },
  sword:      { text: "正式挑戰有 3 回合達 1400 分",   ok: (s) => s.r1400 >= 3,     prog: (s) => [s.r1400, 3] },
  silverchain:{ text: "雙人對戰勝利 10 場",            ok: (s) => s.bWins >= 10,    prog: (s) => [s.bWins, 10] },
  goldchain:  { text: "雙人對戰勝利 20 場",            ok: (s) => s.bWins >= 20,    prog: (s) => [s.bWins, 20] },
};

export function isUnlocked(id, stats) {
  const u = UNLOCKS[id];
  return !u || u.ok({ ...EMPTY_STATS, ...(stats || {}) });
}

export function newlyUnlocked(before, after) {
  return Object.keys(UNLOCKS).filter((id) => !isUnlocked(id, before) && isUnlocked(id, after));
}

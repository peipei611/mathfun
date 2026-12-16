// 共用：訪客模式（不用登入、不存成績、不讀寫資料庫）
// 網址加 ?guest=1 就是訪客（舊的 ?demo=1 也當成訪客）
// 訪客能玩的遊戲：games.json 裡 "open": true，而且 "guest" 不是 false
import { ANIMAL_IDS } from "./avatar.js";

const params = new URLSearchParams(location.search);
export const isGuest = params.get("guest") === "1" || params.get("demo") === "1";
export const guestAllowed = (g) => !!g && g.open === true && g.guest !== false;

// 訪客可以玩的遊戲清單
export async function loadGuestGames() {
  const res = await fetch(new URL("../games.json", import.meta.url), { cache: "no-store" });
  return (await res.json()).filter(guestAllowed);
}

// 隨機一隻動物，同一個分頁裡都是同一隻
export function guestAvatar() {
  let id = null;
  try { id = sessionStorage.getItem("guestAnimal"); } catch (e) {}
  if (!ANIMAL_IDS.includes(id)) {
    id = ANIMAL_IDS[Math.floor(Math.random() * ANIMAL_IDS.length)];
    try { sessionStorage.setItem("guestAnimal", id); } catch (e) {}
  }
  return { animal: id };
}

// 遊戲頁用：確認這個遊戲開放給訪客，並把頁面調整成訪客版。
// 回傳 { profile, avatar }；不開放時送回訪客選單並回傳 null
export async function enterAsGuest(gameId) {
  const menu = "../../index.html?guest=1";
  const games = await loadGuestGames();
  if (!games.some((g) => g.id === gameId)) { location.replace(menu); return null; }
  document.querySelectorAll('a[href="../../index.html"]').forEach((a) => a.setAttribute("href", menu));
  const lb = document.getElementById("lbLink");
  if (lb) { lb.classList.add("hidden"); lb.parentElement.style.gridTemplateColumns = "1fr 1fr"; }
  document.getElementById("who").textContent = "訪客（不存成績）";
  return { profile: { nickname: "訪客", classId: "-", seat: 0, role: "guest" }, avatar: guestAvatar() };
}

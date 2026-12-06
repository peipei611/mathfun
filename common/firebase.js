// 共用：Firebase 初始化、登入、使用者資料
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getAuth, signInWithEmailAndPassword, signOut, onAuthStateChanged,
  updatePassword, createUserWithEmailAndPassword,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  getFirestore, doc, getDoc, setDoc, updateDoc, addDoc, deleteDoc, collection,
  query, where, getDocs, serverTimestamp, writeBatch, onSnapshot, runTransaction, Timestamp, increment,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { firebaseConfig, EMAIL_DOMAIN, ADMIN_ACCOUNT } from "./firebase-config.js";

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);
export {
  doc, getDoc, setDoc, updateDoc, addDoc, deleteDoc, collection, query, where,
  getDocs, serverTimestamp, writeBatch, updatePassword, createUserWithEmailAndPassword,
  onSnapshot, runTransaction, Timestamp, increment,
  initializeApp, getAuth, signOut,
};

export const ADMIN_EMAIL = `${ADMIN_ACCOUNT}@${EMAIL_DOMAIN}`;
export const isConfigured = !String(firebaseConfig.apiKey).startsWith("請貼上");

// 帳號 → email。重建過的帳號會在 accounts/{帳號} 記錄新的 email
export async function accountToEmail(account) {
  account = account.trim();
  if (account === ADMIN_ACCOUNT) return ADMIN_EMAIL;
  try {
    const snap = await getDoc(doc(db, "accounts", account));
    if (snap.exists() && snap.data().email) return snap.data().email;
  } catch (e) { /* 讀不到就用預設 */ }
  return `${account}@${EMAIL_DOMAIN}`;
}

export async function login(account, password) {
  const email = await accountToEmail(account);
  return signInWithEmailAndPassword(auth, email, password);
}

export function logout() {
  return signOut(auth).then(() => (location.href = rootPath() + "index.html"));
}

export function isAdminUser(user) {
  return !!user && user.email === ADMIN_EMAIL;
}

// 網站根目錄（遊戲頁在 games/xxx/ 底下，要往上兩層）
export function rootPath() {
  const p = location.pathname;
  const i = p.indexOf("/games/");
  if (i >= 0) return p.slice(0, i + 1);
  return p.slice(0, p.lastIndexOf("/") + 1);
}

export function waitForUser() {
  return new Promise((resolve) => {
    const off = onAuthStateChanged(auth, (u) => { off(); resolve(u); });
  });
}

// 取得登入者資料；老師回傳 {role:'admin'}
export async function loadProfile(user) {
  if (!user) return null;
  if (isAdminUser(user)) {
    return { uid: user.uid, role: "admin", account: ADMIN_ACCOUNT, nickname: "老師", classId: "老師", seat: 0 };
  }
  const snap = await getDoc(doc(db, "users", user.uid));
  if (!snap.exists()) return null;
  return { uid: user.uid, ...snap.data() };
}

// 遊戲頁、排行榜頁用：沒登入或還沒改密碼就送回首頁
export async function requireLogin() {
  if (!isConfigured) { location.href = rootPath() + "index.html"; throw new Error("未設定"); }
  const user = await waitForUser();
  const profile = await loadProfile(user);
  if (!user || !profile || profile.disabled || profile.mustChangePassword) {
    location.href = rootPath() + "index.html";
    throw new Error("需要登入");
  }
  return { user, profile };
}

// 目前排行榜期別（老師在後台可開新的一期）
export async function getSeason() {
  try {
    const snap = await getDoc(doc(db, "settings", "global"));
    if (snap.exists() && snap.data().season) return snap.data().season;
  } catch (e) {}
  return "第1期";
}

export async function loadGames() {
  const res = await fetch(rootPath() + "games.json", { cache: "no-store" });
  return res.json();
}

export function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

export function pad2(n) { return String(n).padStart(2, "0"); }
export function makeAccount(classId, seat) { return `${classId}${pad2(seat)}`; }

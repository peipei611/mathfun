// ============================================================
// Firebase 設定：請把下面 firebaseConfig 換成你自己的
// （Firebase 主控台 → 專案設定 → 一般 → 你的應用程式 → SDK 設定和配置）
// ============================================================
export const firebaseConfig = {
    apiKey: "AIzaSyA6Eh0dVHG1IkIAxVGNwou0ww6ftRYBlNU",
    authDomain: "mathfun-1925e.firebaseapp.com",
    projectId: "mathfun-1925e",
    storageBucket: "mathfun-1925e.firebasestorage.app",
    messagingSenderId: "1030289223440",
    appId: "1:1030289223440:web:bc188b09633a9075f6ff95"
  };

// 帳號會自動補上這個假網域變成 email，例如 10605 → 10605@mathgame.local
// （設定好後就不要再改，否則已建立的帳號會登入不了）
export const EMAIL_DOMAIN = "mathgame.local";

// 老師的登入帳號（在 Firebase 主控台建立 teacher@mathgame.local 這個使用者）
// 如果要改，firestore.rules 裡的老師 email 也要一起改
export const ADMIN_ACCOUNT = "teacher";

// 班級清單（排行榜分班用）
export const CLASSES = ["106", "114"];

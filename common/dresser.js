// 共用：換裝介面（選動物、選配件）
import { renderAvatar, ANIMALS, ANIMAL_IDS, ACCESSORIES, SLOTS, normalizeAvatar } from "./avatar.js";
import { isUnlocked, UNLOCKS } from "./progress.js";

/**
 * createDresser(容器, { avatar, stats, animalsOnly })
 * 回傳 { get() } 取得目前選的裝扮
 */
export function createDresser(el, { avatar, stats, animalsOnly = false }) {
  let cur = normalizeAvatar(avatar);
  let tab = "animal";

  function render() {
    const tabs = [{ id: "animal", name: "動物" }, ...(animalsOnly ? [] : SLOTS)];
    let items = "";
    if (tab === "animal") {
      items = ANIMAL_IDS.map((id) => `
        <button type="button" class="dz-item ${cur.animal === id ? "on" : ""}" data-animal="${id}">
          ${renderAvatar({ ...cur, animal: id }, "normal", 64)}<span>${ANIMALS[id].name}</span></button>`).join("");
    } else {
      const list = Object.entries(ACCESSORIES).filter(([, a]) => a.slot === tab);
      items = `<button type="button" class="dz-item ${!cur[tab] ? "on" : ""}" data-acc="">
          ${renderAvatar({ ...cur, [tab]: null }, "normal", 64)}<span>不戴</span></button>`
        + list.map(([id, a]) => {
          const open = isUnlocked(id, stats);
          const u = UNLOCKS[id];
          const prog = u ? u.prog({ rCount: 0, rPerfect: 0, rMax: 0, pCount: 0, pPerfect: 0, ...(stats || {}) }) : null;
          return `<button type="button" class="dz-item ${cur[tab] === id ? "on" : ""} ${open ? "" : "locked"}" data-acc="${id}" ${open ? "" : "disabled"}>
            ${renderAvatar({ ...cur, [tab]: id }, "normal", 64)}<span>${a.name}</span>
            ${open ? "" : `<small class="lock">🔒 ${u.text}<br>（${prog[0]} / ${prog[1]}）</small>`}</button>`;
        }).join("");
    }
    el.innerHTML = `
      <div class="dz-preview">${renderAvatar(cur, "happy", 150)}</div>
      ${tabs.length > 1 ? `<div class="tabs dz-tabs">${tabs.map((t) => `<button type="button" class="${t.id === tab ? "active" : ""}" data-tab="${t.id}">${t.name}</button>`).join("")}</div>` : ""}
      <div class="dz-grid">${items}</div>`;
    el.querySelectorAll("[data-tab]").forEach((b) => (b.onclick = () => { tab = b.dataset.tab; render(); }));
    el.querySelectorAll("[data-animal]").forEach((b) => (b.onclick = () => { cur.animal = b.dataset.animal; render(); }));
    el.querySelectorAll("[data-acc]").forEach((b) => (b.onclick = () => { cur[tab] = b.dataset.acc || null; render(); }));
  }
  render();
  return { get: () => normalizeAvatar(cur) };
}

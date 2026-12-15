import { getMasterAt } from "../core/grid";
import { isBuildingUnlocked, isFacilityUnlocked } from "../core/research";
import type { Direction, GameState } from "../core/types";
import {
  BUILDING_CATEGORIES,
  BUILDING_LIST,
  BUILDINGS,
  type BuildingId,
  type BuildTrayCategory,
  type ToolId,
} from "../data/buildings";
import { DIRS, MANUAL_FURNACE_CONFIG } from "../data/config";
import {
  ENERGY_FACILITIES,
  FACILITIES,
  STORAGE_FACILITIES,
  type FacilityId,
} from "../data/facilities";
import { ITEMS } from "../data/items";
import { TECHS } from "../data/techs";
import { getEl } from "./dom";

let latestState: GameState | null = null;

/**
 * 隐藏底部建造托盘上方的羊皮纸属性浮卡
 */
export function hideToolTooltip(): void {
  getEl("tray-tooltip").classList.add("hidden");
}

function showToolTooltip(targetBtn: HTMLElement): void {
  const tooltip = getEl("tray-tooltip");
  const state = latestState;
  if (!state) return;

  const toolId = targetBtn.dataset.tool as BuildingId | undefined;
  const facId = targetBtn.dataset.facility as FacilityId | undefined;

  let html = "";
  if (toolId && BUILDINGS[toolId]) {
    const b = BUILDINGS[toolId];
    const unlocked = isBuildingUnlocked(state, b.id);
    const reqName = b.requiredTech ? TECHS[b.requiredTech].name : "";
    const powerBadge =
      b.powerKw > 0
        ? `<span class="power-tag mono">⚡-${b.powerKw}kW</span>`
        : `<span class="size-tag mono">0kW</span>`;
    const lockLine = unlocked
      ? `<span class="tray-tip-unlocked">✓ 已解锁</span>`
      : `<span class="tray-tip-locked">🔒 需先研发【${reqName}】</span>`;

    html = `
      <div class="tray-tip-head">
        <span class="tray-tip-title">${b.icon} ${b.name}</span>
        <span class="tray-tip-cost mono">💰 ${b.cost}G</span>
      </div>
      <div class="tray-tip-badges">
        <span class="size-tag mono">${b.size}</span>
        ${powerBadge}
        ${lockLine}
      </div>
      <div class="tray-tip-desc">${b.desc}</div>
    `;
  } else if (facId && FACILITIES[facId]) {
    const def = FACILITIES[facId];
    const unlocked = isFacilityUnlocked(state, def.id);
    const reqName = def.requiredTech ? TECHS[def.requiredTech].name : "";
    const zoneLabel = def.zone === "storage" ? "仓储区槽位" : "能源区槽位";
    const effectBadge = def.warehouseCapBonus
      ? `<span class="size-tag mono">📦 +${def.warehouseCapBonus}库容</span>`
      : def.powerGenKw
        ? `<span class="size-tag mono">⚡ +${def.powerGenKw}kW</span>`
        : `<span class="size-tag mono">🔋 ${def.batteryCapKws ?? 0}kW·s</span>`;
    const lockLine = unlocked
      ? `<span class="tray-tip-unlocked">✓ 点击前往【工坊设施】部署</span>`
      : `<span class="tray-tip-locked">🔒 需先研发【${reqName}】</span>`;

    html = `
      <div class="tray-tip-head">
        <span class="tray-tip-title">${def.icon} ${def.name}</span>
        <span class="tray-tip-cost mono">💰 ${def.cost}G</span>
      </div>
      <div class="tray-tip-badges">
        <span class="size-tag">${zoneLabel}</span>
        ${effectBadge}
        ${lockLine}
      </div>
      <div class="tray-tip-desc">${def.desc}</div>
    `;
  } else {
    return;
  }

  tooltip.innerHTML = html;
  tooltip.classList.remove("hidden");

  const trayRect = getEl("prod-toolbox").getBoundingClientRect();
  const btnRect = targetBtn.getBoundingClientRect();
  const tipWidth = tooltip.offsetWidth || 288;
  const vw = window.innerWidth;
  const rawLeft = btnRect.left + btnRect.width / 2 - tipWidth / 2;
  const left = Math.max(12, Math.min(vw - tipWidth - 12, rawLeft));
  const bottom = Math.max(110, window.innerHeight - trayRect.top + 10);

  tooltip.style.left = `${Math.round(left)}px`;
  tooltip.style.bottom = `${Math.round(bottom)}px`;
  tooltip.style.setProperty(
    "--tip-arrow-x",
    `${Math.round(btnRect.left + btnRect.width / 2 - left)}px`,
  );
}

/**
 * 刷新底部建造托盘 4 大分类标签激活态
 */
export function renderCategoryTabs(activeCat: BuildTrayCategory): void {
  for (const cat of BUILDING_CATEGORIES) {
    const el = getEl(`cat-${cat.id}`);
    const isActive = cat.id === activeCat;
    el.classList.toggle("active", isActive);
    el.setAttribute("aria-selected", isActive ? "true" : "false");
  }
}

/**
 * 渲染当前分类下的建筑托盘按钮（含科技锁定标识）及拆除按钮选中态
 */
export function renderToolList(
  state: GameState,
  activeCat: BuildTrayCategory,
  selectedTool: ToolId | null,
): void {
  latestState = state;
  const list = getEl("tool-list");

  if (activeCat === "func") {
    const facilityItems = [...STORAGE_FACILITIES, ...ENERGY_FACILITIES];
    list.innerHTML = facilityItems
      .map((def) => {
        const unlocked = isFacilityUnlocked(state, def.id);
        const reqName = def.requiredTech ? TECHS[def.requiredTech].name : "";
        const effectTag = def.warehouseCapBonus
          ? `+${def.warehouseCapBonus}库容`
          : def.powerGenKw
            ? `+${def.powerGenKw}kW`
            : `${def.batteryCapKws ?? 0}kW·s`;
        return `
          <button
            type="button"
            data-facility="${def.id}"
            ${!unlocked ? `aria-disabled="true" data-locked="true" data-req-tech="${reqName}"` : ""}
            class="tray-tool-btn ${!unlocked ? "tool-card-locked" : ""}"
          >
            <span class="tray-tool-icon">${def.icon}</span>
            <span class="tray-tool-meta">
              <span class="tray-tool-name">${def.name}</span>
              <span class="tray-tool-sub mono">${unlocked ? `${def.cost}G · ${effectTag}` : `🔒 ${reqName}`}</span>
            </span>
          </button>
        `;
      })
      .join("");
  } else {
    const items = BUILDING_LIST.filter((b) => b.cat === activeCat);
    list.innerHTML = items
      .map((b) => {
        const unlocked = isBuildingUnlocked(state, b.id);
        const reqName = b.requiredTech ? TECHS[b.requiredTech].name : "";
        const isActive = unlocked && selectedTool === b.id;
        return `
          <button
            type="button"
            data-tool="${b.id}"
            ${!unlocked ? `aria-disabled="true" data-locked="true" data-req-tech="${reqName}"` : ""}
            class="tray-tool-btn ${isActive ? "active" : ""} ${!unlocked ? "tool-card-locked" : ""}"
          >
            <span class="tray-tool-icon">${b.icon}</span>
            <span class="tray-tool-meta">
              <span class="tray-tool-name">${b.name}<em class="tray-tool-size mono">${b.size}</em></span>
              <span class="tray-tool-sub mono">${unlocked ? `${b.cost}G${b.powerKw > 0 ? ` · -${b.powerKw}kW` : ""}` : `🔒 ${reqName}`}</span>
            </span>
          </button>
        `;
      })
      .join("");
  }

  const demolishBtn = getEl("btn-demolish");
  demolishBtn.classList.toggle("btn-rose", selectedTool === "demolish");
  demolishBtn.classList.toggle("active", selectedTool === "demolish");
}

/**
 * 刷新朝向旋转按钮中的方向箭头显示
 */
export function updateDirIndicator(dir: Direction): void {
  getEl("hud-dir").textContent = DIRS[dir].arrow;
}

/**
 * 刷新左下角格子检查器详情
 */
export function updateInspector(state: GameState, x: number, y: number): void {
  const el = getEl("tile-inspector");
  const m = getMasterAt(state.grid, x, y);
  if (!m) {
    el.innerHTML = `坐标 <b class="mono">(${x}, ${y})</b>：空地<br/><span style="color:var(--text-dim)">左键放置 · R 旋转 · Esc 取消</span>`;
    return;
  }

  const b = BUILDINGS[m.type];
  let extra = "";
  if (m.type === "conveyor" || m.type === "fast_conveyor" || m.type === "splitter") {
    const spd = m.type === "fast_conveyor" ? "0.8s/格" : "1.6s/格";
    extra = `速度 ${spd} · 物品：${m.item ? ITEMS[m.item].name : "空"}`;
  } else if (m.type === "cross_conveyor") {
    const hItem = m.cross?.horizontal.item ? ITEMS[m.cross.horizontal.item].name : "空";
    const vItem = m.cross?.vertical.item ? ITEMS[m.cross.vertical.item].name : "空";
    extra = `水平：<b>${hItem}</b> · 垂直：<b>${vItem}</b>`;
  } else if (m.type === "raw_input") {
    const feedMode = m.feedMode ?? "infinite";
    const rem = m.feedRemaining ?? 0;
    const tgt = m.feedTarget ?? 0;
    const modeLabel =
      feedMode === "limited"
        ? rem <= 0
          ? `<b style="color:var(--emerald)">定量完成 (0/${tgt})</b>`
          : `定量 <b class="mono" style="color:var(--teal-light)">${rem}/${tgt}</b>`
        : "无限投放";

    if (!m.boundItem) {
      extra = `<b style="color:var(--amber-light)">未绑定原料</b> · ${modeLabel}`;
    } else if (feedMode === "limited" && rem <= 0) {
      extra = `绑定：<b>${ITEMS[m.boundItem].name}</b> · ${modeLabel}`;
    } else {
      const stock = state.warehouse[m.boundItem] || 0;
      extra =
        stock <= 0
          ? `<b style="color:var(--rose)">缺料暂停</b>：${ITEMS[m.boundItem].name} (0) · ${modeLabel}`
          : `绑定：<b>${ITEMS[m.boundItem].name}</b>（库 ${stock}）· ${modeLabel}`;
    }
  } else if (m.type === "manual_furnace") {
    const f = m.furnace;
    if (!f || f.status === "idle") {
      extra = `空闲（0kW）· 点击投入 1铁矿+1煤炭`;
    } else if (f.status === "smelting") {
      const left = Math.max(0, (MANUAL_FURNACE_CONFIG.durationMs - f.timer) / 1000).toFixed(1);
      extra = `<b style="color:var(--amber-light)">冶炼中（剩余 ${left}s）</b>`;
    } else {
      extra = `<b style="color:var(--teal-light)">冶炼完成！点击取出 1 铁锭</b>`;
    }
  } else if (m.type === "electric_smelter") {
    extra = `耗电 10kW · 缓存：铁矿 ${m.buf.iron_ore || 0} / 铜矿 ${m.buf.copper_ore || 0}`;
  } else if (m.type === "assembler") {
    extra = `耗电 15kW · 缓存：铁锭 ${m.buf.iron_ingot || 0} / 铜锭 ${m.buf.copper_ingot || 0}`;
  } else if (m.type === "precision_workshop") {
    extra = `耗电 30kW · 齿轮 ${m.buf.gear || 0} / 铜线 ${m.buf.copper_wire || 0}`;
  } else if (m.type === "output") {
    extra = m.blocked
      ? `<b style="color:var(--rose)">仓库已满拒收（请清仓或扩容）</b>`
      : "正常入库中";
  }

  el.innerHTML = `<div style="color:var(--text);font-weight:800;">${b.icon} ${b.name} (${m.w}×${m.h}) 朝向 ${DIRS[m.dir].arrow}</div><div style="margin-top:3px;">${extra}</div>`;
}

/**
 * 绑定底部胡桃木建造托盘分类、悬停属性浮卡、旋转、拆除与清空事件
 */
export function bindSidebarEvents(handlers: {
  onRotate: () => void;
  onSelectCategory: (cat: BuildTrayCategory) => void;
  onSelectTool: (tool: ToolId) => void;
  onSelectFacility: (facilityId: FacilityId) => void;
  onLockedToolClick: (requiredTechName: string) => void;
  onOpenClearModal: () => void;
}): void {
  getEl("btn-rotate").addEventListener("click", handlers.onRotate);
  getEl("btn-demolish").addEventListener("click", () => handlers.onSelectTool("demolish"));
  getEl("btn-clear").addEventListener("click", handlers.onOpenClearModal);

  for (const cat of BUILDING_CATEGORIES) {
    getEl(`cat-${cat.id}`).addEventListener("click", () => handlers.onSelectCategory(cat.id));
  }

  const toolList = getEl("tool-list");
  toolList.addEventListener("click", (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>(
      "[data-tool], [data-facility]",
    );
    if (!btn) return;
    if (btn.dataset.locked === "true") {
      handlers.onLockedToolClick(btn.dataset.reqTech || "前置科技");
      return;
    }
    const tool = btn.dataset.tool as ToolId | undefined;
    if (tool) {
      handlers.onSelectTool(tool);
      return;
    }
    const fac = btn.dataset.facility as FacilityId | undefined;
    if (fac) {
      handlers.onSelectFacility(fac);
    }
  });

  toolList.addEventListener("pointerover", (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLElement>("[data-tool], [data-facility]");
    if (btn) showToolTooltip(btn);
  });
  toolList.addEventListener("focusin", (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLElement>("[data-tool], [data-facility]");
    if (btn) showToolTooltip(btn);
  });
  toolList.addEventListener("pointerleave", hideToolTooltip);
  toolList.addEventListener("focusout", (e) => {
    const next = e.relatedTarget;
    if (!(next instanceof Node) || !toolList.contains(next)) {
      hideToolTooltip();
    }
  });
}

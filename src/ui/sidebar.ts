import { getMasterAt } from "../core/grid";
import { isBuildingUnlocked } from "../core/research";
import type { Direction, GameState } from "../core/types";
import {
  BUILDING_CATEGORIES,
  BUILDING_LIST,
  BUILDINGS,
  type BuildingCategory,
  type ToolId,
} from "../data/buildings";
import { DIRS, MANUAL_FURNACE_CONFIG } from "../data/config";
import { ITEMS } from "../data/items";
import { TECHS } from "../data/techs";
import { getEl } from "./dom";

/**
 * 刷新建筑目录分类激活态
 */
export function renderCategoryTabs(activeCat: BuildingCategory): void {
  for (const cat of BUILDING_CATEGORIES) {
    getEl(`cat-${cat.id}`).classList.toggle("active", cat.id === activeCat);
  }
}

/**
 * 渲染当前分类下的建筑卡片列表（含科技锁定标识与禁用态）及拆除按钮选中态
 */
export function renderToolList(
  state: GameState,
  activeCat: BuildingCategory,
  selectedTool: ToolId,
): void {
  const list = getEl("tool-list");
  const items = BUILDING_LIST.filter((b) => b.cat === activeCat);
  list.innerHTML = items
    .map((b) => {
      const unlocked = isBuildingUnlocked(state, b.id);
      const reqName = b.requiredTech ? TECHS[b.requiredTech].name : "";
      const powerBadge =
        b.powerKw > 0
          ? `<span class="power-tag mono">⚡-${b.powerKw}kW</span>`
          : b.id === "manual_furnace"
            ? `<span class="size-tag mono">0kW</span>`
            : "";
      const lockBadge = !unlocked ? `<span class="tool-lock-tag">🔒 需【${reqName}】</span>` : "";
      return `
        <button
          data-tool="${b.id}"
          ${!unlocked ? "disabled" : ""}
          class="tool-card ${unlocked && selectedTool === b.id ? "active" : ""} ${!unlocked ? "tool-card-locked" : ""}"
        >
          <div style="display:flex;align-items:center;gap:8px;">
            <span style="font-size:18px;">${b.icon}</span>
            <div>
              <div class="tool-title">${b.name} <span class="size-tag mono">${b.size}</span> ${powerBadge} ${lockBadge}</div>
              <div class="tool-desc">${b.desc}</div>
            </div>
          </div>
          <span class="tool-cost mono">${b.cost}G</span>
        </button>
      `;
    })
    .join("");
  getEl("btn-demolish").classList.toggle("btn-rose", selectedTool === "demolish");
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
    el.innerHTML = `坐标 <b class="mono">(${x}, ${y})</b>：空地<br/><span style="color:var(--text-dim)">点击左键放置，按 R 键旋转多格朝向。</span>`;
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
    extra = `水平通道：<b>${hItem}</b> · 垂直通道：<b>${vItem}</b>`;
  } else if (m.type === "raw_input") {
    const feedMode = m.feedMode ?? "infinite";
    const rem = m.feedRemaining ?? 0;
    const tgt = m.feedTarget ?? 0;
    const modeLabel =
      feedMode === "limited"
        ? rem <= 0
          ? `<b style="color:var(--emerald)">定量已完成 (0/${tgt})</b>`
          : `定量剩余 <b class="mono" style="color:var(--teal-light)">${rem}/${tgt}</b>`
        : "无限投放";

    if (!m.boundItem) {
      extra = `<b style="color:var(--amber-light)">未绑定原料</b> · ${modeLabel}`;
    } else if (feedMode === "limited" && rem <= 0) {
      extra = `绑定：<b>${ITEMS[m.boundItem].name}</b> · ${modeLabel}（点击重设或切无限）`;
    } else {
      const stock = state.warehouse[m.boundItem] || 0;
      extra =
        stock <= 0
          ? `<b style="color:var(--rose)">缺料暂停</b>：${ITEMS[m.boundItem].name}库存为 0 · ${modeLabel}`
          : `绑定：<b>${ITEMS[m.boundItem].name}</b>（库存 ${stock}）· ${modeLabel}`;
    }
  } else if (m.type === "manual_furnace") {
    const f = m.furnace;
    if (!f || f.status === "idle") {
      extra = `空闲（0kW）· 左键点击投入 1铁矿+1煤炭 开始冶炼`;
    } else if (f.status === "smelting") {
      const left = Math.max(0, (MANUAL_FURNACE_CONFIG.durationMs - f.timer) / 1000).toFixed(1);
      extra = `<b style="color:var(--amber-light)">冶炼中（剩余 ${left}s）</b>`;
    } else {
      extra = `<b style="color:var(--teal-light)">冶炼完成！左键点击取出 1 铁锭</b>`;
    }
  } else if (m.type === "electric_smelter") {
    extra = `耗电 10kW · 缓存：铁矿 ${m.buf.iron_ore || 0} / 铜矿 ${m.buf.copper_ore || 0}`;
  } else if (m.type === "assembler") {
    extra = `耗电 15kW · 缓存：铁锭 ${m.buf.iron_ingot || 0} / 铜锭 ${m.buf.copper_ingot || 0}`;
  } else if (m.type === "precision_workshop") {
    extra = `耗电 30kW · 双料槽：铁齿轮 ${m.buf.gear || 0} / 铜线 ${m.buf.copper_wire || 0}`;
  } else if (m.type === "output") {
    extra = m.blocked
      ? `<b style="color:var(--rose)">已满拒收（请卖货或在工坊设施扩容）</b>`
      : "正常入库中";
  }

  el.innerHTML = `<div style="color:var(--text);font-weight:800;">${b.icon} ${b.name} (${m.w}×${m.h}) 朝向 ${DIRS[m.dir].arrow}</div><div style="margin-top:4px;">${extra}</div>`;
}

/**
 * 绑定左侧建筑目录、旋转、拆除与清空按钮交互事件
 */
export function bindSidebarEvents(handlers: {
  onRotate: () => void;
  onSelectCategory: (cat: BuildingCategory) => void;
  onSelectTool: (tool: ToolId) => void;
  onOpenClearModal: () => void;
}): void {
  getEl("btn-rotate").addEventListener("click", handlers.onRotate);
  getEl("btn-demolish").addEventListener("click", () => handlers.onSelectTool("demolish"));
  getEl("btn-clear").addEventListener("click", handlers.onOpenClearModal);

  for (const cat of BUILDING_CATEGORIES) {
    getEl(`cat-${cat.id}`).addEventListener("click", () => handlers.onSelectCategory(cat.id));
  }

  getEl("tool-list").addEventListener("click", (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>("[data-tool]");
    if (!btn || btn.disabled) return;
    const tool = btn.dataset.tool as ToolId | undefined;
    if (tool) handlers.onSelectTool(tool);
  });
}

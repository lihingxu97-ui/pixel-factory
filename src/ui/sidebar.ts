import { getMasterAt } from "../core/grid";
import type { Direction, GameState } from "../core/types";
import {
  BUILDING_CATEGORIES,
  BUILDING_LIST,
  BUILDINGS,
  type BuildingCategory,
  type ToolId,
} from "../data/buildings";
import { DIRS } from "../data/config";
import { ITEMS } from "../data/items";
import { getEl } from "./dom";

/**
 * 刷新建筑目录四大分类激活态
 */
export function renderCategoryTabs(activeCat: BuildingCategory): void {
  for (const cat of BUILDING_CATEGORIES) {
    getEl(`cat-${cat.id}`).classList.toggle("active", cat.id === activeCat);
  }
}

/**
 * 渲染当前分类下的建筑卡片列表及拆除按钮选中态
 */
export function renderToolList(activeCat: BuildingCategory, selectedTool: ToolId): void {
  const list = getEl("tool-list");
  const items = BUILDING_LIST.filter((b) => b.cat === activeCat);
  list.innerHTML = items
    .map(
      (b) => `
    <button data-tool="${b.id}" class="tool-card ${selectedTool === b.id ? "active" : ""}">
      <div style="display:flex;align-items:center;gap:8px;">
        <span style="font-size:18px;">${b.icon}</span>
        <div>
          <div class="tool-title">${b.name} <span class="size-tag mono">${b.size}</span></div>
          <div class="tool-desc">${b.desc}</div>
        </div>
      </div>
      <span class="tool-cost mono">${b.cost}G</span>
    </button>
  `,
    )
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
  if (m.type === "conveyor" || m.type === "splitter") {
    extra = `物品：${m.item ? ITEMS[m.item].name : "空"}`;
  } else if (m.type === "electric_smelter") {
    extra = `缓存：铁矿 ${m.buf.iron_ore || 0} / 铜矿 ${m.buf.copper_ore || 0}`;
  } else if (m.type === "assembler") {
    extra = `缓存：铁锭 ${m.buf.iron_ingot || 0} / 铜锭 ${m.buf.copper_ingot || 0}`;
  } else if (m.type === "precision_workshop") {
    extra = `双料槽：齿轮 ${m.buf.gear || 0} / 铜线 ${m.buf.copper_wire || 0}`;
  } else if (m.type === "warehouse") {
    extra = `提供全局库容上限 <b style="color:var(--teal-light)">+50</b>`;
  } else if (m.type === "output") {
    extra = m.blocked
      ? `<b style="color:var(--rose)">已满拒收（请卖货或建仓库）</b>`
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
    if (!btn) return;
    const tool = btn.dataset.tool as ToolId | undefined;
    if (tool) handlers.onSelectTool(tool);
  });
}

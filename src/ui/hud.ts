import { getProductionRatePerMin } from "../core/simulation";
import type { GameState, SpeedMultiplier, TabId } from "../core/types";
import { getBeltMs, getWarehouseCap, getWarehouseCount, getWarehouseUsed } from "../core/warehouse";
import { MONTH_SEC } from "../data/config";
import { MILESTONE_COMPLETE, MILESTONE_STAGES } from "../data/milestones";
import { getEl } from "./dom";

const TAB_IDS: readonly TabId[] = ["production", "market", "contracts", "research", "social"];

/**
 * 刷新顶部状态栏、仓库容量告警、引导目标与快捷统计
 */
export function updateHUD(state: GameState): void {
  getEl("hud-gold").textContent = `${Math.floor(state.gold)}G`;
  getEl("hud-date").textContent = `第${state.year}年 ${state.month}月`;
  getEl("hud-month-sec").textContent = `${Math.ceil(MONTH_SEC - state.monthProg)}s`;
  getEl("hud-month-bar").style.width = `${(state.monthProg / MONTH_SEC) * 100}%`;
  getEl("hud-ipm").textContent = `${getProductionRatePerMin(state)} 件/分`;

  // 全局仓库进度条与爆仓告警
  const used = getWarehouseUsed(state);
  const cap = getWarehouseCap(state);
  const pct = Math.min(100, (used / cap) * 100);
  const pill = getEl("hud-wh-pill");
  const bar = getEl("hud-wh-bar");
  const txt = getEl("hud-wh-text");
  txt.textContent = `${used} / ${cap}`;
  bar.style.width = `${pct}%`;

  pill.classList.remove("wh-warn", "wh-full");
  if (used >= cap) {
    pill.classList.add("wh-full");
    bar.style.background = "#f43f5e";
    txt.style.color = "#fda4af";
  } else if (pct >= 80) {
    pill.classList.add("wh-warn");
    bar.style.background = "#f59e0b";
    txt.style.color = "#fbbf24";
  } else {
    bar.style.background = "#2dd4bf";
    txt.style.color = "#2dd4bf";
  }
  getEl("wh-full-banner").classList.toggle("hidden", used < cap);

  getEl("quick-belt-spd").textContent = `${(getBeltMs(state) / 1000).toFixed(2)}s/格`;
  getEl("quick-wh-cnt").textContent = `${getWarehouseCount(state)} 座`;

  // 引导目标
  const mText = getEl("milestone-text");
  const mStep = getEl("milestone-step");
  const nextStage = MILESTONE_STAGES.find((stage) => !state.stats[stage.key]);
  if (nextStage) {
    mText.textContent = nextStage.text;
    mStep.textContent = nextStage.stepLabel;
  } else {
    mText.textContent = MILESTONE_COMPLETE.text;
    mStep.textContent = MILESTONE_COMPLETE.stepLabel;
  }
}

/**
 * 刷新顶部渲染/后台状态徽章
 */
export function updateStatusBadge(isPaused: boolean, activeTab: TabId): void {
  const badge = getEl("status-badge");
  const dot = getEl("status-dot");
  const text = getEl("status-text");
  if (isPaused) {
    badge.className = "status-badge status-paused mono";
    dot.className = "dot";
    dot.style.background = "#fb7185";
    text.textContent = "⏸️ 已暂停 (PAUSED)";
  } else if (activeTab === "production") {
    badge.className = "status-badge status-on mono";
    dot.className = "dot dot-pulse";
    dot.style.background = "#2dd4bf";
    text.textContent = "⚡ 渲染中 (Canvas ON)";
  } else {
    badge.className = "status-badge status-off mono";
    dot.className = "dot";
    dot.style.background = "#fbbf24";
    text.textContent = "⚙️ 纯数据后台演算 (Render OFF)";
  }
}

/**
 * 刷新暂停按钮文案与高亮样式
 */
export function updatePauseButton(isPaused: boolean): void {
  const btn = getEl<HTMLButtonElement>("btn-pause");
  btn.textContent = isPaused ? "▶️ 继续 (Space)" : "⏸️ 暂停 (Space)";
  btn.className = isPaused ? "btn btn-pause-active" : "btn btn-amber";
}

/**
 * 刷新倍速按钮文案
 */
export function updateSpeedButton(speedMult: SpeedMultiplier): void {
  getEl<HTMLButtonElement>("btn-speed").textContent = `⏩ ${speedMult}x`;
}

/**
 * 切换可见页面与激活的导航标签样式
 */
export function updateNavTabs(activeTab: TabId): void {
  for (const tab of TAB_IDS) {
    getEl(`view-${tab}`).classList.toggle("hidden", tab !== activeTab);
    getEl(`tab-${tab}`).classList.toggle("active", tab === activeTab);
  }
}

/**
 * 绑定顶部 HUD 控制按钮与五大导航标签事件
 */
export function bindHudEvents(handlers: {
  onTogglePause: () => void;
  onToggleSpeed: () => void;
  onOpenResetModal: () => void;
  onSwitchTab: (tab: TabId) => void;
}): void {
  getEl("btn-pause").addEventListener("click", handlers.onTogglePause);
  getEl("btn-speed").addEventListener("click", handlers.onToggleSpeed);
  getEl("btn-reset").addEventListener("click", handlers.onOpenResetModal);
  getEl("btn-goto-market").addEventListener("click", () => handlers.onSwitchTab("market"));

  for (const tab of TAB_IDS) {
    getEl(`tab-${tab}`).addEventListener("click", () => handlers.onSwitchTab(tab));
  }
}

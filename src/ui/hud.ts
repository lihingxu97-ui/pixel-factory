import {
  getEnergyFacilityCount,
  getFacilitySlotLimit,
  getStorageFacilityCount,
} from "../core/facilities";
import { isContractsUnlocked, isRealEstateUnlocked } from "../core/research";
import { getProductionRatePerMin } from "../core/simulation";
import type { GameState, SpeedMultiplier, TabId } from "../core/types";
import { getBeltMs, getWarehouseCap, getWarehouseUsed } from "../core/warehouse";
import { SECONDS_PER_MONTH } from "../data/config";
import { MILESTONE_COMPLETE, MILESTONE_STAGES } from "../data/milestones";
import { TECHS } from "../data/techs";
import { getEl } from "./dom";

/**
 * 底部木质导航坞 7 项入口标识（纯 UI 导航层，不修改 core TabId）
 */
export type DockNavId =
  "production" | "facilities" | "market" | "research" | "social" | "orders" | "plots";

const VIEW_TABS: readonly TabId[] = [
  "production",
  "facilities",
  "market",
  "contracts",
  "research",
  "social",
];

const DOCK_ITEMS: readonly DockNavId[] = [
  "production",
  "facilities",
  "market",
  "research",
  "social",
  "orders",
  "plots",
];

/**
 * 将底部 7 项导航标识映射为底层页面区块 ID
 */
export function dockNavToTabId(nav: DockNavId): TabId {
  if (nav === "orders" || nav === "plots") {
    return "contracts";
  }
  return nav;
}

/**
 * 刷新左上角日期表盘、研发悬浮条、右上角资源胶囊、底部导航坞锁定状态及引导目标
 */
export function updateHUD(state: GameState, isPaused: boolean = false): void {
  getEl("hud-gold").textContent = `${Math.floor(state.gold)}G`;
  getEl("hud-date").textContent = `第${state.year}年 ${state.month}月`;
  getEl("hud-month-sec").textContent = `${Math.ceil(SECONDS_PER_MONTH - state.monthProg)}s`;
  getEl("hud-month-bar").style.width = `${(state.monthProg / SECONDS_PER_MONTH) * 100}%`;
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
    bar.style.background = "var(--accent-red)";
    txt.style.color = "var(--accent-red)";
  } else if (pct >= 80) {
    pill.classList.add("wh-warn");
    bar.style.background = "var(--accent-amber)";
    txt.style.color = "var(--accent-amber)";
  } else {
    bar.style.background = "var(--accent-green)";
    txt.style.color = "var(--accent-green)";
  }
  getEl("wh-full-banner").classList.toggle("hidden", used < cap);

  // 全局电力（发电/耗电 kW）与蓄电池电量条
  const p = state.power;
  const powerPill = getEl("hud-power-pill");
  const powerText = getEl("hud-power-text");
  const batBar = getEl("hud-bat-bar");
  const batText = getEl("hud-bat-text");

  const genDisplay = Math.round(p.genKw);
  const demandDisplay = Math.round(p.demandKw);
  const dischargeDisplay = p.batteryNetKw < -0.05 ? Math.round(-p.batteryNetKw) : 0;

  if (p.isLowPower) {
    const effPct = Math.round(p.efficiency * 100);
    powerText.textContent = `${Math.round(p.supplyKw)}/${demandDisplay}kW (${effPct}%)`;
    powerText.style.color = "var(--accent-red)";
  } else if (dischargeDisplay > 0) {
    powerText.textContent = `${genDisplay}+${dischargeDisplay}/${demandDisplay}kW`;
    powerText.style.color = "var(--accent-amber)";
  } else {
    powerText.textContent = `${genDisplay}/${demandDisplay}kW`;
    powerText.style.color = "var(--accent-teal)";
  }

  powerPill.classList.toggle("power-low", p.isLowPower);

  const batPct =
    p.batteryCapKws > 0 ? Math.min(100, (p.batteryStoredKws / p.batteryCapKws) * 100) : 0;
  batBar.style.width = `${batPct}%`;
  batBar.style.background = p.isLowPower
    ? "var(--accent-red)"
    : p.batteryNetKw < -0.05
      ? "var(--accent-amber)"
      : "var(--accent-teal)";
  batText.textContent =
    p.batteryCapKws > 0
      ? `🔋${Math.round(p.batteryStoredKws)}/${Math.round(p.batteryCapKws)}`
      : "🔋无电池";

  // 左上角日期表盘下方：紧凑研发倒计时悬浮条（仅当有科技正在研发时显示）
  const resPill = getEl("hud-research-pill");
  const resText = getEl("hud-research-text");
  const resSec = getEl("hud-research-sec");
  const resBar = getEl("hud-research-bar");

  if (state.activeResearch) {
    const def = TECHS[state.activeResearch.techId];
    const remSec = Math.max(
      0,
      Math.ceil((state.activeResearch.durationMs - state.activeResearch.elapsedMs) / 1000),
    );
    const resPct = Math.min(
      100,
      (state.activeResearch.elapsedMs / state.activeResearch.durationMs) * 100,
    );
    resPill.classList.remove("hidden");
    resText.textContent = isPaused ? `⏸ ${def.name}` : `研发：${def.name}`;
    resText.style.color = isPaused ? "var(--accent-red)" : "var(--ink-main)";
    resSec.textContent = `${remSec}s`;
    resSec.style.color = isPaused ? "var(--accent-red)" : "var(--accent-teal)";
    resBar.style.width = `${resPct}%`;
    resBar.style.background = isPaused ? "var(--accent-red)" : "var(--accent-teal)";
  } else {
    resPill.classList.add("hidden");
  }

  // 底部木质导航坞：大宗订单 / 地产交易独立锁定态提示
  const ordersUnlocked = isContractsUnlocked(state);
  const plotsUnlocked = isRealEstateUnlocked(state);
  const ordersBtn = getEl("tab-orders");
  const plotsBtn = getEl("tab-plots");

  ordersBtn.classList.toggle("dock-btn-locked", !ordersUnlocked);
  ordersBtn.title = ordersUnlocked
    ? "管理月度大宗长期订单"
    : "尚未解锁：需在【研究所】研发【大宗合约】";
  getEl("lock-orders").classList.toggle("hidden", ordersUnlocked);

  plotsBtn.classList.toggle("dock-btn-locked", !plotsUnlocked);
  plotsBtn.title = plotsUnlocked ? "区域矿场地产买断" : "尚未解锁：需在【研究所】研发【地产收购】";
  getEl("lock-plots").classList.toggle("hidden", plotsUnlocked);

  // 棋盘快捷统计
  getEl("quick-belt-spd").textContent = state.techs.precision_manufacturing
    ? `${(getBeltMs("conveyor") / 1000).toFixed(1)}s / ${(getBeltMs("fast_conveyor") / 1000).toFixed(1)}s`
    : `${(getBeltMs("conveyor") / 1000).toFixed(2)}s/格`;
  getEl("quick-fac-cnt").textContent =
    `仓${getStorageFacilityCount(state)}/${getFacilitySlotLimit(state, "storage")} · 电${getEnergyFacilityCount(state)}/${getFacilitySlotLimit(state, "energy")}`;

  // 引导目标
  const mText = getEl("milestone-text");
  const mStep = getEl("milestone-step");
  const nextStage = MILESTONE_STAGES.find((stage) => !state.stats[stage.key]);
  if (nextStage) {
    mText.textContent = nextStage.text;
    mText.title = nextStage.text;
    mStep.textContent = nextStage.stepLabel;
  } else {
    mText.textContent = MILESTONE_COMPLETE.text;
    mText.title = MILESTONE_COMPLETE.text;
    mStep.textContent = MILESTONE_COMPLETE.stepLabel;
  }
}

/**
 * 刷新左上角表盘渲染/后台推演状态徽章
 */
export function updateStatusBadge(isPaused: boolean, activeTab: TabId): void {
  const badge = getEl("status-badge");
  const dot = getEl("status-dot");
  const text = getEl("status-text");
  if (isPaused) {
    badge.className = "status-badge status-paused mono";
    dot.className = "dot";
    dot.style.background = "#e87a7a";
    text.textContent = "⏸ 已暂停";
  } else if (activeTab === "production") {
    badge.className = "status-badge status-on mono";
    dot.className = "dot dot-pulse";
    dot.style.background = "#67d59b";
    text.textContent = "⚡ 棋盘渲染中";
  } else {
    badge.className = "status-badge status-off mono";
    dot.className = "dot";
    dot.style.background = "#e3be78";
    text.textContent = "⚙ 后台推演中";
  }
}

/**
 * 刷新暂停按钮文案与高亮样式
 */
export function updatePauseButton(isPaused: boolean): void {
  const btn = getEl<HTMLButtonElement>("btn-pause");
  btn.textContent = isPaused ? "▶ 继续" : "⏸ 暂停";
  btn.className = isPaused ? "btn btn-sm btn-pause-active" : "btn btn-sm btn-amber";
}

/**
 * 刷新倍速按钮文案
 */
export function updateSpeedButton(speedMult: SpeedMultiplier): void {
  getEl<HTMLButtonElement>("btn-speed").textContent = `⏩ ${speedMult}x`;
}

/**
 * 切换可见舞台页面、大宗/地产独立子面板及底部 7 项导航坞高亮状态
 */
export function updateNavTabs(activeNav: DockNavId): void {
  const targetView = dockNavToTabId(activeNav);
  for (const tab of VIEW_TABS) {
    getEl(`view-${tab}`).classList.toggle("hidden", tab !== targetView);
  }
  getEl("panel-orders").classList.toggle("hidden", activeNav !== "orders");
  getEl("panel-plots").classList.toggle("hidden", activeNav !== "plots");

  for (const nav of DOCK_ITEMS) {
    getEl(`tab-${nav}`).classList.toggle("active", nav === activeNav);
  }
}

/**
 * 绑定悬浮 HUD 控制按钮、资源快捷跳转及底部 7 项导航坞事件
 */
export function bindHudEvents(handlers: {
  onTogglePause: () => void;
  onToggleSpeed: () => void;
  onOpenResetModal: () => void;
  onSwitchTab: (nav: DockNavId) => void;
}): void {
  getEl("btn-pause").addEventListener("click", handlers.onTogglePause);
  getEl("btn-speed").addEventListener("click", handlers.onToggleSpeed);
  getEl("btn-reset").addEventListener("click", handlers.onOpenResetModal);
  getEl("btn-goto-market").addEventListener("click", () => handlers.onSwitchTab("market"));
  getEl("btn-goto-facilities").addEventListener("click", () => handlers.onSwitchTab("facilities"));
  getEl("hud-wh-pill").addEventListener("click", () => handlers.onSwitchTab("market"));
  getEl("hud-power-pill").addEventListener("click", () => handlers.onSwitchTab("facilities"));
  getEl("hud-research-pill").addEventListener("click", () => handlers.onSwitchTab("research"));

  for (const nav of DOCK_ITEMS) {
    getEl(`tab-${nav}`).addEventListener("click", () => handlers.onSwitchTab(nav));
  }
}

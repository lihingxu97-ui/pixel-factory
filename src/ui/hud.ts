import {
  getEnergyFacilityCount,
  getFacilitySlotLimit,
  getStorageFacilityCount,
} from "../core/facilities";
import { getCompletedTechCount, isContractsUnlocked, isRealEstateUnlocked } from "../core/research";
import { getProductionRatePerMin } from "../core/simulation";
import type { GameState, SpeedMultiplier, TabId } from "../core/types";
import { getBeltMs, getWarehouseCap, getWarehouseUsed } from "../core/warehouse";
import { SECONDS_PER_MONTH } from "../data/config";
import { MILESTONE_COMPLETE, MILESTONE_STAGES } from "../data/milestones";
import { TECH_LIST, TECHS } from "../data/techs";
import { getEl } from "./dom";

const TAB_IDS: readonly TabId[] = [
  "production",
  "facilities",
  "market",
  "contracts",
  "research",
  "social",
];

/**
 * 刷新顶部状态栏、全局电力与蓄电池、研发进度、仓库容量告警、引导目标与快捷统计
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
    powerText.style.color = "#fda4af";
  } else if (dischargeDisplay > 0) {
    powerText.textContent = `${genDisplay}+${dischargeDisplay}/${demandDisplay}kW`;
    powerText.style.color = "#fbbf24";
  } else {
    powerText.textContent = `${genDisplay}/${demandDisplay}kW`;
    powerText.style.color = "#2dd4bf";
  }

  powerPill.classList.toggle("power-low", p.isLowPower);

  const batPct =
    p.batteryCapKws > 0 ? Math.min(100, (p.batteryStoredKws / p.batteryCapKws) * 100) : 0;
  batBar.style.width = `${batPct}%`;
  batBar.style.background = p.isLowPower
    ? "#f43f5e"
    : p.batteryNetKw < -0.05
      ? "#f59e0b"
      : "#38bdf8";
  batText.textContent =
    p.batteryCapKws > 0
      ? `🔋${Math.round(p.batteryStoredKws)}/${Math.round(p.batteryCapKws)}`
      : "🔋无电池";

  // 顶部研究所当前研发进度提示
  const resText = getEl("hud-research-text");
  const resSec = getEl("hud-research-sec");
  const resBar = getEl("hud-research-bar");
  const completedCount = getCompletedTechCount(state);
  const totalCount = TECH_LIST.length;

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
    resText.textContent = isPaused ? `⏸ ${def.name}` : def.name;
    resText.style.color = isPaused ? "#fda4af" : "var(--amber-light)";
    resSec.textContent = `${remSec}s`;
    resSec.style.color = isPaused ? "#fda4af" : "var(--amber-light)";
    resBar.style.width = `${resPct}%`;
    resBar.style.background = isPaused ? "#fb7185" : "#f59e0b";
  } else {
    resText.textContent = completedCount >= totalCount ? "全部研发完成" : "无研发任务";
    resText.style.color = completedCount >= totalCount ? "var(--teal-light)" : "var(--text)";
    resSec.textContent = `${completedCount}/${totalCount}`;
    resSec.style.color = "var(--text-muted)";
    resBar.style.width = `${(completedCount / totalCount) * 100}%`;
    resBar.style.background = completedCount >= totalCount ? "#2dd4bf" : "#38bdf8";
  }

  // 大宗与地产导航锁定态提示
  const contractsUnlocked = isContractsUnlocked(state) || isRealEstateUnlocked(state);
  getEl("tab-contracts").textContent = contractsUnlocked ? "📜 大宗与地产" : "🔒 大宗与地产";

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
 * 绑定顶部 HUD 控制按钮与六大导航标签事件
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
  getEl("btn-goto-facilities").addEventListener("click", () => handlers.onSwitchTab("facilities"));
  getEl("hud-power-pill").addEventListener("click", () => handlers.onSwitchTab("facilities"));
  getEl("hud-research-pill").addEventListener("click", () => handlers.onSwitchTab("research"));

  for (const tab of TAB_IDS) {
    getEl(`tab-${tab}`).addEventListener("click", () => handlers.onSwitchTab(tab));
  }
}

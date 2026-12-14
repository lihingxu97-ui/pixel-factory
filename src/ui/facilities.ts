import {
  getEnergyFacilityCount,
  getFacilitySlotLimit,
  getStorageFacilityCapBonus,
  getStorageFacilityCount,
} from "../core/facilities";
import { getCoalGeneratorFuelIntervalMs, getCoalGeneratorPowerKw } from "../core/power";
import { isFacilityUnlocked } from "../core/research";
import type { FacilitySlot, GameState } from "../core/types";
import { getWarehouseCap, getWarehouseUsed } from "../core/warehouse";
import {
  ENERGY_FACILITIES,
  FACILITIES,
  STORAGE_FACILITIES,
  type FacilityDef,
  type FacilityId,
  type FacilityZone,
} from "../data/facilities";
import { TECHS } from "../data/techs";
import { getEl } from "./dom";

type CachedSlotEntry =
  | {
      readonly key: "empty";
      readonly root: HTMLDivElement;
      readonly buildBtns: readonly {
        readonly def: FacilityDef;
        readonly btn: HTMLButtonElement;
        readonly rightEl: HTMLSpanElement | null;
      }[];
    }
  | {
      readonly key: string;
      readonly root: HTMLDivElement;
      readonly badgeEl: HTMLSpanElement;
      readonly descEl: HTMLDivElement;
      readonly upgradeBtn: HTMLButtonElement | null;
    };

const slotCaches: Record<FacilityZone, CachedSlotEntry[]> = {
  storage: [],
  energy: [],
};

function createSlotEntry(
  zone: FacilityZone,
  idx: number,
  slot: FacilitySlot | null,
  slotKey: string,
): CachedSlotEntry {
  const zoneLabel = zone === "storage" ? "仓储槽" : "能源槽";
  const card = document.createElement("div");

  const topWrap = document.createElement("div");
  const header = document.createElement("div");
  header.className = "slot-header";

  const indexEl = document.createElement("span");
  indexEl.className = "slot-index mono";
  indexEl.textContent = `${zoneLabel} #${idx + 1}`;

  const badgeEl = document.createElement("span");
  badgeEl.className = "slot-badge";
  header.append(indexEl, badgeEl);

  if (slot) {
    const def = FACILITIES[slot.facilityId];
    card.className = "slot-card slot-occupied";

    const titleEl = document.createElement("div");
    titleEl.className = "slot-title";
    titleEl.textContent = `${def.icon} ${def.name}`;

    const descEl = document.createElement("div");
    descEl.className = "slot-desc";
    descEl.textContent = def.desc;

    topWrap.append(header, titleEl, descEl);

    const actionWrap = document.createElement("div");
    actionWrap.className = "slot-actions";

    let upgradeBtn: HTMLButtonElement | null = null;
    if (def.upgradeTo && def.upgradeCost !== undefined) {
      const targetDef = FACILITIES[def.upgradeTo];
      upgradeBtn = document.createElement("button");
      upgradeBtn.dataset.facUpgradeZone = zone;
      upgradeBtn.dataset.facUpgradeSlot = String(idx);
      upgradeBtn.className = "btn btn-sm btn-amber";
      upgradeBtn.textContent = `⬆️ 升级为${targetDef.name} (${def.upgradeCost}G · +${targetDef.warehouseCapBonus}库容)`;
      actionWrap.appendChild(upgradeBtn);
    }

    const removeBtn = document.createElement("button");
    removeBtn.dataset.facRemoveZone = zone;
    removeBtn.dataset.facSlot = String(idx);
    removeBtn.className = "btn btn-sm btn-rose";
    removeBtn.textContent = `拆除 (返还 ${def.cost}G)`;
    actionWrap.appendChild(removeBtn);

    card.append(topWrap, actionWrap);
    return { key: slotKey, root: card, badgeEl, descEl, upgradeBtn };
  }

  card.className = "slot-card slot-empty";
  badgeEl.textContent = "空闲";

  const descEl = document.createElement("div");
  descEl.className = "slot-desc";
  descEl.textContent =
    zone === "storage"
      ? "可部署仓储设施以扩充全局仓库上限。"
      : "选择一种发电或储能设施部署至本槽位：";
  topWrap.append(header, descEl);

  const actions = document.createElement("div");
  actions.className = "slot-actions";

  const defs = zone === "storage" ? STORAGE_FACILITIES : ENERGY_FACILITIES;
  const buildBtns = defs.map((def) => {
    const btn = document.createElement("button");
    btn.dataset.facBuildZone = zone;
    btn.dataset.facSlot = String(idx);
    btn.dataset.facId = def.id;
    btn.className = def.id === "basic_warehouse" ? "btn btn-sm btn-teal" : "btn btn-sm";
    btn.style.width = "100%";
    btn.style.justifyContent = "space-between";
    btn.title = def.desc;

    const leftSpan = document.createElement("span");
    leftSpan.textContent = `${def.icon} ${def.name}`;
    const rightSpan = document.createElement("span");
    rightSpan.className = "mono";
    rightSpan.style.color =
      def.id === "basic_warehouse" ? "var(--ink-on-wood)" : "var(--accent-amber)";
    btn.append(leftSpan, rightSpan);

    actions.appendChild(btn);
    return { def, btn, rightEl: rightSpan };
  });

  card.append(topWrap, actions);
  return { key: "empty", root: card, buildBtns };
}

function patchSlotEntry(entry: CachedSlotEntry, slot: FacilitySlot | null, state: GameState): void {
  if (entry.key === "empty" || !slot) {
    if (entry.key === "empty") {
      for (const item of entry.buildBtns) {
        const def = item.def;
        const unlocked = isFacilityUnlocked(state, def.id);
        const reqName = def.requiredTech ? TECHS[def.requiredTech].name : "";
        item.btn.disabled = !unlocked || state.gold < def.cost;
        if (item.rightEl) {
          if (!unlocked) {
            item.rightEl.textContent = `🔒 需【${reqName}】`;
            item.rightEl.style.color = "var(--accent-red)";
          } else {
            const tag = def.warehouseCapBonus
              ? `+${def.warehouseCapBonus}库容`
              : def.id === "coal_generator"
                ? `+${getCoalGeneratorPowerKw(state)}kW`
                : def.powerGenKw
                  ? `+${def.powerGenKw}kW`
                  : `${def.batteryCapKws}kW·s`;
            item.rightEl.textContent = `${def.cost}G · ${tag}`;
            item.rightEl.style.color =
              def.id === "basic_warehouse" ? "var(--ink-on-wood)" : "var(--accent-amber)";
          }
        }
      }
    }
    return;
  }

  const def = FACILITIES[slot.facilityId];
  const p = state.power;
  entry.root.classList.toggle("slot-warn", slot.outOfFuel);

  if (entry.upgradeBtn && def.upgradeTo && def.upgradeCost !== undefined) {
    const canUpgradeTech = isFacilityUnlocked(state, def.upgradeTo);
    entry.upgradeBtn.classList.toggle("hidden", !canUpgradeTech);
    entry.upgradeBtn.disabled = !canUpgradeTech || state.gold < def.upgradeCost;
  }

  if (slot.facilityId === "basic_warehouse" || slot.facilityId === "transit_warehouse") {
    entry.badgeEl.className = "slot-badge slot-badge-teal";
    entry.badgeEl.textContent = "运行中";
    entry.descEl.textContent = def.desc;
  } else if (slot.facilityId === "wind_turbine") {
    entry.badgeEl.className = "slot-badge slot-badge-teal";
    entry.badgeEl.textContent = "运行中";
    entry.descEl.innerHTML = `持续输出 <b class="mono" style="color:var(--teal-light)">+${def.powerGenKw}kW</b>（零消耗）`;
  } else if (slot.facilityId === "coal_generator") {
    const powerKw = getCoalGeneratorPowerKw(state);
    const interval = getCoalGeneratorFuelIntervalMs(state);
    const intervalSec = Math.round(interval / 1000);
    if (slot.outOfFuel) {
      entry.badgeEl.className = "slot-badge slot-badge-rose";
      entry.badgeEl.textContent = "缺煤停机";
      entry.descEl.innerHTML = `<b style="color:var(--rose)">全局仓库煤炭不足！</b>请去【交易区】采购煤炭（当前 ${state.warehouse.coal || 0}）。`;
    } else if (slot.isFueled) {
      const leftSec = Math.max(0, (interval - slot.fuelTimerMs) / 1000).toFixed(1);
      entry.badgeEl.className = "slot-badge slot-badge-amber";
      entry.badgeEl.textContent = `燃烧 +${powerKw}kW`;
      entry.descEl.innerHTML = `稳定发电 <b class="mono" style="color:var(--amber-light)">+${powerKw}kW</b>（${intervalSec}s/煤）· 下次耗煤 <b class="mono">${leftSec}s</b>（余煤 ${state.warehouse.coal || 0}）`;
    } else {
      entry.badgeEl.className = "slot-badge";
      entry.badgeEl.textContent = "待点火";
      entry.descEl.textContent = `已就绪，模拟运行后将自动消耗 1 煤炭点火发电（+${powerKw}kW，${intervalSec}s/煤）。`;
    }
  } else if (slot.facilityId === "grid_battery") {
    const net = state.power.batteryNetKw;
    if (net > 0.05) {
      entry.badgeEl.className = "slot-badge slot-badge-teal";
      entry.badgeEl.textContent = `充电中 +${net.toFixed(0)}kW`;
    } else if (net < -0.05) {
      entry.badgeEl.className = "slot-badge slot-badge-amber";
      entry.badgeEl.textContent = `放电中 ${net.toFixed(0)}kW`;
    } else {
      entry.badgeEl.className = "slot-badge";
      entry.badgeEl.textContent = "待命";
    }
    entry.descEl.innerHTML = `提供 <b class="mono" style="color:var(--teal-light)">+${def.batteryCapKws}kW·s</b> 储能上限（全网 ${Math.round(p.batteryStoredKws)}/${Math.round(p.batteryCapKws)} kW·s）`;
  }
}

function syncZoneGrid(
  zone: FacilityZone,
  gridEl: HTMLElement,
  slots: readonly (FacilitySlot | null)[],
  limit: number,
  state: GameState,
): void {
  const cache = slotCaches[zone];

  // 槽位上限收缩时清理多余节点
  while (cache.length > limit) {
    const removed = cache.pop();
    removed?.root.remove();
  }

  for (let idx = 0; idx < limit; idx += 1) {
    const slot = slots[idx] ?? null;
    const slotKey = slot ? `occupied:${slot.facilityId}` : "empty";
    let entry = cache[idx];

    if (!entry || entry.root.parentElement !== gridEl || entry.key !== slotKey) {
      const nextEntry = createSlotEntry(zone, idx, slot, slotKey);
      if (entry && entry.root.parentElement === gridEl) {
        entry.root.replaceWith(nextEntry.root);
      } else {
        gridEl.appendChild(nextEntry.root);
      }
      cache[idx] = nextEntry;
      entry = nextEntry;
    }

    patchSlotEntry(entry, slot, state);
  }
}

/**
 * 渲染独立【工坊设施】面板（仓储区 + 能源区槽位就地更新，支持科技解锁、仓库升级与热能优化显示）
 */
export function renderFacilities(state: GameState): void {
  const storageLimit = getFacilitySlotLimit(state, "storage");
  const energyLimit = getFacilitySlotLimit(state, "energy");
  const storageUsed = getStorageFacilityCount(state);
  const energyUsed = getEnergyFacilityCount(state);

  getEl("fac-main-lv").textContent = `Lv.${state.mainBuildingLevel}`;
  getEl("fac-storage-meta").textContent =
    `已用 ${storageUsed} / ${storageLimit} 槽 · 仓库扩容 +${getStorageFacilityCapBonus(state)}（总库容 ${getWarehouseUsed(state)}/${getWarehouseCap(state)}）`;

  const p = state.power;
  const effPct = Math.round(p.efficiency * 100);
  const energyMeta = getEl("fac-energy-meta");
  energyMeta.textContent = `已用 ${energyUsed} / ${energyLimit} 槽 · 发电 ${Math.round(p.genKw)}kW / 耗电 ${Math.round(p.demandKw)}kW · 效率 ${effPct}% · 储能 ${Math.round(p.batteryStoredKws)}/${Math.round(p.batteryCapKws)} kW·s`;
  energyMeta.style.color = p.isLowPower ? "var(--rose)" : "var(--teal-light)";

  syncZoneGrid(
    "storage",
    getEl("storage-slots-grid"),
    state.facilities.storage,
    storageLimit,
    state,
  );
  syncZoneGrid("energy", getEl("energy-slots-grid"), state.facilities.energy, energyLimit, state);
}

/**
 * 绑定【工坊设施】建造、升级与拆除交互事件
 */
export function bindFacilitiesEvents(handlers: {
  onBuild: (zone: FacilityZone, slotIndex: number, facilityId: FacilityId) => void;
  onUpgrade: (zone: FacilityZone, slotIndex: number) => void;
  onRemove: (zone: FacilityZone, slotIndex: number) => void;
}): void {
  const container = getEl("view-facilities");
  container.addEventListener("click", (e) => {
    const buildBtn = (e.target as HTMLElement).closest<HTMLButtonElement>("[data-fac-build-zone]");
    if (buildBtn && !buildBtn.disabled) {
      const zone = buildBtn.dataset.facBuildZone as FacilityZone | undefined;
      const slotIndex = Number(buildBtn.dataset.facSlot ?? "-1");
      const facilityId = buildBtn.dataset.facId as FacilityId | undefined;
      if (zone && facilityId && slotIndex >= 0) {
        handlers.onBuild(zone, slotIndex, facilityId);
      }
      return;
    }

    const upgradeBtn = (e.target as HTMLElement).closest<HTMLButtonElement>(
      "[data-fac-upgrade-slot]",
    );
    if (upgradeBtn && !upgradeBtn.disabled) {
      const zone = upgradeBtn.dataset.facUpgradeZone as FacilityZone | undefined;
      const slotIndex = Number(upgradeBtn.dataset.facUpgradeSlot ?? "-1");
      if (zone && slotIndex >= 0) {
        handlers.onUpgrade(zone, slotIndex);
      }
      return;
    }

    const removeBtn = (e.target as HTMLElement).closest<HTMLButtonElement>(
      "[data-fac-remove-zone]",
    );
    if (removeBtn && !removeBtn.disabled) {
      const zone = removeBtn.dataset.facRemoveZone as FacilityZone | undefined;
      const slotIndex = Number(removeBtn.dataset.facSlot ?? "-1");
      if (zone && slotIndex >= 0) {
        handlers.onRemove(zone, slotIndex);
      }
    }
  });
}

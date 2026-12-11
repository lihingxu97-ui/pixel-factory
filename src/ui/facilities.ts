import {
  getEnergyFacilityCount,
  getFacilitySlotLimit,
  getStorageFacilityCapBonus,
  getStorageFacilityCount,
} from "../core/facilities";
import type { GameState } from "../core/types";
import { getWarehouseCap, getWarehouseUsed } from "../core/warehouse";
import {
  ENERGY_FACILITIES,
  FACILITIES,
  STORAGE_FACILITIES,
  type FacilityId,
  type FacilityZone,
} from "../data/facilities";
import { getEl } from "./dom";

/**
 * 渲染独立【工坊设施】面板（仓储区 4 槽 + 能源区 4 槽与实时电网概览）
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

  // 渲染仓储区槽位
  getEl("storage-slots-grid").innerHTML = state.facilities.storage
    .slice(0, storageLimit)
    .map((slot, idx) => {
      if (slot) {
        const def = FACILITIES[slot.facilityId];
        return `
          <div class="slot-card slot-occupied">
            <div>
              <div class="slot-header">
                <span class="slot-index mono">仓储槽 #${idx + 1}</span>
                <span class="slot-badge slot-badge-teal">运行中</span>
              </div>
              <div class="slot-title">${def.icon} ${def.name}</div>
              <div class="slot-desc">${def.desc}</div>
            </div>
            <button data-fac-remove-zone="storage" data-fac-slot="${idx}" class="btn btn-sm btn-rose">
              拆除 (返还 ${def.cost}G)
            </button>
          </div>
        `;
      }

      const buildButtons = STORAGE_FACILITIES.map(
        (def) => `
          <button
            data-fac-build-zone="storage"
            data-fac-slot="${idx}"
            data-fac-id="${def.id}"
            ${state.gold < def.cost ? "disabled" : ""}
            class="btn btn-sm btn-teal"
            style="width:100%"
          >
            ${def.icon} 建造${def.name} (${def.cost}G · +${def.warehouseCapBonus}库容)
          </button>
        `,
      ).join("");

      return `
        <div class="slot-card slot-empty">
          <div>
            <div class="slot-header">
              <span class="slot-index mono">仓储槽 #${idx + 1}</span>
              <span class="slot-badge">空闲</span>
            </div>
            <div class="slot-desc">可部署仓储设施以扩充全局仓库上限。</div>
          </div>
          <div class="slot-actions">${buildButtons}</div>
        </div>
      `;
    })
    .join("");

  // 渲染能源区槽位
  getEl("energy-slots-grid").innerHTML = state.facilities.energy
    .slice(0, energyLimit)
    .map((slot, idx) => {
      if (slot) {
        const def = FACILITIES[slot.facilityId];
        let statusBadge = `<span class="slot-badge slot-badge-teal">运行中</span>`;
        let statusLine = def.desc;

        if (slot.facilityId === "wind_turbine") {
          statusLine = `持续输出 <b class="mono" style="color:var(--teal-light)">+${def.powerGenKw}kW</b>（零消耗）`;
        } else if (slot.facilityId === "coal_generator") {
          const interval = def.fuelIntervalMs ?? 5000;
          if (slot.outOfFuel) {
            statusBadge = `<span class="slot-badge slot-badge-rose">缺煤停机</span>`;
            statusLine = `<b style="color:var(--rose)">全局仓库煤炭不足！</b>请去【简易集市】购入煤炭（当前 ${state.warehouse.coal || 0}）。`;
          } else if (slot.isFueled) {
            const leftSec = Math.max(0, (interval - slot.fuelTimerMs) / 1000).toFixed(1);
            statusBadge = `<span class="slot-badge slot-badge-amber">燃烧 +50kW</span>`;
            statusLine = `稳定发电 <b class="mono" style="color:var(--amber-light)">+${def.powerGenKw}kW</b> · 下次耗煤 <b class="mono">${leftSec}s</b>（仓库余煤 ${state.warehouse.coal || 0}）`;
          } else {
            statusBadge = `<span class="slot-badge">待点火</span>`;
            statusLine = `已就绪，模拟运行后将自动消耗 1 煤炭点火发电（+50kW）。`;
          }
        } else if (slot.facilityId === "grid_battery") {
          const net = state.power.batteryNetKw;
          if (net > 0.05) {
            statusBadge = `<span class="slot-badge slot-badge-teal">充电中 +${net.toFixed(0)}kW</span>`;
          } else if (net < -0.05) {
            statusBadge = `<span class="slot-badge slot-badge-amber">放电中 ${net.toFixed(0)}kW</span>`;
          } else {
            statusBadge = `<span class="slot-badge">待命</span>`;
          }
          statusLine = `提供 <b class="mono" style="color:var(--teal-light)">+${def.batteryCapKws}kW·s</b> 储能上限（全网 ${Math.round(p.batteryStoredKws)}/${Math.round(p.batteryCapKws)} kW·s）`;
        }

        return `
          <div class="slot-card slot-occupied ${slot.outOfFuel ? "slot-warn" : ""}">
            <div>
              <div class="slot-header">
                <span class="slot-index mono">能源槽 #${idx + 1}</span>
                ${statusBadge}
              </div>
              <div class="slot-title">${def.icon} ${def.name}</div>
              <div class="slot-desc">${statusLine}</div>
            </div>
            <button data-fac-remove-zone="energy" data-fac-slot="${idx}" class="btn btn-sm btn-rose">
              拆除 (返还 ${def.cost}G)
            </button>
          </div>
        `;
      }

      const buildButtons = ENERGY_FACILITIES.map((def) => {
        const tag = def.powerGenKw ? `+${def.powerGenKw}kW` : `${def.batteryCapKws}kW·s`;
        return `
          <button
            data-fac-build-zone="energy"
            data-fac-slot="${idx}"
            data-fac-id="${def.id}"
            ${state.gold < def.cost ? "disabled" : ""}
            class="btn btn-sm"
            style="width:100%;justify-content:space-between;"
            title="${def.desc}"
          >
            <span>${def.icon} ${def.name}</span>
            <span class="mono" style="color:var(--amber-light)">${def.cost}G · ${tag}</span>
          </button>
        `;
      }).join("");

      return `
        <div class="slot-card slot-empty">
          <div>
            <div class="slot-header">
              <span class="slot-index mono">能源槽 #${idx + 1}</span>
              <span class="slot-badge">空闲</span>
            </div>
            <div class="slot-desc">选择一种发电或储能设施部署至本槽位：</div>
          </div>
          <div class="slot-actions">${buildButtons}</div>
        </div>
      `;
    })
    .join("");
}

/**
 * 绑定【工坊设施】建造与拆除交互事件
 */
export function bindFacilitiesEvents(handlers: {
  onBuild: (zone: FacilityZone, slotIndex: number, facilityId: FacilityId) => void;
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

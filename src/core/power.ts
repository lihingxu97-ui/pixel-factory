import { BUILDINGS } from "../data/buildings";
import { GRID_H, GRID_W } from "../data/config";
import { FACILITIES } from "../data/facilities";
import { COAL_GEN_OPT_FUEL_INTERVAL_MS, COAL_GEN_OPT_POWER_KW } from "../data/techs";
import type { GameState, PowerState } from "./types";

/**
 * 获取当前科技状态下单个火力发电机的发电功率（含热能优化 +65kW）
 */
export function getCoalGeneratorPowerKw(state: GameState): number {
  return state.techs.thermal_optimization
    ? COAL_GEN_OPT_POWER_KW
    : (FACILITIES.coal_generator.powerGenKw ?? 50);
}

/**
 * 获取当前科技状态下单个火力发电机的耗煤间隔毫秒数（含热能优化 10s/煤）
 */
export function getCoalGeneratorFuelIntervalMs(state: GameState): number {
  return state.techs.thermal_optimization
    ? COAL_GEN_OPT_FUEL_INTERVAL_MS
    : (FACILITIES.coal_generator.fuelIntervalMs ?? 5000);
}

/**
 * 创建初始空白全局电力状态
 */
export function createInitialPowerState(): PowerState {
  return {
    genKw: 0,
    demandKw: 0,
    supplyKw: 0,
    batteryNetKw: 0,
    batteryStoredKws: 0,
    batteryCapKws: 0,
    efficiency: 1,
    isLowPower: false,
  };
}

/**
 * 统计网格上所有电动建筑的总耗电需求（kW）
 */
export function getTotalPowerDemandKw(state: GameState): number {
  let demand = 0;
  for (let y = 0; y < GRID_H; y += 1) {
    for (let x = 0; x < GRID_W; x += 1) {
      const cell = state.grid[y][x];
      if (cell && cell.isMaster) {
        demand += BUILDINGS[cell.type].powerKw;
      }
    }
  }
  return demand;
}

/**
 * 统计能源区全部电网蓄电池的总储能容量（kW·s）
 */
export function getTotalBatteryCapKws(state: GameState): number {
  let cap = 0;
  for (const slot of state.facilities.energy) {
    if (!slot) continue;
    cap += FACILITIES[slot.facilityId].batteryCapKws ?? 0;
  }
  return cap;
}

/**
 * 统计当前发电机可提供的瞬时发电功率（kW，不推进燃料计时器，用于静态快照刷新）
 */
function getCurrentGeneratorKw(state: GameState): number {
  let gen = 0;
  for (const slot of state.facilities.energy) {
    if (!slot) continue;
    const def = FACILITIES[slot.facilityId];
    if (!def.powerGenKw) continue;
    const kw =
      slot.facilityId === "coal_generator" ? getCoalGeneratorPowerKw(state) : def.powerGenKw;
    if (def.fuelItem) {
      if (slot.isFueled) {
        gen += kw;
      }
    } else {
      gen += kw;
    }
  }
  return gen;
}

/**
 * 立即重算全局电力快照（不消耗燃料、不推进充放电，供建造/拆除/科技完成或暂停时同步 HUD）
 */
export function recomputePowerSnapshot(state: GameState): PowerState {
  const demandKw = getTotalPowerDemandKw(state);
  const batteryCapKws = getTotalBatteryCapKws(state);
  const stored = Math.min(state.power.batteryStoredKws, batteryCapKws);
  const genKw = getCurrentGeneratorKw(state);

  let supplyKw = genKw;
  let batteryNetKw = 0;

  if (genKw < demandKw && stored > 0) {
    // 蓄电池有余电可补偿差额
    const deficit = demandKw - genKw;
    supplyKw = demandKw;
    batteryNetKw = -deficit;
  } else if (genKw > demandKw && stored < batteryCapKws) {
    batteryNetKw = genKw - demandKw;
  }

  const efficiency = demandKw > 0 ? Math.min(1, supplyKw / demandKw) : 1;
  const isLowPower = demandKw > 0 && supplyKw + 1e-6 < demandKw;

  state.power.genKw = genKw;
  state.power.demandKw = demandKw;
  state.power.supplyKw = supplyKw;
  state.power.batteryNetKw = batteryNetKw;
  state.power.batteryStoredKws = stored;
  state.power.batteryCapKws = batteryCapKws;
  state.power.efficiency = efficiency;
  state.power.isLowPower = isLowPower;
  return state.power;
}

/**
 * 推进单步全局电力演算：处理火力发电耗煤、风电出力、蓄电池自动充放电及欠电降速比例
 */
export function stepPower(state: GameState, dtMs: number): PowerState {
  const dtSec = dtMs / 1000;
  const demandKw = getTotalPowerDemandKw(state);
  const batteryCapKws = getTotalBatteryCapKws(state);
  let batteryStoredKws = Math.min(state.power.batteryStoredKws, batteryCapKws);

  // 1. 统计各能源槽位发电量并处理火力发电机自动耗煤逻辑（含热能优化动态参数）
  let genKw = 0;
  for (const slot of state.facilities.energy) {
    if (!slot) continue;
    const def = FACILITIES[slot.facilityId];
    if (!def.powerGenKw) continue;

    if (def.fuelItem && def.fuelIntervalMs) {
      const fuelId = def.fuelItem;
      const interval =
        slot.facilityId === "coal_generator"
          ? getCoalGeneratorFuelIntervalMs(state)
          : def.fuelIntervalMs;
      const powerKw =
        slot.facilityId === "coal_generator" ? getCoalGeneratorPowerKw(state) : def.powerGenKw;

      if (!slot.isFueled) {
        if ((state.warehouse[fuelId] || 0) >= 1) {
          state.warehouse[fuelId] -= 1;
          slot.isFueled = true;
          slot.outOfFuel = false;
          slot.fuelTimerMs = 0;
        } else {
          slot.outOfFuel = true;
          slot.fuelTimerMs = 0;
        }
      }

      if (slot.isFueled) {
        genKw += powerKw;
        slot.fuelTimerMs += dtMs;
        while (slot.fuelTimerMs >= interval) {
          if ((state.warehouse[fuelId] || 0) >= 1) {
            state.warehouse[fuelId] -= 1;
            slot.fuelTimerMs -= interval;
            slot.outOfFuel = false;
          } else {
            slot.fuelTimerMs = 0;
            slot.isFueled = false;
            slot.outOfFuel = true;
            break;
          }
        }
      }
    } else {
      // 无燃料发电机（如风力发电机）稳定满发
      genKw += def.powerGenKw;
    }
  }

  // 2. 余电自动充电 / 缺电自动放电
  let supplyKw = genKw;
  let batteryNetKw = 0;
  const netKw = genKw - demandKw;

  if (netKw > 0) {
    if (batteryCapKws > 0 && batteryStoredKws < batteryCapKws && dtSec > 0) {
      const added = Math.min(netKw * dtSec, batteryCapKws - batteryStoredKws);
      batteryStoredKws += added;
      batteryNetKw = added / dtSec;
    }
  } else if (netKw < 0) {
    const deficitKw = -netKw;
    if (batteryStoredKws > 0 && dtSec > 0) {
      const discharged = Math.min(deficitKw * dtSec, batteryStoredKws);
      batteryStoredKws -= discharged;
      const dischargeKw = discharged / dtSec;
      supplyKw = genKw + dischargeKw;
      batteryNetKw = -dischargeKw;
    }
  }

  // 3. 计算全局供电效率与欠电告警
  const efficiency = demandKw > 0 ? Math.min(1, supplyKw / demandKw) : 1;
  const isLowPower = demandKw > 0 && supplyKw + 1e-6 < demandKw;

  state.power.genKw = genKw;
  state.power.demandKw = demandKw;
  state.power.supplyKw = supplyKw;
  state.power.batteryNetKw = batteryNetKw;
  state.power.batteryStoredKws = batteryStoredKws;
  state.power.batteryCapKws = batteryCapKws;
  state.power.efficiency = efficiency;
  state.power.isLowPower = isLowPower;
  return state.power;
}

import { BUILDINGS } from "../data/buildings";
import {
  BASE_BELT_MS,
  DIRS,
  MACHINE_BUFFER_LIMIT,
  MANUAL_FURNACE_CONFIG,
  PRODUCTION_WINDOW_MS,
  SECONDS_PER_MONTH,
  SPLITTER_DIR_OFFSETS,
} from "../data/config";
import { ITEMS, type ItemId, type RawItemId } from "../data/items";
import { CONTRACTS, PLOTS } from "../data/market";
import { findReadyRecipe, getRecipesForBuilding, isAcceptedMachineInput } from "../data/recipes";
import { collectMasters, getMasterAt, getPorts } from "./grid";
import { stepPower } from "./power";
import { getProcessingSpeedMult, isRawInputItemUnlocked, stepResearch } from "./research";
import type { Direction, GameNotification, GameState, RawFeedMode, SpeedMultiplier } from "./types";
import { getWarehouseCap, getWarehouseUsed, isWarehouseFull } from "./warehouse";

/**
 * 为指定坐标的【原料进口】绑定或解绑原料类型（校验对应原料是否已解锁）
 */
export function bindRawInputItem(
  state: GameState,
  mx: number,
  my: number,
  itemId: RawItemId | null,
): boolean {
  const m = getMasterAt(state.grid, mx, my);
  if (!m || m.type !== "raw_input") return false;
  if (itemId !== null && !isRawInputItemUnlocked(state, itemId)) {
    return false;
  }
  m.boundItem = itemId;
  m.timer = 0;
  m.shortage =
    !(m.feedMode === "limited" && (m.feedRemaining ?? 0) <= 0) &&
    (!itemId || (state.warehouse[itemId] || 0) <= 0);
  return true;
}

/**
 * 设置【原料进口】的投放模式（无限投放 / 定量投放 N 个）
 */
export function setRawInputFeedConfig(
  state: GameState,
  mx: number,
  my: number,
  mode: RawFeedMode,
  targetAmount?: number,
): boolean {
  const m = getMasterAt(state.grid, mx, my);
  if (!m || m.type !== "raw_input") return false;

  m.feedMode = mode;
  m.timer = 0;
  if (mode === "limited") {
    const quota =
      targetAmount !== undefined && Number.isFinite(targetAmount)
        ? Math.max(0, Math.floor(targetAmount))
        : Math.max(1, m.feedTarget ?? 10);
    m.feedTarget = quota;
    m.feedRemaining = quota;
    m.shortage = quota > 0 && (!m.boundItem || (state.warehouse[m.boundItem] || 0) <= 0);
  } else {
    m.shortage = !m.boundItem || (state.warehouse[m.boundItem] || 0) <= 0;
  }
  return true;
}

export type LoadManualFurnaceResult =
  | { readonly ok: true }
  | {
      readonly ok: false;
      readonly reason: "not_found" | "busy" | "missing_iron" | "missing_coal" | "missing_both";
    };

/**
 * 向指定坐标的【手动土炉】投入 1 铁矿 + 1 煤炭（从全局仓库扣除）并启动冶炼
 */
export function loadManualFurnace(
  state: GameState,
  mx: number,
  my: number,
): LoadManualFurnaceResult {
  const m = getMasterAt(state.grid, mx, my);
  if (!m || m.type !== "manual_furnace" || !m.furnace) {
    return { ok: false, reason: "not_found" };
  }
  if (m.furnace.status !== "idle") {
    return { ok: false, reason: "busy" };
  }

  const needIron = MANUAL_FURNACE_CONFIG.inputs.iron_ore;
  const needCoal = MANUAL_FURNACE_CONFIG.inputs.coal;
  const hasIron = (state.warehouse.iron_ore || 0) >= needIron;
  const hasCoal = (state.warehouse.coal || 0) >= needCoal;

  if (!hasIron && !hasCoal) return { ok: false, reason: "missing_both" };
  if (!hasIron) return { ok: false, reason: "missing_iron" };
  if (!hasCoal) return { ok: false, reason: "missing_coal" };

  state.warehouse.iron_ore -= needIron;
  state.warehouse.coal -= needCoal;
  m.furnace.status = "smelting";
  m.furnace.timer = 0;
  m.furnace.notifiedDone = false;
  return { ok: true };
}

export type CollectManualFurnaceResult =
  | { readonly ok: true; readonly itemId: ItemId; readonly qty: number }
  | { readonly ok: false; readonly reason: "not_found" | "not_ready" | "warehouse_full" };

/**
 * 从已完成冶炼的【手动土炉】取出 1 铁锭至全局仓库（受仓库上限校验）
 */
export function collectManualFurnace(
  state: GameState,
  mx: number,
  my: number,
  nowMs: number = Date.now(),
): CollectManualFurnaceResult {
  const m = getMasterAt(state.grid, mx, my);
  if (!m || m.type !== "manual_furnace" || !m.furnace) {
    return { ok: false, reason: "not_found" };
  }
  if (m.furnace.status !== "done") {
    return { ok: false, reason: "not_ready" };
  }

  const qty = MANUAL_FURNACE_CONFIG.outputQty;
  const space = getWarehouseCap(state) - getWarehouseUsed(state);
  if (space < qty) {
    return { ok: false, reason: "warehouse_full" };
  }

  const outItem = MANUAL_FURNACE_CONFIG.output;
  state.warehouse[outItem] = (state.warehouse[outItem] || 0) + qty;
  state.prodTimes.push(nowMs);
  m.furnace.status = "idle";
  m.furnace.timer = 0;
  m.furnace.notifiedDone = false;
  return { ok: true, itemId: outItem, qty };
}

/**
 * 尝试向目标格推送一件物品（支持传送带/高速传送带/分流器、十字交叉带双通道、成品出口爆仓校验、多格机器端口匹配）
 */
export function tryPushTo(
  state: GameState,
  tx: number,
  ty: number,
  itemId: ItemId,
  nowMs: number = Date.now(),
  pushDir?: Direction,
): boolean {
  const m = getMasterAt(state.grid, tx, ty);
  if (!m) return false;

  if (m.type === "conveyor" || m.type === "fast_conveyor" || m.type === "splitter") {
    if (m.item === null) {
      m.item = itemId;
      m.timer = 0;
      return true;
    }
    return false;
  }

  if (m.type === "cross_conveyor") {
    if (!m.cross || pushDir === undefined) return false;
    // 水平方向(1:右, 3:左)走 horizontal 通道；垂直方向(0:上, 2:下)走 vertical 通道
    const lane = pushDir === 1 || pushDir === 3 ? m.cross.horizontal : m.cross.vertical;
    if (lane.item === null) {
      lane.item = itemId;
      lane.dir = pushDir;
      lane.timer = 0;
      return true;
    }
    return false;
  }

  if (m.type === "output") {
    // 爆仓检测：库存已满则亮红灯拒收，绝不销毁物品
    if (isWarehouseFull(state)) {
      m.blocked = true;
      return false;
    }
    m.blocked = false;
    state.warehouse[itemId] = (state.warehouse[itemId] || 0) + 1;
    state.prodTimes.push(nowMs);
    if (itemId === "precision_mech") {
      state.stats.builtMech = true;
    }
    return true;
  }

  // 检查是否命中多格机器的合法入口格
  const ports = getPorts(m.type, m.dir, m.mx, m.my);
  const hitInput = ports.inputs.some((port) => port.x === tx && port.y === ty);
  if (!hitInput) return false;

  if (!isAcceptedMachineInput(m.type, itemId)) return false;

  const limit = BUILDINGS[m.type].bufferLimit ?? MACHINE_BUFFER_LIMIT;
  const current = m.buf[itemId] || 0;
  if (current < limit) {
    m.buf[itemId] = current + 1;
    return true;
  }
  return false;
}

/**
 * 单步模拟电力演算、手动土炉冶炼、电动生产加工、双通道交叉带/高速传送带物流与原料进口定量/无限投放
 */
export function stepSimulation(
  state: GameState,
  dtMs: number,
  nowMs: number = Date.now(),
): GameNotification[] {
  const notifications: GameNotification[] = [];

  // 0. 推进全局电力系统（含火力发电机耗煤与蓄电池自动充放电）
  const power = stepPower(state, dtMs);
  const speedMult = getProcessingSpeedMult(state);
  const isFull = isWarehouseFull(state);
  const masters = collectMasters(state.grid);

  // 1. 更新成品出口红灯状态 & 手动土炉冶炼（0kW，不受欠电影响，受精益管理加速）
  for (const m of masters) {
    if (m.type === "output") {
      m.blocked = isFull;
    } else if (m.type === "manual_furnace" && m.furnace && m.furnace.status === "smelting") {
      m.furnace.timer += dtMs * speedMult;
      if (m.furnace.timer >= MANUAL_FURNACE_CONFIG.durationMs) {
        m.furnace.timer = MANUAL_FURNACE_CONFIG.durationMs;
        m.furnace.status = "done";
        if (!m.furnace.notifiedDone) {
          m.furnace.notifiedDone = true;
          notifications.push({
            message: `🔥 手动土炉 (${m.mx}, ${m.my}) 冶炼完成！点击土炉取出 1 铁锭`,
            level: "amber",
          });
        }
      }
    }
  }

  // 2. 电动生产建筑加工与输出（按 实际供电 / 总需求 比例缩放，并叠加精益管理全厂加工速度加成）
  for (const m of masters) {
    if (getRecipesForBuilding(m.type).length === 0) continue;

    const ports = getPorts(m.type, m.dir, m.mx, m.my);
    const out = ports.outputs[0];
    const powerKw = BUILDINGS[m.type].powerKw;
    const effectiveDtMs = (powerKw > 0 ? dtMs * power.efficiency : dtMs) * speedMult;

    if (!m.outputItem) {
      const recipe = findReadyRecipe(m.type, m.buf);
      if (recipe) {
        if (effectiveDtMs > 0) {
          m.timer += effectiveDtMs;
          if (m.timer >= recipe.durationMs) {
            for (const [inputId, required] of Object.entries(recipe.inputs) as [ItemId, number][]) {
              m.buf[inputId] = (m.buf[inputId] ?? 0) - required;
            }
            m.outputItem = recipe.output;
            m.timer = 0;
          }
        }
      } else {
        m.timer = 0;
      }
    }

    if (m.outputItem && out && tryPushTo(state, out.tx, out.ty, m.outputItem, nowMs, out.dir)) {
      m.outputItem = null;
    }
  }

  // 3. 传送带、高速传送带、十字交叉带与分流器推进（0kW，不受欠电影响；同帧刚入格的物品不二次推进）
  const arrivedBelts = new Set<object>();
  const pushFromBelt = (tx: number, ty: number, itemId: ItemId, pushDir: Direction): boolean => {
    const target = getMasterAt(state.grid, tx, ty);
    if (!tryPushTo(state, tx, ty, itemId, nowMs, pushDir)) return false;
    if (target) {
      if (target.type === "cross_conveyor" && target.cross) {
        const lane =
          pushDir === 1 || pushDir === 3 ? target.cross.horizontal : target.cross.vertical;
        arrivedBelts.add(lane);
      } else if (
        target.type === "conveyor" ||
        target.type === "fast_conveyor" ||
        target.type === "splitter"
      ) {
        arrivedBelts.add(target);
      }
    }
    return true;
  };

  for (const m of masters) {
    const beltMs = BUILDINGS[m.type].beltMs ?? BASE_BELT_MS;
    if ((m.type === "conveyor" || m.type === "fast_conveyor") && m.item && !arrivedBelts.has(m)) {
      m.timer += dtMs;
      if (m.timer >= beltMs) {
        const d = DIRS[m.dir];
        if (pushFromBelt(m.mx + d.dx, m.my + d.dy, m.item, m.dir)) {
          m.item = null;
          m.timer = 0;
        } else {
          m.timer = beltMs; // 堵车停在末端
        }
      }
    } else if (m.type === "cross_conveyor" && m.cross) {
      // 水平与垂直双通道完全独立推进，互不阻塞、不串道
      const lanes = [m.cross.horizontal, m.cross.vertical];
      for (const lane of lanes) {
        if (lane.item && lane.dir !== null && !arrivedBelts.has(lane)) {
          lane.timer += dtMs;
          if (lane.timer >= beltMs) {
            const d = DIRS[lane.dir];
            if (pushFromBelt(m.mx + d.dx, m.my + d.dy, lane.item, lane.dir)) {
              lane.item = null;
              lane.dir = null;
              lane.timer = 0;
            } else {
              lane.timer = beltMs;
            }
          }
        }
      }
    } else if (m.type === "splitter" && m.item && !arrivedBelts.has(m)) {
      m.timer += dtMs;
      if (m.timer >= beltMs) {
        let pushed = false;
        for (let k = 0; k < SPLITTER_DIR_OFFSETS.length; k += 1) {
          const offset = SPLITTER_DIR_OFFSETS[(m.splitIdx + k) % SPLITTER_DIR_OFFSETS.length];
          const dirIdx = ((m.dir + offset) % 4) as Direction;
          const d = DIRS[dirIdx];
          if (pushFromBelt(m.mx + d.dx, m.my + d.dy, m.item, dirIdx)) {
            m.item = null;
            m.timer = 0;
            m.splitIdx = (m.splitIdx + k + 1) % SPLITTER_DIR_OFFSETS.length;
            pushed = true;
            break;
          }
        }
        if (!pushed) {
          m.timer = beltMs;
        }
      }
    }
  }

  // 4. 原料进口：支持无限投放与定量投放，均从全局仓库扣除库存
  const spawnIntervalMs = BUILDINGS.raw_input.spawnIntervalMs ?? 2400;
  for (const m of masters) {
    if (m.type !== "raw_input") continue;
    const bound = m.boundItem;
    if (!bound) {
      m.shortage = true;
      m.timer = 0;
      continue;
    }

    if (m.feedMode === "limited" && (m.feedRemaining ?? 0) <= 0) {
      m.shortage = false;
      m.timer = 0;
      continue;
    }

    const stock = state.warehouse[bound] || 0;
    if (stock <= 0) {
      m.shortage = true;
      m.timer = 0;
      continue;
    }

    m.shortage = false;
    m.timer += dtMs;
    if (m.timer >= spawnIntervalMs) {
      const d = DIRS[m.dir];
      if (tryPushTo(state, m.mx + d.dx, m.my + d.dy, bound, nowMs, m.dir)) {
        state.warehouse[bound] = Math.max(0, (state.warehouse[bound] || 0) - 1);
        if (m.feedMode === "limited") {
          m.feedRemaining = Math.max(0, (m.feedRemaining ?? 1) - 1);
        }
        m.timer = 0;
        if (m.feedMode === "limited" && (m.feedRemaining ?? 0) <= 0) {
          m.shortage = false;
        } else if ((state.warehouse[bound] || 0) <= 0) {
          m.shortage = true;
        }
      } else {
        m.timer = spawnIntervalMs; // 下游堵塞时不扣除仓库库存与定量配额
      }
    }
  }

  return notifications;
}

/**
 * 月末结算：推进日期、重置商会月度闲聊次数、结算矿场免费送矿与大宗订单月结
 */
export function onMonthEnd(state: GameState): GameNotification[] {
  const notifications: GameNotification[] = [];

  state.month += 1;
  if (state.month > 12) {
    state.month = 1;
    state.year += 1;
  }

  // 跨月刷新商会日常闲聊次数
  state.npc.chattedThisMonth = false;

  // 地产矿场月度免费送矿
  for (const plot of PLOTS) {
    if (!state.plots[plot.id]) continue;
    const space = getWarehouseCap(state) - getWarehouseUsed(state);
    const add = Math.min(space, plot.qty);
    if (add > 0) {
      state.warehouse[plot.item] += add;
      if (add < plot.qty) {
        notifications.push({
          message: `⛰️ 【${plot.name}】送矿被截断：仅入库 ${add}/${plot.qty}（仓库已满）`,
          level: "amber",
        });
      } else {
        notifications.push({
          message: `⛰️ 【${plot.name}】本月免费送达 ${add} ${ITEMS[plot.item].name}`,
          level: "teal",
        });
      }
    } else {
      notifications.push({
        message: `🚨 【${plot.name}】本月免费矿石因仓库已满无法入库！`,
        level: "rose",
      });
    }
  }

  // 大宗订单月结
  for (const contract of CONTRACTS) {
    const st = state.contracts[contract.id];
    if (!st || !st.active) continue;

    if ((state.warehouse[contract.item] || 0) >= contract.qty) {
      state.warehouse[contract.item] -= contract.qty;
      state.gold += contract.pay;
      st.done += 1;
      notifications.push({
        message: `📜 订单【${contract.name}】月结成功 +${contract.pay}G`,
        level: "teal",
      });
      if (st.done >= contract.months) {
        state.gold += contract.bonus;
        st.active = false;
        st.done = 0;
        notifications.push({
          message: `🎉 订单【${contract.name}】全部履约！获完工奖 +${contract.bonus}G`,
          level: "amber",
        });
      }
    } else {
      notifications.push({
        message: `⚠️ 订单【${contract.name}】库存不足，本月未能结算`,
        level: "rose",
      });
    }
  }

  return notifications;
}

/**
 * 推进一次后台主循环 Tick：更新电力、生产模拟、科技研发倒计时、统一月份计时与产能滑窗
 */
export function advanceGameTick(
  state: GameState,
  tickMs: number,
  speedMult: SpeedMultiplier,
  nowMs: number = Date.now(),
): GameNotification[] {
  const dtMs = tickMs * speedMult;
  const notifications: GameNotification[] = stepSimulation(state, dtMs, nowMs);
  notifications.push(...stepResearch(state, dtMs));

  state.monthProg += (tickMs / 1000) * speedMult;
  if (state.monthProg >= SECONDS_PER_MONTH) {
    state.monthProg -= SECONDS_PER_MONTH;
    notifications.push(...onMonthEnd(state));
  }

  while (state.prodTimes.length > 0 && nowMs - state.prodTimes[0] > PRODUCTION_WINDOW_MS) {
    state.prodTimes.shift();
  }

  return notifications;
}

/**
 * 获取最近一分钟总产出速率（件/分）
 */
export function getProductionRatePerMin(state: GameState): number {
  return state.prodTimes.length;
}

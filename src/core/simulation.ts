import { BUILDINGS } from "../data/buildings";
import {
  DIRS,
  MACHINE_BUFFER_LIMIT,
  MONTH_SEC,
  PRODUCTION_WINDOW_MS,
  SPLITTER_DIR_OFFSETS,
} from "../data/config";
import { ITEMS, type ItemId } from "../data/items";
import { CONTRACTS, PLOTS } from "../data/market";
import { findReadyRecipe, getRecipesForBuilding, isAcceptedMachineInput } from "../data/recipes";
import { collectMasters, getMasterAt, getPorts } from "./grid";
import type { GameNotification, GameState, SpeedMultiplier } from "./types";
import { getBeltMs, getWarehouseCap, getWarehouseUsed, isWarehouseFull } from "./warehouse";

/**
 * 尝试向目标格推送一件物品（支持传送带/分流器、成品出口爆仓校验、多格机器端口匹配）
 */
export function tryPushTo(
  state: GameState,
  tx: number,
  ty: number,
  itemId: ItemId,
  nowMs: number = Date.now(),
): boolean {
  const m = getMasterAt(state.grid, tx, ty);
  if (!m) return false;

  if (m.type === "conveyor" || m.type === "splitter") {
    if (m.item === null) {
      m.item = itemId;
      m.timer = 0;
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
 * 单步模拟网格生产、物流推进与入口产矿（纯数据计算）
 */
export function stepSimulation(state: GameState, dtMs: number, nowMs: number = Date.now()): void {
  const beltMs = getBeltMs(state);
  const isFull = isWarehouseFull(state);
  const masters = collectMasters(state.grid);

  // 1. 更新成品出口红灯状态
  for (const m of masters) {
    if (m.type === "output") {
      m.blocked = isFull;
    }
  }

  // 2. 生产建筑加工与输出
  for (const m of masters) {
    if (getRecipesForBuilding(m.type).length === 0) continue;

    const ports = getPorts(m.type, m.dir, m.mx, m.my);
    const out = ports.outputs[0];

    if (!m.outputItem) {
      const recipe = findReadyRecipe(m.type, m.buf);
      if (recipe) {
        m.timer += dtMs;
        if (m.timer >= recipe.durationMs) {
          for (const [inputId, required] of Object.entries(recipe.inputs) as [ItemId, number][]) {
            m.buf[inputId] = (m.buf[inputId] ?? 0) - required;
          }
          m.outputItem = recipe.output;
          m.timer = 0;
        }
      } else {
        m.timer = 0;
      }
    }

    if (m.outputItem && out && tryPushTo(state, out.tx, out.ty, m.outputItem, nowMs)) {
      m.outputItem = null;
    }
  }

  // 3. 传送带与分流器推进
  for (const m of masters) {
    if (m.type === "conveyor" && m.item) {
      m.timer += dtMs;
      if (m.timer >= beltMs) {
        const d = DIRS[m.dir];
        if (tryPushTo(state, m.mx + d.dx, m.my + d.dy, m.item, nowMs)) {
          m.item = null;
          m.timer = 0;
        } else {
          m.timer = beltMs; // 堵车停在末端
        }
      }
    } else if (m.type === "splitter" && m.item) {
      m.timer += dtMs;
      if (m.timer >= beltMs) {
        let pushed = false;
        for (let k = 0; k < SPLITTER_DIR_OFFSETS.length; k += 1) {
          const offset = SPLITTER_DIR_OFFSETS[(m.splitIdx + k) % SPLITTER_DIR_OFFSETS.length];
          const dirIdx = (m.dir + offset) % 4;
          const d = DIRS[dirIdx];
          if (tryPushTo(state, m.mx + d.dx, m.my + d.dy, m.item, nowMs)) {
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

  // 4. 矿石入口定时产出
  for (const m of masters) {
    const def = BUILDINGS[m.type];
    if (!def.spawnItem || !def.spawnIntervalMs) continue;

    m.timer += dtMs;
    if (m.timer >= def.spawnIntervalMs) {
      const d = DIRS[m.dir];
      if (tryPushTo(state, m.mx + d.dx, m.my + d.dy, def.spawnItem, nowMs)) {
        m.timer = 0;
      } else {
        m.timer = def.spawnIntervalMs;
      }
    }
  }
}

/**
 * 月末结算：推进日期、结算矿场免费送矿与大宗订单月结
 */
export function onMonthEnd(state: GameState): GameNotification[] {
  const notifications: GameNotification[] = [];

  state.month += 1;
  if (state.month > 12) {
    state.month = 1;
    state.year += 1;
  }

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
 * 推进一次后台主循环 Tick：更新生产模拟、月度计时与一分钟产能滑窗
 */
export function advanceGameTick(
  state: GameState,
  tickMs: number,
  speedMult: SpeedMultiplier,
  nowMs: number = Date.now(),
): GameNotification[] {
  const dtMs = tickMs * speedMult;
  stepSimulation(state, dtMs, nowMs);

  state.monthProg += (tickMs / 1000) * speedMult;
  const notifications: GameNotification[] = [];
  if (state.monthProg >= MONTH_SEC) {
    state.monthProg -= MONTH_SEC;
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

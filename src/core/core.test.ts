import { describe, expect, it } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import {
  BASE_BELT_MS,
  BASE_WAREHOUSE_CAP,
  FAST_BELT_MS,
  INITIAL_GOLD,
  MONTH_SEC,
} from "../data/config";
import {
  canPlace,
  clearAllBuildings,
  getFootprint,
  getMasterAt,
  getPorts,
  placeBuilding,
  placeBuildingRaw,
  removeBuildingAt,
} from "./grid";
import { advanceGameTick, onMonthEnd, stepSimulation } from "./simulation";
import { createInitialState, createStarterGameState } from "./state";
import {
  buyPlot,
  buyTech,
  getBeltMs,
  getItemPrice,
  getNpcLevelInfo,
  getWarehouseCap,
  getWarehouseCount,
  getWarehouseUsed,
  npcChatAction,
  npcGiftAction,
  sellAllItems,
  sellItem,
  toggleContract,
} from "./warehouse";

describe("pixel-factory core pure logic", () => {
  it("computes multi-tile building footprints and rotating port coordinates", () => {
    expect(getFootprint("electric_smelter", 1)).toEqual({ w: 2, h: 1 });
    expect(getFootprint("electric_smelter", 2)).toEqual({ w: 1, h: 2 });
    expect(getFootprint("electric_smelter", 3)).toEqual({ w: 2, h: 1 });
    expect(getFootprint("electric_smelter", 0)).toEqual({ w: 1, h: 2 });
    expect(getFootprint("precision_workshop", 0)).toEqual({ w: 2, h: 2 });
    expect(getFootprint("precision_workshop", 1)).toEqual({ w: 2, h: 2 });

    const smelterRight = getPorts("electric_smelter", 1, 3, 4);
    expect(smelterRight.inputs).toEqual([{ x: 3, y: 4, side: 3 }]);
    expect(smelterRight.outputs).toEqual([{ x: 4, y: 4, dir: 1, tx: 5, ty: 4 }]);

    const workshopDown = getPorts("precision_workshop", 2, 6, 2);
    expect(workshopDown.inputs).toEqual([
      { x: 6, y: 2, side: 0 },
      { x: 7, y: 2, side: 0 },
    ]);
    expect(workshopDown.outputs).toEqual([{ x: 7, y: 3, dir: 2, tx: 7, ty: 4 }]);
  });

  it("places master/slave cells, rejects overlaps, and refunds 100% when demolishing from any slave cell", () => {
    const state = createInitialState();

    const first = placeBuilding(state, "electric_smelter", 3, 4, 1);
    expect(first).toEqual({ placed: true });
    expect(state.gold).toBe(INITIAL_GOLD - 60);

    // 主格与从格均可回溯主格，且阻止重叠建造
    expect(getMasterAt(state.grid, 3, 4)?.type).toBe("electric_smelter");
    expect(getMasterAt(state.grid, 4, 4)?.mx).toBe(3);
    expect(canPlace(state.grid, "conveyor", 4, 4, 1)).toBe(false);
    expect(placeBuilding(state, "conveyor", 4, 4, 1)).toEqual({
      placed: false,
      reason: "occupied_or_out_of_bounds",
    });

    // 从格拆除应回收整座 2×1 建筑并全额返还造价
    expect(removeBuildingAt(state, 4, 4)).toBe(true);
    expect(state.gold).toBe(INITIAL_GOLD);
    expect(getMasterAt(state.grid, 3, 4)).toBeNull();
    expect(getMasterAt(state.grid, 4, 4)).toBeNull();
  });

  it("runs starter production line in pure data without DOM or Canvas", () => {
    const state = createStarterGameState();
    let nowMs = 1_000_000;

    // 推进 20 秒（200 个 100ms tick）
    for (let i = 0; i < 200; i += 1) {
      nowMs += 100;
      advanceGameTick(state, 100, 1, nowMs);
    }

    expect(state.warehouse.iron_ingot).toBeGreaterThanOrEqual(3);
    expect(state.prodTimes.length).toBe(state.warehouse.iron_ingot);
    expect(state.monthProg).toBeCloseTo(20, 5);
  });

  it("supports precision workshop dual inputs and splitter round-robin routing", () => {
    const state = createInitialState();

    // 分流器 3 向轮流输出测试：朝右(dir=1)，输出顺序 前(1)->左/上(0)->右/下(2)
    placeBuildingRaw(state.grid, "splitter", 2, 2, 1);
    placeBuildingRaw(state.grid, "conveyor", 3, 2, 1); // 前
    placeBuildingRaw(state.grid, "conveyor", 2, 1, 0); // 左(相对方向0)
    placeBuildingRaw(state.grid, "conveyor", 2, 3, 2); // 右(相对方向2)

    const splitter = getMasterAt(state.grid, 2, 2)!;
    splitter.item = "gear";
    stepSimulation(state, BASE_BELT_MS, 1000);
    expect(getMasterAt(state.grid, 3, 2)?.item).toBe("gear");

    splitter.item = "gear";
    stepSimulation(state, BASE_BELT_MS, 2000);
    expect(getMasterAt(state.grid, 2, 1)?.item).toBe("gear");

    splitter.item = "gear";
    stepSimulation(state, BASE_BELT_MS, 3000);
    expect(getMasterAt(state.grid, 2, 3)?.item).toBe("gear");

    // 2×2 精密工坊双口进料 -> 精密机械入库
    clearAllBuildings(state);
    placeBuildingRaw(state.grid, "conveyor", 4, 4, 1);
    placeBuildingRaw(state.grid, "conveyor", 4, 5, 1);
    placeBuildingRaw(state.grid, "precision_workshop", 5, 4, 1);
    placeBuildingRaw(state.grid, "output", 7, 4, 1);

    getMasterAt(state.grid, 4, 4)!.item = "gear";
    getMasterAt(state.grid, 4, 5)!.item = "copper_wire";

    stepSimulation(state, BASE_BELT_MS, 4000); // 推入双料槽
    stepSimulation(state, 4800, 9000); // 加工完成并立即输出

    expect(state.warehouse.precision_mech).toBe(1);
    expect(state.stats.builtMech).toBe(true);
  });

  it("blocks output at warehouse cap without destroying belt items and resumes after selling", () => {
    const state = createStarterGameState();
    expect(getWarehouseCap(state)).toBe(BASE_WAREHOUSE_CAP);

    // 建造中转仓库 +50，再拆除同步 -50
    placeBuilding(state, "warehouse", 0, 0, 1);
    expect(getWarehouseCount(state)).toBe(1);
    expect(getWarehouseCap(state)).toBe(80);
    expect(state.stats.builtWh).toBe(true);

    removeBuildingAt(state, 1, 0);
    expect(getWarehouseCap(state)).toBe(30);

    // 人工塞满仓库
    state.warehouse.iron_ingot = 30;
    const beltBeforeOutput = getMasterAt(state.grid, 5, 4)!;
    beltBeforeOutput.item = "iron_ingot";

    stepSimulation(state, BASE_BELT_MS, 5000);
    const output = getMasterAt(state.grid, 6, 4)!;
    expect(output.blocked).toBe(true);
    expect(beltBeforeOutput.item).toBe("iron_ingot"); // 货物保留不销毁
    expect(getWarehouseUsed(state)).toBe(30);

    // 卖掉一部分释放空间后恢复入库
    sellItem(state, "iron_ingot", 5);
    expect(state.stats.soldIngot).toBe(true);
    stepSimulation(state, 100, 5100);
    expect(output.blocked).toBe(false);
    expect(beltBeforeOutput.item).toBeNull();
    expect(state.warehouse.iron_ingot).toBe(26);
  });

  it("handles month-end plot truncation, contracts, techs, market, and NPC actions", () => {
    const state = createInitialState();
    state.gold = 2000;

    expect(buyTech(state, "fast_belt")?.level).toBe("teal");
    expect(getBeltMs(state)).toBe(FAST_BELT_MS);

    expect(buyTech(state, "price_up")?.level).toBe("teal");
    expect(getItemPrice(state, "iron_ingot")).toBe(10); // 8 * 1.2 = 9.6 -> 10

    expect(buyTech(state, "base_cap")?.level).toBe("teal");
    expect(getWarehouseCap(state)).toBe(60);

    expect(buyPlot(state, "iron_mine")?.level).toBe("amber");
    toggleContract(state, "c_iron", true);

    // 预填部分库存以触发截断通知与订单结算（总计 49 + 6 = 55，剩余空间 5 < 矿场 12）
    state.warehouse.iron_ore = 49;
    state.warehouse.iron_ingot = 6; // 当月够交付，但先送矿再扣订单
    state.month = 12;
    state.monthProg = MONTH_SEC - 0.1;

    const notes = advanceGameTick(state, 100, 1, 10000);
    expect(state.year).toBe(2);
    expect(state.month).toBe(1);
    expect(state.warehouse.iron_ore).toBe(54); // 49 + 5(截断) = 54
    expect(state.warehouse.iron_ingot).toBe(0);
    expect(notes.some((n) => n.message.includes("送矿被截断"))).toBe(true);
    expect(notes.some((n) => n.message.includes("月结成功"))).toBe(true);

    // 继续履约2个月完成订单并拿奖金
    state.warehouse.iron_ingot = 12;
    onMonthEnd(state);
    const finalNotes = onMonthEnd(state);
    expect(state.contracts.c_iron?.active).toBe(false);
    expect(finalNotes.some((n) => n.message.includes("全部履约"))).toBe(true);

    // 一键清仓与 NPC 互动
    state.warehouse.gear = 2;
    const goldBeforeSell = state.gold;
    const { earn } = sellAllItems(state);
    expect(earn).toBeGreaterThan(0);
    expect(state.gold).toBe(goldBeforeSell + earn);

    state.warehouse.gear = 2;
    expect(npcChatAction(state).expr).toBe("smile");
    expect(state.npc.affection).toBe(8);
    expect(npcGiftAction(state, "gear").gifted).toBe(true);
    expect(state.npc.affection).toBe(23);
    expect(getNpcLevelInfo(state.npc.affection)).toEqual({
      lv: 1,
      goal: 30,
      pct: (23 / 30) * 100,
    });
  });

  it("enforces architectural boundary: src/core contains zero DOM/Canvas or render/ui imports", () => {
    const coreDir = import.meta.dir;
    const files = readdirSync(coreDir).filter((f) => f.endsWith(".ts") && !f.endsWith(".test.ts"));
    const forbiddenPatterns = [
      /\bdocument\b/,
      /\bwindow\b/,
      /\bCanvasRenderingContext2D\b/,
      /\bHTMLCanvasElement\b/,
      /from\s+["']\.\.\/(render|ui)/,
    ];

    for (const file of files) {
      const content = readFileSync(join(coreDir, file), "utf8");
      for (const pattern of forbiddenPatterns) {
        expect(pattern.test(content)).toBe(false);
      }
    }
  });
});

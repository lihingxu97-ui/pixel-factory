import { describe, expect, it } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import {
  BASE_BELT_MS,
  BASE_WAREHOUSE_CAP,
  FAST_BELT_MS,
  INITIAL_GOLD,
  MANUAL_FURNACE_CONFIG,
  MONTH_SEC,
} from "../data/config";
import { buildFacility, getFacilitySlotLimit, removeFacility } from "./facilities";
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
import { stepPower } from "./power";
import {
  advanceGameTick,
  bindRawInputItem,
  collectManualFurnace,
  loadManualFurnace,
  onMonthEnd,
  stepSimulation,
} from "./simulation";
import { createInitialState, createStarterGameState } from "./state";
import {
  buyPlot,
  buySimpleMarketItem,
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
  sellSimpleMarketItem,
  toggleContract,
} from "./warehouse";

describe("pixel-factory v0.4 core pure logic", () => {
  it("initializes v0.4 starter state with 500G, 15 iron_ore, 10 coal, mainBuildingLevel, and 4+4 facility slots", () => {
    const state = createStarterGameState();
    expect(state.gold).toBe(500);
    expect(state.warehouse.iron_ore).toBe(15);
    expect(state.warehouse.coal).toBe(10);
    expect(state.mainBuildingLevel).toBe(1);
    expect(getFacilitySlotLimit(state, "storage")).toBe(4);
    expect(getFacilitySlotLimit(state, "energy")).toBe(4);
    expect(state.facilities.storage.length).toBe(4);
    expect(state.facilities.energy.length).toBe(4);
    expect(getMasterAt(state.grid, 3, 4)?.type).toBe("manual_furnace");
  });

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
    expect(first.placed).toBe(true);
    expect(state.gold).toBe(INITIAL_GOLD - 60);

    expect(getMasterAt(state.grid, 3, 4)?.type).toBe("electric_smelter");
    expect(getMasterAt(state.grid, 4, 4)?.mx).toBe(3);
    expect(canPlace(state.grid, "conveyor", 4, 4, 1)).toBe(false);
    expect(placeBuilding(state, "conveyor", 4, 4, 1)).toEqual({
      placed: false,
      reason: "occupied_or_out_of_bounds",
    });

    expect(removeBuildingAt(state, 4, 4)).toBe(true);
    expect(state.gold).toBe(INITIAL_GOLD);
    expect(getMasterAt(state.grid, 3, 4)).toBeNull();
    expect(getMasterAt(state.grid, 4, 4)).toBeNull();
  });

  it("deducts global warehouse stock on raw_input output and marks shortage at 0 stock", () => {
    const state = createInitialState();
    state.warehouse.iron_ore = 2;
    state.warehouse.coal = 0;

    placeBuildingRaw(state.grid, "raw_input", 1, 4, 1);
    placeBuildingRaw(state.grid, "conveyor", 2, 4, 1);
    const input = getMasterAt(state.grid, 1, 4)!;
    const belt = getMasterAt(state.grid, 2, 4)!;

    // 未绑定时不输出且标记缺料
    stepSimulation(state, 2400, 1000);
    expect(belt.item).toBeNull();
    expect(input.shortage).toBe(true);
    expect(state.warehouse.iron_ore).toBe(2);

    // 绑定铁矿后扣除库存输出 1 件
    expect(bindRawInputItem(state, 1, 4, "iron_ore")).toBe(true);
    stepSimulation(state, 2400, 3400);
    expect(belt.item).toBe("iron_ore");
    expect(state.warehouse.iron_ore).toBe(1);
    expect(input.shortage).toBe(false);

    // 下游堵塞时不扣除库存
    stepSimulation(state, 2400, 5800);
    expect(state.warehouse.iron_ore).toBe(1);

    // 清空下游后消耗最后 1 个铁矿，库存归零并亮缺料标识
    belt.item = null;
    stepSimulation(state, 100, 5900);
    expect(belt.item).toBe("iron_ore");
    expect(state.warehouse.iron_ore).toBe(0);
    expect(input.shortage).toBe(true);

    // 库存为 0 时不再无限生成
    belt.item = null;
    stepSimulation(state, 5000, 10900);
    expect(belt.item).toBeNull();
    expect(state.warehouse.iron_ore).toBe(0);
    expect(input.shortage).toBe(true);
  });

  it("supports Simple Market buying (capped by warehouse) and selling at v0.4 prices", () => {
    const state = createInitialState();
    // 初始 500G，15 铁矿 + 10 煤炭 = 25/30，剩余 5 格空间
    expect(getWarehouseUsed(state)).toBe(25);
    expect(getWarehouseCap(state)).toBe(30);

    // 买 10 个铁矿但受仓库剩余 5 格上限截断
    const buyIron = buySimpleMarketItem(state, "iron_ore", 10);
    expect(buyIron).toEqual({ ok: true, qty: 5, cost: 50 });
    expect(state.warehouse.iron_ore).toBe(20);
    expect(state.gold).toBe(450);

    // 爆仓后拒绝继续买入煤炭
    expect(buySimpleMarketItem(state, "coal", 1)).toEqual({
      ok: false,
      reason: "warehouse_full",
    });

    // 卖出成品：铁锭 40G、铁齿轮 90G
    state.warehouse.iron_ore = 0;
    state.warehouse.coal = 0;
    state.warehouse.iron_ingot = 2;
    state.warehouse.gear = 1;

    expect(sellSimpleMarketItem(state, "iron_ingot", 2)).toEqual({ qty: 2, earn: 80 });
    expect(sellSimpleMarketItem(state, "gear", 1)).toEqual({ qty: 1, earn: 90 });
    expect(state.stats.soldIngot).toBe(true);
    expect(state.gold).toBe(450 + 80 + 90);

    // 买入煤炭 15G/个
    expect(buySimpleMarketItem(state, "coal", 2)).toEqual({ ok: true, qty: 2, cost: 30 });
    expect(state.warehouse.coal).toBe(2);
  });

  it("routes cross_conveyor horizontal and vertical lanes independently without collisions", () => {
    const state = createInitialState();
    // 水平：(1,3)->(2,3 十字)->(3,3) ；垂直：(2,2)->(2,3 十字)->(2,4)
    placeBuildingRaw(state.grid, "conveyor", 1, 3, 1);
    placeBuildingRaw(state.grid, "conveyor", 2, 2, 2);
    placeBuildingRaw(state.grid, "cross_conveyor", 2, 3, 1);
    placeBuildingRaw(state.grid, "conveyor", 3, 3, 1);
    placeBuildingRaw(state.grid, "conveyor", 2, 4, 2);

    getMasterAt(state.grid, 1, 3)!.item = "iron_ore";
    getMasterAt(state.grid, 2, 2)!.item = "coal";

    // 第一步：双方向物品同时进入同一格十字交叉带，分别占据水平/垂直通道
    stepSimulation(state, BASE_BELT_MS, 1000);
    const cross = getMasterAt(state.grid, 2, 3)!;
    expect(cross.cross?.horizontal.item).toBe("iron_ore");
    expect(cross.cross?.horizontal.dir).toBe(1);
    expect(cross.cross?.vertical.item).toBe("coal");
    expect(cross.cross?.vertical.dir).toBe(2);

    // 阻塞水平出口 (3,3)，验证垂直通道仍可畅通穿出至 (2,4)
    getMasterAt(state.grid, 3, 3)!.item = "gear";
    stepSimulation(state, BASE_BELT_MS, 2600);
    expect(cross.cross?.horizontal.item).toBe("iron_ore"); // 水平通道受阻保持在原位
    expect(cross.cross?.vertical.item).toBeNull(); // 垂直通道已顺利直穿
    expect(getMasterAt(state.grid, 2, 4)?.item).toBe("coal");

    // 释放水平出口后，水平通道物品直穿至 (3,3)
    getMasterAt(state.grid, 3, 3)!.item = null;
    stepSimulation(state, 100, 2700);
    expect(cross.cross?.horizontal.item).toBeNull();
    expect(getMasterAt(state.grid, 3, 3)?.item).toBe("iron_ore");
  });

  it("operates 0kW manual_furnace independently of power, taking 3s and collecting iron_ingot", () => {
    const state = createStarterGameState();
    // 故意放置未供电的电动熔炼炉使全局电力欠电 (0/10kW)，验证手动土炉不受影响
    placeBuildingRaw(state.grid, "electric_smelter", 6, 4, 1);

    const loadRes = loadManualFurnace(state, 3, 4);
    expect(loadRes).toEqual({ ok: true });
    expect(state.warehouse.iron_ore).toBe(14);
    expect(state.warehouse.coal).toBe(9);

    // 推进 2.9s 仍在冶炼中
    stepSimulation(state, MANUAL_FURNACE_CONFIG.durationMs - 100, 1000);
    expect(state.power.isLowPower).toBe(true);
    expect(getMasterAt(state.grid, 3, 4)?.furnace?.status).toBe("smelting");

    // 补足最后 0.1s，完成冶炼并产生提示
    const notes = stepSimulation(state, 100, 1100);
    expect(getMasterAt(state.grid, 3, 4)?.furnace?.status).toBe("done");
    expect(notes.some((n) => n.message.includes("手动土炉"))).toBe(true);

    // 取出 1 铁锭至仓库
    const collectRes = collectManualFurnace(state, 3, 4, 1200);
    expect(collectRes).toEqual({ ok: true, itemId: "iron_ingot", qty: 1 });
    expect(state.warehouse.iron_ingot).toBe(1);
    expect(getMasterAt(state.grid, 3, 4)?.furnace?.status).toBe("idle");
  });

  it("manages storage/energy facility slots and global power (wind, coal fuel, battery, brownout scaling)", () => {
    const state = createInitialState();
    state.gold = 2000;

    // 1. 仓储区建造基础仓库 (+30库容) 与拆除返还
    expect(getWarehouseCap(state)).toBe(BASE_WAREHOUSE_CAP);
    expect(buildFacility(state, "storage", 0, "basic_warehouse")).toEqual({
      ok: true,
      facilityId: "basic_warehouse",
    });
    expect(getWarehouseCount(state)).toBe(1);
    expect(getWarehouseCap(state)).toBe(60);
    expect(state.stats.builtWh).toBe(true);

    expect(removeFacility(state, "storage", 0)).toEqual({ removed: true, refund: 100 });
    expect(getWarehouseCap(state)).toBe(30);

    // 2. 欠电比例降速测试：精密工坊耗电 30kW，1 座风力发电机 15kW -> 效率 50%
    buildFacility(state, "energy", 0, "wind_turbine");
    placeBuildingRaw(state.grid, "precision_workshop", 5, 4, 1);
    placeBuildingRaw(state.grid, "output", 7, 4, 1);
    const workshop = getMasterAt(state.grid, 5, 4)!;
    workshop.buf.gear = 1;
    workshop.buf.copper_wire = 1;

    // 正常耗时 4800ms，在 50% 供电下推进 4800ms 仅完成一半 (2400ms)
    stepSimulation(state, 4800, 1000);
    expect(state.power.genKw).toBe(15);
    expect(state.power.demandKw).toBe(30);
    expect(state.power.efficiency).toBeCloseTo(0.5, 5);
    expect(state.power.isLowPower).toBe(true);
    expect(state.warehouse.precision_mech).toBe(0);
    expect(workshop.timer).toBeCloseTo(2400, 5);

    // 再推进 4800ms 完成加工并产出精密机械
    stepSimulation(state, 4800, 5800);
    expect(state.warehouse.precision_mech).toBe(1);
    expect(state.stats.builtMech).toBe(true);

    // 3. 火力发电机 (50kW，每 5s 耗 1 煤，缺煤停机) + 电网蓄电池 (200kW·s 充放电)
    clearAllBuildings(state);
    removeFacility(state, "energy", 0);
    state.warehouse.coal = 1;

    buildFacility(state, "energy", 0, "coal_generator"); // +50kW
    buildFacility(state, "energy", 1, "grid_battery"); // 200kW·s
    placeBuildingRaw(state.grid, "electric_smelter", 2, 2, 1); // -10kW

    // 推进 2s：火电消耗 1 煤并持续发电 50kW，余电 40kW 给蓄电池充电 +80kW·s
    stepPower(state, 2000);
    expect(state.warehouse.coal).toBe(0);
    expect(state.power.genKw).toBe(50);
    expect(state.power.batteryStoredKws).toBeCloseTo(80, 5);
    expect(state.power.isLowPower).toBe(false);

    // 再推进 3s 达到 5s 耗煤节点：再推进 3s 充电 +120kW·s 满容 200kW·s，同时本轮煤燃尽且缺煤停机
    stepPower(state, 3000);
    expect(state.power.batteryStoredKws).toBeCloseTo(200, 5);
    expect(state.facilities.energy[0]?.outOfFuel).toBe(true);
    expect(state.facilities.energy[0]?.isFueled).toBe(false);

    // 停机后推进 5s：火电 0kW，由蓄电池放电 10kW * 5s = 50kW·s 维持 100% 满速供电
    stepPower(state, 5000);
    expect(state.power.genKw).toBe(0);
    expect(state.power.supplyKw).toBeCloseTo(10, 5);
    expect(state.power.efficiency).toBe(1);
    expect(state.power.isLowPower).toBe(false);
    expect(state.power.batteryStoredKws).toBeCloseTo(150, 5);

    // 放空蓄电池后再推进 1s 进入欠电停机
    stepPower(state, 15000);
    expect(state.power.batteryStoredKws).toBeCloseTo(0, 5);
    stepPower(state, 1000);
    expect(state.power.supplyKw).toBe(0);
    expect(state.power.efficiency).toBe(0);
    expect(state.power.isLowPower).toBe(true);
  });

  it("supports splitter round-robin routing and blocks output at warehouse cap without destroying items", () => {
    const state = createInitialState();
    state.warehouse.iron_ore = 0;
    state.warehouse.coal = 0;

    // 分流器 3 向轮流输出测试
    placeBuildingRaw(state.grid, "splitter", 2, 2, 1);
    placeBuildingRaw(state.grid, "conveyor", 3, 2, 1);
    placeBuildingRaw(state.grid, "conveyor", 2, 1, 0);
    placeBuildingRaw(state.grid, "conveyor", 2, 3, 2);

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

    // 爆仓拒收但不销毁物品，卖货后恢复入库
    clearAllBuildings(state);
    placeBuildingRaw(state.grid, "conveyor", 5, 4, 1);
    placeBuildingRaw(state.grid, "output", 6, 4, 1);
    state.warehouse.iron_ingot = 30;
    const beltBeforeOutput = getMasterAt(state.grid, 5, 4)!;
    beltBeforeOutput.item = "iron_ingot";

    stepSimulation(state, BASE_BELT_MS, 5000);
    const output = getMasterAt(state.grid, 6, 4)!;
    expect(output.blocked).toBe(true);
    expect(beltBeforeOutput.item).toBe("iron_ingot");
    expect(getWarehouseUsed(state)).toBe(30);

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
    state.warehouse.iron_ore = 0;
    state.warehouse.coal = 0;

    expect(buyTech(state, "fast_belt")?.level).toBe("teal");
    expect(getBeltMs(state)).toBe(FAST_BELT_MS);

    expect(buyTech(state, "price_up")?.level).toBe("teal");
    expect(getItemPrice(state, "iron_ingot")).toBe(48); // 40 * 1.2 = 48

    expect(buyTech(state, "base_cap")?.level).toBe("teal");
    expect(getWarehouseCap(state)).toBe(60);

    expect(buyPlot(state, "iron_mine")?.level).toBe("amber");
    toggleContract(state, "c_iron", true);

    state.warehouse.iron_ore = 49;
    state.warehouse.iron_ingot = 6;
    state.month = 12;
    state.monthProg = MONTH_SEC - 0.1;

    const notes = advanceGameTick(state, 100, 1, 10000);
    expect(state.year).toBe(2);
    expect(state.month).toBe(1);
    expect(state.warehouse.iron_ore).toBe(54);
    expect(state.warehouse.iron_ingot).toBe(0);
    expect(notes.some((n) => n.message.includes("送矿被截断"))).toBe(true);
    expect(notes.some((n) => n.message.includes("月结成功"))).toBe(true);

    state.warehouse.iron_ingot = 12;
    onMonthEnd(state);
    const finalNotes = onMonthEnd(state);
    expect(state.contracts.c_iron?.active).toBe(false);
    expect(finalNotes.some((n) => n.message.includes("全部履约"))).toBe(true);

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

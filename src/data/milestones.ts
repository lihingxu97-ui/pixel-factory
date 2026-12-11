/**
 * 引导阶段目标配置
 */
export interface MilestoneStage {
  readonly key: "soldIngot" | "builtWh" | "builtAsm" | "builtMech";
  readonly text: string;
  readonly stepLabel: string;
}

/**
 * v0.3 四阶段教学引导配置
 */
export const MILESTONE_STAGES: readonly MilestoneStage[] = [
  {
    key: "soldIngot",
    text: "1. 观察左侧 2×1 电动熔炼炉运转，前往【交易区】卖掉铁锭赚取资金！",
    stepLabel: "阶段 1/4",
  },
  {
    key: "builtWh",
    text: "2. 体验仓库扩容：在【功能建筑】中选择并建造 1 座 2×1 中转仓库 (+50库容)！",
    stepLabel: "阶段 2/4",
  },
  {
    key: "builtAsm",
    text: "3. 按 R 键旋转并搭建 2×1 零件组装机产线，生产齿轮与铜线！",
    stepLabel: "阶段 3/4",
  },
  {
    key: "builtMech",
    text: "4. 挑战 2×2 双口精密工坊：同时接入齿轮与铜线，产出高价值【精密机械】！",
    stepLabel: "阶段 4/4",
  },
];

/**
 * 全部引导完成后的提示文案
 */
export const MILESTONE_COMPLETE = {
  text: "🎉 恭喜完成 v0.3 全部引导！你可以继续扩建多格产线，或等待 v0.4 电力系统！",
  stepLabel: "已完成",
} as const;

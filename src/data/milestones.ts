/**
 * 引导阶段目标配置
 */
export interface MilestoneStage {
  readonly key: "soldIngot" | "builtWh" | "builtAsm" | "builtMech";
  readonly text: string;
  readonly stepLabel: string;
}

/**
 * v0.5 四阶段教学引导配置
 */
export const MILESTONE_STAGES: readonly MilestoneStage[] = [
  {
    key: "soldIngot",
    text: "1. 点击棋盘上的【手动土炉】冶炼铁锭，再前往【交易区】卖出铁锭赚取启动资金！",
    stepLabel: "阶段 1/4",
  },
  {
    key: "builtWh",
    text: "2. 前往【工坊设施】建造【基础仓库】(+30库容)，并在【研究所】研发【简易物流】与【风力发电】！",
    stepLabel: "阶段 2/4",
  },
  {
    key: "builtAsm",
    text: "3. 依次研发【电气熔炼】与【机械组装】，搭建带【原料进口】和【零件组装机】的自动产线！",
    stepLabel: "阶段 3/4",
  },
  {
    key: "builtMech",
    text: "4. 研发【精密制造】与【精益管理】，用 2×2【精密工坊】与【高速传送带】产出高价【精密机械】！",
    stepLabel: "阶段 4/4",
  },
];

/**
 * 全部引导完成后的提示文案
 */
export const MILESTONE_COMPLETE = {
  text: "🎉 恭喜完成 v0.5 全部引导！继续点亮 12 项科技树、优化电网与定量供应链吧！",
  stepLabel: "已完成",
} as const;

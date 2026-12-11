/**
 * 引导阶段目标配置
 */
export interface MilestoneStage {
  readonly key: "soldIngot" | "builtWh" | "builtAsm" | "builtMech";
  readonly text: string;
  readonly stepLabel: string;
}

/**
 * v0.4 四阶段教学引导配置
 */
export const MILESTONE_STAGES: readonly MilestoneStage[] = [
  {
    key: "soldIngot",
    text: "1. 点击棋盘上的【手动土炉】冶炼铁锭，再打开【简易集市】或【交易区】卖出铁锭！",
    stepLabel: "阶段 1/4",
  },
  {
    key: "builtWh",
    text: "2. 前往【工坊设施】面板，在仓储区建造【基础仓库】(+30库容) 并在能源区部署发电设施！",
    stepLabel: "阶段 2/4",
  },
  {
    key: "builtAsm",
    text: "3. 绑定【原料进口】并配合【十字交叉带】与【零件组装机】，建立全自动电气产线！",
    stepLabel: "阶段 3/4",
  },
  {
    key: "builtMech",
    text: "4. 保障全局电力充足，搭建 2×2 双口【精密工坊】产出高价值【精密机械】！",
    stepLabel: "阶段 4/4",
  },
];

/**
 * 全部引导完成后的提示文案
 */
export const MILESTONE_COMPLETE = {
  text: "🎉 恭喜完成 v0.4 全部引导！继续优化你的电力网络与多线交叉产线吧！",
  stepLabel: "已完成",
} as const;

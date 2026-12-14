/**
 * 按 ID 获取强类型 DOM 元素，缺失时立即抛出明确错误
 */
export function getEl<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) {
    throw new Error(`Missing required DOM element: #${id}`);
  }
  return el as T;
}

/**
 * 触发 NPC 立绘 0.2s 柔和淡入过渡动画（切换功能区或切换表情时调用）
 */
export function playPortraitFade(img: HTMLImageElement): void {
  img.classList.remove("npc-portrait-fade");
  void img.offsetWidth;
  img.classList.add("npc-portrait-fade");
}

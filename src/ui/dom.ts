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

import type { ToastLevel } from "../core/types";
import { TOAST_DURATION_MS } from "../data/config";
import { getEl } from "./dom";

/**
 * 弹出右下角非阻塞提示条
 */
export function showToast(msg: string, type: ToastLevel = "teal"): void {
  const wrap = getEl<HTMLDivElement>("toast-wrap");
  const el = document.createElement("div");
  el.className = `toast toast-${type}`;
  el.textContent = msg;
  wrap.appendChild(el);
  setTimeout(() => el.remove(), TOAST_DURATION_MS);
}

/**
 * 模态确认对话框控制器
 */
export interface ModalController {
  openModal(title: string, desc: string, onConfirm: () => void): void;
  closeModal(): void;
}

/**
 * 初始化全局确认弹窗控制器并绑定确认/取消按钮事件
 */
export function createModalController(): ModalController {
  const mask = getEl<HTMLDivElement>("modal-mask");
  const titleEl = getEl<HTMLHeadingElement>("modal-title");
  const descEl = getEl<HTMLParagraphElement>("modal-desc");
  const okBtn = getEl<HTMLButtonElement>("modal-ok");
  const cancelBtn = getEl<HTMLButtonElement>("modal-cancel");

  let modalCb: (() => void) | null = null;

  const closeModal = (): void => {
    mask.classList.add("hidden");
    modalCb = null;
  };

  okBtn.addEventListener("click", () => {
    const cb = modalCb;
    closeModal();
    if (cb) cb();
  });

  cancelBtn.addEventListener("click", closeModal);

  return {
    openModal(title: string, desc: string, onConfirm: () => void): void {
      titleEl.textContent = title;
      descEl.textContent = desc;
      modalCb = onConfirm;
      mask.classList.remove("hidden");
    },
    closeModal,
  };
}

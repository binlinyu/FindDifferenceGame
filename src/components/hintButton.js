/**
 * 提示按钮组件（桩实现）
 *
 * 后续实现：点击后短暂高亮一个未找到的差异区域。
 * 使用后进入冷却。
 */

import { HINT_COOLDOWN } from '../config/constants';

export default class HintButton {
  constructor() {
    this.remainingHints = 3;
    this.isOnCooldown = false;
    this._cooldownEnd = 0;
  }

  /**
   * 尝试使用提示。
   * @returns {boolean} 是否成功使用
   */
  use() {
    if (this.remainingHints <= 0) return false;
    if (this.isOnCooldown) return false;

    this.remainingHints--;
    this.isOnCooldown = true;
    this._cooldownEnd = Date.now() + HINT_COOLDOWN * 1000;

    // TODO: 触发高亮逻辑
    return true;
  }

  update() {
    if (this.isOnCooldown && Date.now() >= this._cooldownEnd) {
      this.isOnCooldown = false;
    }
  }

  /**
   * 在 canvas 上渲染提示按钮。
   * @param {CanvasRenderingContext2D} ctx
   * @param {number} x
   * @param {number} y
   */
  render(ctx, x, y) {
    const w = 80;
    const h = 32;

    ctx.fillStyle = this.isOnCooldown ? '#555555' : '#FFD93D';
    ctx.beginPath();
    ctx.moveTo(x + 6, y);
    ctx.lineTo(x + w - 6, y);
    ctx.arcTo(x + w, y, x + w, y + 6, 6);
    ctx.lineTo(x + w, y + h - 6);
    ctx.arcTo(x + w, y + h, x + w - 6, y + h, 6);
    ctx.lineTo(x + 6, y + h);
    ctx.arcTo(x, y + h, x, y + h - 6, 6);
    ctx.lineTo(x, y + 6);
    ctx.arcTo(x, y, x + 6, y, 6);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#333333';
    ctx.font = 'bold 13px Arial';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(
      `提示 ${this.remainingHints}`,
      x + w / 2,
      y + h / 2
    );
  }
}

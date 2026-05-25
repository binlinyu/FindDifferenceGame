/**
 * 差异计数器组件（桩实现）
 *
 * 当前由 gameScene 内联渲染，后续可迁移至此组件。
 */

export default class DiffCounter {
  /**
   * @param {number} total - 差异总数
   */
  constructor(total) {
    this.total = total;
    this.found = 0;
  }

  /**
   * 增加已找到计数。
   */
  increment() {
    this.found = Math.min(this.total, this.found + 1);
  }

  /**
   * @returns {{ found: number, total: number, remaining: number }}
   */
  getState() {
    return {
      found: this.found,
      total: this.total,
      remaining: this.total - this.found,
    };
  }

  /**
   * @returns {boolean} 是否全部找到
   */
  isComplete() {
    return this.found >= this.total;
  }

  /**
   * 在 canvas 上渲染计数器。
   * @param {CanvasRenderingContext2D} ctx
   * @param {number} x
   * @param {number} y
   */
  render(ctx, x, y) {
    const text = `${this.found}/${this.total}`;
    ctx.fillStyle = '#00FF88';
    ctx.font = 'bold 16px Arial';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y);
  }
}

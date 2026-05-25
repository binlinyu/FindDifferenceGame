/**
 * 倒计时组件（桩实现）
 *
 * 当前由 gameScene 内联渲染，后续可迁移至此组件。
 */

export default class Timer {
  /**
   * @param {number} totalSeconds - 总时间（秒）
   */
  constructor(totalSeconds) {
    this.total = totalSeconds;
    this.remaining = totalSeconds;
    this.isRunning = false;
    this._startTime = 0;
  }

  start() {
    this.isRunning = true;
    this._startTime = Date.now();
  }

  pause() {
    this.isRunning = false;
  }

  /**
   * 更新计时器状态。
   * @returns {number} 剩余秒数
   */
  update() {
    if (!this.isRunning) return this.remaining;
    const elapsed = (Date.now() - this._startTime) / 1000;
    this.remaining = Math.max(0, this.total - elapsed);
    return this.remaining;
  }

  /**
   * @returns {boolean} 是否已超时
   */
  isExpired() {
    return this.remaining <= 0;
  }

  /**
   * 在 canvas 上渲染倒计时。
   * @param {CanvasRenderingContext2D} ctx
   * @param {number} x
   * @param {number} y
   */
  render(ctx, x, y) {
    const minutes = Math.floor(this.remaining / 60);
    const seconds = Math.floor(this.remaining % 60);
    const text = `${minutes}:${seconds.toString().padStart(2, '0')}`;

    ctx.fillStyle = this.remaining <= 10 ? '#FF4444' : '#ffffff';
    ctx.font = 'bold 16px Arial';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y);
  }
}

/**
 * 缩放/平移画布组件（桩实现）
 *
 * 后续实现：双指缩放、单指拖拽平移图片。
 * 阶段一仅保留接口占位。
 */

export default class ZoomCanvas {
  constructor() {
    this.scale = 1;
    this.offsetX = 0;
    this.offsetY = 0;
    this.minScale = 1;
    this.maxScale = 3;
  }

  /**
   * 处理触摸事件，更新缩放和平移状态。
   * @param {TouchEvent} event
   */
  handleTouch(event) {
    // TODO 阶段二实现
  }

  /**
   * 重置到默认状态。
   */
  reset() {
    this.scale = 1;
    this.offsetX = 0;
    this.offsetY = 0;
  }

  /**
   * 将屏幕坐标转换为图片逻辑坐标。
   * @param {number} screenX
   * @param {number} screenY
   * @returns {{ x: number, y: number }}
   */
  screenToImage(screenX, screenY) {
    return {
      x: (screenX - this.offsetX) / this.scale,
      y: (screenY - this.offsetY) / this.scale,
    };
  }
}

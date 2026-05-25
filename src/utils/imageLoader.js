/**
 * 图片预加载工具
 */

/**
 * 加载单张图片。
 *
 * @param {string} src - 图片路径
 * @returns {Promise<CanvasImageSource>}
 */
export function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = tt.createImage();
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });
}

/**
 * 批量加载图片。
 *
 * @param {string[]} srcs - 图片路径数组
 * @returns {Promise<CanvasImageSource[]>}
 */
export function loadImages(srcs) {
  return Promise.all(srcs.map(loadImage));
}

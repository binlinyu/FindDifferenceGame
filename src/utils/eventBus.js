/**
 * 简易事件总线
 *
 * 用于场景间解耦通信（如 gameScene 通知 main 切换到 resultScene）。
 */

const listeners = {};

/**
 * 注册事件监听。
 *
 * @param {string}   eventName
 * @param {Function} callback
 */
export function on(eventName, callback) {
  if (!listeners[eventName]) {
    listeners[eventName] = [];
  }
  listeners[eventName].push(callback);
}

/**
 * 移除事件监听。
 *
 * @param {string}   eventName
 * @param {Function} callback
 */
export function off(eventName, callback) {
  const list = listeners[eventName];
  if (!list) return;
  const idx = list.indexOf(callback);
  if (idx !== -1) list.splice(idx, 1);
}

/**
 * 触发事件。
 *
 * @param {string} eventName
 * @param {*}      data
 */
export function emit(eventName, data) {
  const list = listeners[eventName];
  if (!list) return;
  for (const cb of list) {
    cb(data);
  }
}

/**
 * 清除所有监听器（场景切换时调用）。
 */
export function clear() {
  for (const key of Object.keys(listeners)) {
    delete listeners[key];
  }
}

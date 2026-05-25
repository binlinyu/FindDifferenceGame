/**
 * 关卡管理器
 *
 * 负责关卡的注册、查询和加载。
 * 关卡数据文件通过 registerLevel() 注册后统一管理。
 */

const levels = {};

/**
 * 注册一个关卡数据。
 * 在 main.js 启动时批量调用。
 *
 * @param {string} id   - 关卡 ID，如 'level-001'
 * @param {object} data - 关卡数据对象
 */
export function registerLevel(id, data) {
  if (!id || !data) {
    console.warn('[levelManager] registerLevel: invalid arguments', id, data);
    return;
  }
  levels[id] = data;
}

/**
 * 获取指定关卡的数据。
 *
 * @param {string} id - 关卡 ID
 * @returns {object|undefined} 关卡数据，不存在则返回 undefined
 */
export function getLevel(id) {
  return levels[id];
}

/**
 * 获取所有已注册关卡的列表。
 *
 * @returns {{ id: string, name: string, difficulty: number }[]}
 */
export function getLevelList() {
  return Object.keys(levels).map((id) => ({
    id,
    name: levels[id].name,
    difficulty: levels[id].difficulty,
  }));
}

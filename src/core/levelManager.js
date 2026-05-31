/**
 * 关卡管理器
 *
 * 负责关卡的注册、查询和加载。
 * 支持按章节分组，关卡 ID 格式：chapter-X/level-Y
 */

const levels = {};

/**
 * 注册一个关卡数据。
 * @param {string} id   - 关卡 ID，如 'chapter-1/level-1'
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
 * @param {string} id - 关卡 ID
 * @returns {object|undefined}
 */
export function getLevel(id) {
  return levels[id];
}

/**
 * 获取所有已注册关卡列表。
 * @returns {{ id: string, name: string, difficulty: number, chapterId: string, levelNum: number }[]}
 */
export function getLevelList() {
  return Object.keys(levels).map(function(id) {
    var parts = id.split('/');
    return {
      id: id,
      name: levels[id].name,
      difficulty: levels[id].difficulty,
      chapterId: parts[0],
      levelNum: parseInt(parts[1].replace('level-', ''), 10),
    };
  });
}

/**
 * 获取指定章节的关卡列表。
 * @param {string} chapterId - 如 'chapter-1'
 * @returns {{ id: string, name: string, difficulty: number, levelNum: number }[]}
 */
export function getChapterLevels(chapterId) {
  return getLevelList().filter(function(item) {
    return item.chapterId === chapterId;
  });
}

/**
 * 获取第一个解锁的关卡 ID（默认第一章节第一关）。
 * @returns {string}
 */
export function getFirstLevelId() {
  var list = getLevelList();
  return list.length > 0 ? list[0].id : null;
}

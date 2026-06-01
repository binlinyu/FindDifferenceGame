/**
 * 关卡管理器
 *
 * 负责关卡的注册、查询和加载。
 * 支持按章节分组，关卡 ID 格式：chapter-X/level-Y
 */

const levels = {};

function parseLevelId(id) {
  var parts = id.split('/');
  return {
    chapterId: parts[0],
    chapterNum: parseInt(parts[0].replace('chapter-', ''), 10),
    levelNum: parseInt(parts[1].replace('level-', ''), 10),
  };
}

function compareLevelIds(a, b) {
  var pa = parseLevelId(a);
  var pb = parseLevelId(b);
  if (pa.chapterNum !== pb.chapterNum) return pa.chapterNum - pb.chapterNum;
  return pa.levelNum - pb.levelNum;
}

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
 * 批量注册关卡数据。
 *
 * @param {object[]} list - 关卡数据列表，需包含 id 字段
 */
export function registerLevels(list) {
  for (var i = 0; i < list.length; i++) {
    registerLevel(list[i].id, list[i]);
  }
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
  return Object.keys(levels).sort(compareLevelIds).map(function(id) {
    var parts = parseLevelId(id);
    return {
      id: id,
      name: levels[id].name,
      difficulty: levels[id].difficulty,
      chapterId: parts.chapterId,
      levelNum: parts.levelNum,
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

/**
 * 获取指定关卡之后的下一关 ID。
 *
 * @param {string} levelId - 当前关卡 ID
 * @returns {string|null}
 */
export function getNextLevelId(levelId) {
  var list = getLevelList();
  for (var i = 0; i < list.length - 1; i++) {
    if (list[i].id === levelId) return list[i + 1].id;
  }
  return null;
}

/**
 * 判断指定关卡后面是否还有关卡。
 *
 * @param {string} levelId - 当前关卡 ID
 * @returns {boolean}
 */
export function hasNextLevel(levelId) {
  return getNextLevelId(levelId) !== null;
}

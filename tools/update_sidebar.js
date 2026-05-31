/**
 * 替换首页侧边栏/每日福利为菜单弹窗
 * 执行：node tools/update_sidebar.js  （但建议手动按以下修改）
 */

// ====== platformAPI.js 改动 ======
// 在 PROGRESS_KEY 逻辑处加 dailyTasks 字段

// export function getProgress() 中加 dailyTasks: {}

// 新增函数：
export function claimDailyTask(taskId) {
  var p = getProgress();
  p.dailyTasks = p.dailyTasks || {};
  var today = new Date();
  var dateKey = today.getFullYear() + '-' + (today.getMonth()+1) + '-' + today.getDate();
  p.dailyTasks[dateKey] = p.dailyTasks[dateKey] || {};
  if (p.dailyTasks[dateKey][taskId]) return { success: false };
  p.dailyTasks[dateKey][taskId] = true;
  setStorage(PROGRESS_KEY, p);
  return { success: true };
}

export function isDailyTaskDone(taskId) {
  var p = getProgress();
  p.dailyTasks = p.dailyTasks || {};
  var today = new Date();
  var dateKey = today.getFullYear() + '-' + (today.getMonth()+1) + '-' + today.getDate();
  return !!(p.dailyTasks[dateKey] && p.dailyTasks[dateKey][taskId]);
}

// ====== homeScene.js 改动 ======
// 在 render() 中把 _renderSidebarBtn 替换为 _renderMenuBtn
// 新增 _renderMenuPopup 方法绘制弹窗
// 新增 _menuItems 数组配置三个选项
// 在 _onTouch 中处理菜单点击

// 菜单按钮样式同音效按钮（白圆底 + 🎁）
// 点击后显示遮罩 + 选项列表
// 每个选项：emoji + 名称 + 奖励文案 + 已完成标记
console.log('请手动修改 homeScene.js 和 platformAPI.js');

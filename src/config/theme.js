/**
 * 全局 UI 主题
 *
 * 所有尺寸以 min(windowWidth, windowHeight) 为基准边计算，禁止硬编码。
 */

// ============================================================================
// 基准尺寸获取
// ============================================================================

/** @returns {number} 基准边 = min(width, height)，竖屏时即屏幕宽 */
export function baseEdge() {
  return Math.min(GameGlobal.SCREEN_WIDTH, GameGlobal.SCREEN_HEIGHT);
}

/** @returns {number} 屏幕宽 */
export function sw() { return GameGlobal.SCREEN_WIDTH; }

/** @returns {number} 屏幕高 */
export function sh() { return GameGlobal.SCREEN_HEIGHT; }

/** @returns {number} 顶部安全区高度 */
export function safeTop() { return GameGlobal.SAFE_TOP || 0; }

/** @returns {number} 底部安全区高度 */
export function safeBot() { return GameGlobal.SAFE_BOTTOM || 0; }

/** @returns {number} 胶囊按钮左边界（信息栏右侧不得超过此值-8） */
export function capsuleLeft() { return GameGlobal.CAPSULE_LEFT || 9999; }

/** @returns {number} 胶囊按钮垂直中心点 */
export function capsuleCY() { return GameGlobal.CAPSULE_CY || 0; }

/**
 * 将值限制在 [min, max] 范围内。
 */
export function clamp(v, minV, maxV) {
  return Math.max(minV, Math.min(maxV, v));
}

// ============================================================================
// 配色
// ============================================================================

export const C = {
  primary:     '#FF6B6B',
  primaryDark: '#E05555',
  success:     '#4ECB71',
  disabled:    '#B0B0B0',
  background:  '#F8F9FA',
  card:        '#FFFFFF',
  cardShadow:  'rgba(0,0,0,0.08)',
  text:        '#2D3436',
  textLight:   '#636E72',
  textWhite:   '#FFFFFF',
  gold:        '#FDCB6E',
  timerWarn:   '#FF6B6B',
  overlay:     'rgba(0,0,0,0.55)',
};

// ============================================================================
// 可点击区域最小尺寸（dp）
// ============================================================================

export const MIN_TOUCH = 44;

// ============================================================================
// 通用绘制工具
// ============================================================================

/** 过滤非法数值，替换为 fallback */
export function guard(v, fb) { fb = fb || 0; return isFinite(v) ? v : fb; }

export function drawBgPaws(ctx, W, H) {
  var paws = [[0.05,0.08],[0.18,0.06],[0.38,0.12],[0.55,0.05],[0.72,0.1],[0.88,0.07],[0.95,0.18],[0.1,0.3],[0.3,0.25],[0.55,0.28],[0.75,0.22],[0.92,0.32],[0.08,0.72],[0.22,0.85],[0.38,0.78],[0.55,0.88],[0.72,0.75],[0.85,0.9],[0.95,0.78],[0.12,0.95],[0.2,0.38],[0.4,0.35],[0.68,0.35],[0.85,0.38],[0.05,0.5],[0.22,0.5],[0.42,0.5],[0.62,0.5],[0.82,0.5],[0.35,0.62]];
  for (var i = 0; i < paws.length; i++) {
    var p = paws[i];
    ctx.save();
    ctx.globalAlpha = 0.22;
    ctx.fillStyle = '#C49A6C';
    ctx.translate(W * p[0], H * p[1]);
    ctx.rotate(i * 0.6);
    var sz = 18 + (i % 3) * 6;
    ctx.beginPath(); ctx.arc(0, sz*0.2, sz*0.2, 0, Math.PI*2); ctx.fill();
    ctx.beginPath(); ctx.arc(-sz*0.3, -sz*0.25, sz*0.1, 0, Math.PI*2); ctx.fill();
    ctx.beginPath(); ctx.arc(-sz*0.1, -sz*0.32, sz*0.08, 0, Math.PI*2); ctx.fill();
    ctx.beginPath(); ctx.arc(sz*0.1, -sz*0.32, sz*0.08, 0, Math.PI*2); ctx.fill();
    ctx.beginPath(); ctx.arc(sz*0.3, -sz*0.25, sz*0.1, 0, Math.PI*2); ctx.fill();
    ctx.restore();
  }
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.arcTo(x + w, y, x + w, y + r, r);
  ctx.lineTo(x + w, y + h - r);
  ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
  ctx.lineTo(x + r, y + h);
  ctx.arcTo(x, y + h, x, y + h - r, r);
  ctx.lineTo(x, y + r);
  ctx.arcTo(x, y, x + r, y, r);
  ctx.closePath();
}

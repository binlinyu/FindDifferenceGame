/*
 * ESLint config for Douyin Mini Game (Find the Difference)
 */
module.exports = {
  env: {
    es6: true,
    browser: true,
    node: true,
  },
  ecmaFeatures: {
    modules: true,
  },
  parserOptions: {
    ecmaVersion: 2018,
    sourceType: 'module',
  },
  globals: {
    tt: true,           // 抖音小游戏 API
    GameGlobal: true,   // 全局状态
  },
  rules: {},
};

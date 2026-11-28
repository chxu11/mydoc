/**
 * 栏目入口的单一事实源（CJS，Node 端与浏览器端共用）。
 * docusaurus.config.js 用它生成 navbar「编程」「栏目」下拉与 footer 分组；
 * src/pages/index.js 与 ColumnStats 用它生成首页卡片和文档首页栏目清单。
 * 篇数由 tracks.js 的 countOf 派生。新增栏目改这里一处，导航、页脚与首页入口即同步出现。
 */
const columns = [
  {id: 'react', emoji: '💻', group: '编程', name: '前端 (React)', to: '/docs/react/1', cardHint: '组件、状态与 TodoList 实战'},
  {id: 'rust', emoji: '💻', group: '编程', name: 'Rust', to: '/docs/rust/1', cardHint: '变量、所有权与借用'},
  {id: 'python', emoji: '💻', group: '编程', name: 'Python', to: '/docs/python/1', cardHint: '语法、数据结构与函数'},
  {id: 'harmonyos', emoji: '📱', group: '编程', name: '鸿蒙 (HarmonyOS)', to: '/docs/harmonyos/1', cardHint: 'ArkTS + ArkUI 原生开发'},
  {id: 'patterns', emoji: '🎨', name: '纹样', to: '/docs/patterns/1', cardHint: '世界经典图案'},
  {id: 'math', emoji: '📐', name: '数学', to: '/docs/math/1', cardHint: '经典证明与可视化'},
  {id: 'physics', emoji: '🔭', name: '物理', to: '/docs/physics/1', cardHint: '力学→电磁→热→相对论→量子'},
  {id: 'education', emoji: '🎓', name: '教育', to: '/docs/education/1', cardHint: '学习方法与育儿语录'},
  {id: 'poetry', emoji: '📖', name: '诗歌文章', to: '/docs/poetry/1', cardHint: '诗词古文、家书格言与伴读'},
  {id: 'history', emoji: '📜', name: '历史', to: '/docs/history/1', cardHint: '中外纪年对照'},
];

const programmingColumns = columns.filter((c) => c.group === '编程');
const subjectColumns = columns.filter((c) => !c.group);

/** navbar：编程独立成组，其余栏目进入「栏目」下拉。 */
const programmingNavbarItems = programmingColumns.map((c) => ({
  label: `${c.emoji} ${c.name}`,
  to: c.to,
}));

const columnNavbarItems = subjectColumns.map((c) => ({
  label: `${c.emoji} ${c.name}`,
  to: c.to,
}));

/** footer：与顶部导航使用同一组层级。 */
const footerProgrammingItems = programmingColumns.map((c) => ({label: c.name, to: c.to}));
const footerColumnItems = subjectColumns.map((c) => ({label: c.name, to: c.to}));

module.exports = {
  columns,
  programmingColumns,
  subjectColumns,
  programmingNavbarItems,
  columnNavbarItems,
  footerProgrammingItems,
  footerColumnItems,
};

/**
 * 中外历史对齐时间轴的数据源（CJS，组件与校验共用）。
 *
 * 纪年约定：公元后用正整数，公元前用负整数（-221 = 前 221）。
 * 六个代际区间首尾相接，覆盖 -2070 → 1949；事件按真实年份落点，
 * 中国（cn）与外国（world）共用同一条年份轴，故"同一年"在图上垂直对齐。
 * 传说 / 约值事件在标签里以"约 / 传说"注明，不做假精确。
 */
const ERAS = [
  {id: 'preqin', label: '上古·先秦', short: '先秦', start: -2070, end: -221, slug: 1},
  {id: 'qinhan', label: '秦汉·古典', short: '秦汉', start: -221, end: 220, slug: 2},
  {id: 'suitang', label: '魏晋—隋唐', short: '隋唐', start: 220, end: 907, slug: 3},
  {id: 'songyuan', label: '宋元', short: '宋元', start: 907, end: 1368, slug: 4},
  {id: 'mingqing', label: '明清·近代早期', short: '明清', start: 1368, end: 1840, slug: 5},
  {id: 'modern', label: '近现代', short: '近现代', start: 1840, end: 1949, slug: 6},
];

const EVENTS = [
  // ---- 上古·先秦 ----
  {y: -2070, side: 'cn', t: '夏建立（二里头·传说）'},
  {y: -1600, side: 'cn', t: '商建立'},
  {y: -1046, side: 'cn', t: '武王伐纣·西周'},
  {y: -770, side: 'cn', t: '平王东迁·春秋'},
  {y: -551, side: 'cn', t: '孔子诞生'},
  {y: -356, side: 'cn', t: '商鞅变法'},
  {y: -3100, side: 'world', t: '埃及统一（约）'},
  {y: -2560, side: 'world', t: '吉萨大金字塔（约）'},
  {y: -1754, side: 'world', t: '汉谟拉比法典（约）'},
  {y: -776, side: 'world', t: '首届古代奥运'},
  {y: -508, side: 'world', t: '雅典民主改革'},
  {y: -336, side: 'world', t: '亚历山大即位'},
  // ---- 秦汉·古典 ----
  {y: -221, side: 'cn', t: '秦统一·始皇称帝'},
  {y: -206, side: 'cn', t: '西汉建立'},
  {y: -138, side: 'cn', t: '张骞通西域'},
  {y: 105, side: 'cn', t: '蔡伦改进造纸'},
  {y: 184, side: 'cn', t: '黄巾起义'},
  {y: -264, side: 'world', t: '布匿战争始'},
  {y: -146, side: 'world', t: '罗马称霸地中海'},
  {y: -27, side: 'world', t: '屋大维·罗马帝国'},
  {y: 79, side: 'world', t: '维苏威毁庞贝'},
  // ---- 魏晋—隋唐 ----
  {y: 220, side: 'cn', t: '曹丕代汉·三国'},
  {y: 280, side: 'cn', t: '西晋短暂统一'},
  {y: 494, side: 'cn', t: '孝文帝迁洛'},
  {y: 589, side: 'cn', t: '隋统一'},
  {y: 618, side: 'cn', t: '唐建立'},
  {y: 755, side: 'cn', t: '安史之乱'},
  {y: 313, side: 'world', t: '米兰敕令'},
  {y: 395, side: 'world', t: '罗马东西分裂'},
  {y: 476, side: 'world', t: '西罗马亡'},
  {y: 622, side: 'world', t: '希吉拉·伊斯兰纪元'},
  {y: 800, side: 'world', t: '查理曼加冕'},
  {y: 843, side: 'world', t: '凡尔登条约'},
  // ---- 宋元 ----
  {y: 960, side: 'cn', t: '北宋建立'},
  {y: 1069, side: 'cn', t: '王安石变法'},
  {y: 1127, side: 'cn', t: '靖康·南宋始'},
  {y: 1271, side: 'cn', t: '忽必烈建元'},
  {y: 1279, side: 'cn', t: '崖山·宋亡'},
  {y: 1054, side: 'world', t: '东西教会大分裂'},
  {y: 1066, side: 'world', t: '诺曼征服'},
  {y: 1096, side: 'world', t: '十字军东征始'},
  {y: 1206, side: 'world', t: '蒙古帝国建立'},
  {y: 1215, side: 'world', t: '英格兰大宪章'},
  {y: 1347, side: 'world', t: '黑死病入欧'},
  // ---- 明清·近代早期 ----
  {y: 1368, side: 'cn', t: '明建立'},
  {y: 1405, side: 'cn', t: '郑和下西洋始'},
  {y: 1644, side: 'cn', t: '清入关'},
  {y: 1689, side: 'cn', t: '尼布楚条约'},
  {y: 1793, side: 'cn', t: '马戛尔尼使团'},
  {y: 1453, side: 'world', t: '君士坦丁堡陷落'},
  {y: 1492, side: 'world', t: '哥伦布抵美洲'},
  {y: 1517, side: 'world', t: '宗教改革'},
  {y: 1687, side: 'world', t: '牛顿《原理》'},
  {y: 1776, side: 'world', t: '美国独立宣言'},
  {y: 1789, side: 'world', t: '法国大革命'},
  // ---- 近现代 ----
  {y: 1840, side: 'cn', t: '鸦片战争'},
  {y: 1898, side: 'cn', t: '戊戌变法'},
  {y: 1911, side: 'cn', t: '辛亥革命'},
  {y: 1919, side: 'cn', t: '五四运动'},
  {y: 1937, side: 'cn', t: '全面抗战爆发'},
  {y: 1949, side: 'cn', t: '新中国成立'},
  {y: 1848, side: 'world', t: '《共产党宣言》'},
  {y: 1859, side: 'world', t: '《物种起源》'},
  {y: 1914, side: 'world', t: '一战爆发'},
  {y: 1917, side: 'world', t: '俄国十月革命'},
  {y: 1939, side: 'world', t: '二战爆发'},
  {y: 1945, side: 'world', t: '二战结束·联合国'},
];

const eraOf = (y) => ERAS.find((e) => y >= e.start && y <= e.end) ?? ERAS[ERAS.length - 1];

module.exports = {ERAS, EVENTS, eraOf};
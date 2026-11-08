---
title: 5.Polyfork · 会拧旋钮的 3D 资产
slug: '5'
description: 认识 Polyfork：把 3D 资产做成"带类型旋钮的小程序"而非冻结网格，与本站 /lab 的「母题→参数→图形」是同一论点；附 three.js / REST / MCP 三种接入方式，以及它和本站自托管约束的取舍。
keywords: [Polyfork, 3D 资产, 参数化, typed knobs, MCP, three.js, glTF]
tags: [建站参考]
---

import useBaseUrl from '@docusaurus/useBaseUrl';

# 5. Polyfork · 会拧旋钮的 3D 资产

## 🎯 学习目标

- 理解 Polyfork 的核心主张：**资产是一段带旋钮的小程序，不是一个冻结的网格**
- 看出它和本站 [实验室](/lab) 的「母题 → 参数 → 图形」是**同一个论点**在 3D 里的样子
- 知道三种接入方式（three.js 一行导入 / REST / MCP）各自适合什么场景
- 能判断它与本站"自托管、离线、轻量"约束的冲突点，决定接不接、怎么接

---

## 🍔 一句话比喻

> **Polyfork 像 3D 版的 `/lab`**：你在实验室拖滑杆重画一朵青海波，它在商店里拖滑杆重建一辆低多边形汽车——
> 两边卖的都是"**规则 + 几个数**"，而不是某一张画好的成品。

---

## 一、它是什么

[Polyfork](https://polyfork.dev/) 是一个面向 Web 的**代码化 3D 资产库**（作者 Lucas Martinic，Build with Gemini XPRIZE 第一名）。它的关键句写在首屏：

> Every asset is **AI-native**: a small program made with code, not a frozen mesh.
> Turn its knobs here, in the store, or in the files you download.

规模与形态：

- **3,086 个免费低多边形资产**（且每天新增），另有 **1,694 个 HD 版**（高模 + PBR，滑杆依旧可用）
- **Kits（成套件）**：一套零件共用同一调色板与同一比例/网格，拼在一起不打架
- **Characters**：人形不是网格而是**配置**——换衣服、改年龄体型、重涂任意区域，浏览器里当场重建；骨架不动，所以 Mixamo 动作 clip 照样能播

<img src={useBaseUrl("/img/docs/polyfork-hero.png")} alt="Polyfork 首屏：一辆低多边形汽车与下方的调色旋钮，标语写着资产是小程序而非冻结网格" loading="lazy" decoding="async" />

首屏那辆车下面的一排色板就是它的"旋钮"。拧一下，模型当场重画——和你拖 [实验室](/lab) 滑杆的手感是一回事。

---

## 二、typed knobs：和本站 lab 是同一论点

Polyfork 把可 remix 的资产描述为携带 **typed knobs**（带类型的旋钮）：颜色、比例、零件数量。旋钮清单本身就是一个 JSON：`GET /cdn/{id}-params.json`，官方注释是 "remixable knobs, **typed + described**"。

把它和本站 [ParamLab 外壳](/lab) 的 generator 契约摆在一起，对应关系几乎逐项重合：

| 本站 `/lab` | Polyfork | 共同点 |
|---|---|---|
| 母题 `kind`（如 `koch`、`seigaiha`） | 资产 `id`（如 `camper-van-8d10e2`） | 一件"母题"一个标识 |
| `params: [{key, label, value, min, max, step}]` | `/cdn/{id}-params.json` 的 typed knobs | 参数**带类型、带范围、带说明** |
| `render(values)` / `paint(ctx, values)` 拖动即重画 | "Turn them in the store and the model rebuilds as you drag" | 参数一变，图形当场重建 |
| 导出 SVG / PNG | 导出 GLB / FBX / USDZ / ES module | 成品可带走，规则仍可继续改 |

本站 lab 的契约长这样（见 `src/components/ParamLab/index.js` 顶部注释）：

```js
{
  label, source, hint,
  params: [
    {key, label, value, min, max, step},   // ← 这就是 "typed knob"
  ],
  info(values) => string,                  // 参数背后的数学，随拖动更新
  render(values, uid) => JSX,              // 参数一变就重画
}
```

作者把"为什么不做成网格"讲得很透，这段话值得抄进笔记：

> Hand an agent a mesh file and it is a **sealed box** it can only shove around your scene.
> Hand it a small program with **typed knobs** and it reads what every knob does, turns them,
> and builds the exact thing you asked for.

翻译成站内语言：**冻结网格是"只能摆位的成品图"，带旋钮的程序是"能读懂并继续改的母题"**。这正是 [/lab](/lab) 整页想讲的事——"它们是同一套机制"。

---

## 三、三种接入方式

### 1）three.js：一行导入，无 loader、无 async

```js
import { createAsset } from 'polyfork.dev/cdn/<id>.mjs';

scene.add(createAsset());
```

官方强调 "One import in three.js, **no loader and no async**"。其余引擎吃它本来就认的文件：**GLB**（Godot / Blender / 任何 glTF 引擎）、**FBX**（Unity / Unreal / Maya / 3ds Max）、**USDZ**（iOS AR）。

### 2）REST：纯 JSON over HTTPS，免费资产无需账号

| 端点 | 作用 |
|---|---|
| `GET /api/assets` | 搜索 / 过滤 / 分页 |
| `GET /api/assets/{id}` | 尺寸、调色板、rig、渲染图 |
| `GET /api/assets/{id}/matching` | 和它搭的场景零件 |
| `GET /api/kits` | 互相匹配的成套件 |
| `GET /cdn/{id}.glb` | 热链或下载 |
| `GET /cdn/{id}-params.json` | **remix 旋钮清单（typed + described）** |

每个资产都声明**真实米制尺寸、原点落在地面、精确 hex 调色板、三角面数**——agent 不用打开渲染图就能先把街道摆出来。

### 3）MCP：把目录接进你的 AI 助手

目录本身就是一个 MCP server，**单 HTTP 端点、无需安装**，浏览不需要 key：

```bash
claude mcp add --transport http polyfork https://polyfork.dev/mcp \
  --header "Authorization: Bearer pf_YOUR_KEY"
```

共 12 个工具，**11 个只读**（`search_assets`、`get_asset`、`find_matching`、`get_variant`、`preview_scene`、`list_kits`、`get_kit`、`get_terrain`、`who_am_i`、`buy_plan`、`get_help`），唯一会写的 `report_need` 只是提一条"缺什么"的备注——没有删除、购买或改账号的破坏性调用。不说 MCP 的 agent 也可以贴两行指向托管指南 `https://polyfork.dev/prompt.txt`；命令行则用 `npx polyfork search <词>` / `npx polyfork add <id>`。

---

## 四、许可与价格

许可一句话：**Commercial use, no attribution**（可商用、无需署名），每条 payload 上都写明。

| 档 | 价格 | 拿到什么 |
|---|---|---|
| Free | $0，永久、无需卡 | 全部 3,086 低模 + 后续新增；GLB + ES module 商用；整 kit 一次下载；CDN 热链无需账号；完整 API + MCP |
| Pro | $15/月 | HD 版（高模 + PBR，滑杆仍可用）；自有 CDN；remix 烘焙不限量；模型加自己 logo；下载到的永久归你 |
| Lifetime | $200 一次性 | 全部 HD（现在 + 未来）；Pro 全部权益终身；整库一次下载；限 300 席 |

另有学生 / 地区优惠申请。对"只是想把资产嵌进学习站"的需求，**Free 档已经够**（低模 + 商用 + 无需署名）。

---

## 五、要不要接进本站：取舍

概念契合度满分，但本站有几条硬约束会跟它打架，接之前先想清楚：

:::warning 自托管门禁
本站 `npm run check:images` 禁止正文远程直链（最近刚把 37 张 Wikimedia 图搬进站内），
精神是"**可读性不押在第三方可用性上**"。Polyfork 的 `polyfork.dev/cdn/<id>.mjs` 热链导入
正是这类远程依赖——直接照搬进 `/lab` 会违背这条约定，离线时当场裂开。
:::

- **lab 目前全是 2D**（SVG 矢量 / Canvas 像素），零外部运行时依赖；引 three.js + WebGL 会打破统一性，并给 GitHub Pages 子路径站加数百 KB 负担。
- **许可虽宽松仍要确认**：免费档可商用无需署名，但"截图 / 再分发资产文件"的边界以 [licensing](https://polyfork.dev/licensing) 页为准。

由此三条路，从轻到重：

1. **只写文档（本篇）**：零运行时成本、不碰门禁，先把概念价值落地。✔ 当前选择
2. **作者期脚本拉取**：仿 `scripts/fetch-images.mjs` 写一个 `fetch:models`，构建期用 REST 拉资产 → 导出 GLB 自托管到 `static/`，配轻量 viewer。运行时仍离线，和 `fetch:images` 一个套路。
3. **lab 加第四组「3D」**：最炫也最重——要 vendor three.js 与 `.mjs` 到本地、过许可证、改 `GROUPS` 与 ParamLab 支持 WebGL 介质。

主要取舍就是 **概念契合 vs. 自托管 / 轻量约束**。建议先停在 1，等内容价值被验证后再决定要不要上 2。

---

## ✅ 阶段总结

1. Polyfork = **代码化、带 typed knobs 的 3D 资产库**；资产是小程序，不是冻结网格
2. 它的 knobs / 拖动重建 / 导出，与本站 `/lab` 的 `params` / `render(values)` / 导出 SVG **逐项同构**
3. 接入有三档：three.js 一行导入、REST JSON、MCP server；免费档可商用无需署名
4. 与本站"自托管、离线、2D 轻量"约束冲突，故先以文档形式引入，运行时接入留待后续

**动手对照**：去 [实验室 · 数学组](/lab#koch) 拖一下 Koch 的深度滑杆，再回看本篇第二节的映射表——
你会明白为什么"分形维数"和"汽车鳍片数量"在各自系统里是**同一种东西**：都是一个带类型的旋钮。
想看横向关系，去 [概念坐标](/concepts) 或 [知识地图](/map)。
---
title: 5.GUI 框架专题
slug: '5'
mapShort: GUI框架
description: Rust GUI 框架全景对比：GPUI 引擎与 gpui-kit / Ely 组件库、NSH（Rust 版 React Native）、Tauri 2，以及 egui / iced / Slint / Dioxus——按渲染路线分类，给出选型决策树与上手示例。
keywords: [Rust, GUI, GPUI, gpui-kit, Ely, NSH, Tauri, egui, iced, Slint, Dioxus]
tags: [Rust]
---

# 专题：Rust GUI 框架对比与选型

> 信息时效：**2026-11**。Rust GUI 生态迭代极快（本篇多数框架仍在 0.x），版本号与组件数量以官方仓库为准。

## 🎯 学习目标

- 分清「**引擎 / 组件库 / 应用壳**」三个层次——GPUI、gpui-kit、Ely 不是同类竞品
- 看懂四条技术路线：**自绘 GPU、WebView、原生控件、即时模式**
- 对比 GPUI 系（gpui-kit、Ely）、NSH、Tauri 2 与主流框架的差异
- 能按场景选型，并跑通一个最小示例

---

## 🍔 一句话比喻

> 把做 GUI 想象成**盖房子**：
>
> - **GPUI / egui / iced** = 自绘派「自己烧砖刷墙」：每个像素自己画，性能和外观全掌控，但砖瓦（组件）常要自己造
> - **gpui-kit / Ely** = GPUI 毛坯房之上的「**整装套餐**」：桌椅柜（按钮、表格、编辑器）成品交付
> - **Tauri 2 / Dioxus** = 「**租精装房**」：界面用 Web 技术（系统 WebView），Rust 只管水电（核心逻辑）
> - **NSH** = 「**调度本地施工队**」：界面交给平台原生控件（AppKit / UIKit / Win32 / GTK），Rust 或 TSX 当指挥

---

## 一、先分清层次：它们不是同一类东西

| 名字 | 层次 | 出品方 | 一句话 |
|---|---|---|---|
| **GPUI** | 渲染引擎 | Zed 团队 | 编辑器 Zed 同款 GPU 加速 UI 框架 |
| **gpui-kit** | GPUI 组件库 + 应用设施 | Longbridge | 75+ 成品组件，由 gpui-component 演进改名 |
| **Ely GPUI Components** | GPUI 组件库 | 社区（ELY-Open-Source） | 浅/深双主题，可编译 WASM 在浏览器跑 |
| **NSH（Native Shell）** | 独立跨端框架 | Longbridge | TSX / 纯 Rust 调度原生视图，「Rust 版 React Native」 |
| **Tauri 2** | WebView 应用壳 | Tauri 团队 | 任意 Web 前端 + Rust 核心，桌面 + 移动端 |

```mermaid
graph TD
    subgraph Z["自绘 GPU 路线"]
        G["GPUI 引擎（Zed）"]
        K["gpui-kit 组件库（Longbridge）"]
        E["Ely Components（社区）"]
        K -->|依赖| G
        E -->|依赖| G
    end
    subgraph W["WebView 路线"]
        T["Tauri 2"]
        D["Dioxus"]
    end
    N["NSH（Longbridge）<br/>原生控件路线"] -.->|GPUI 后端可嵌入| G
```

:::info 关键认知
**gpui-kit 和 Ely 是 GPUI 的「上层建筑」**，选型时真正的二选一是「自绘 / WebView / 原生控件」这条路线之争；NSH 虽独立，但提供了 GPUI 后端，能把 NSH 界面嵌进 GPUI / gpui-kit 应用的任意位置——它们甚至可以组合使用。
:::

---

## 二、四条路线一张表

| 路线 | 代表 | 界面由谁画 | 优势 | 代价 |
|---|---|---|---|---|
| 自绘 GPU | GPUI、egui、iced | 框架自己的 GPU 渲染器 | 性能上限高、外观完全可控、无 Web 运行时 | 组件生态要攒，无障碍/输入法要框架自己解决 |
| WebView | Tauri 2、Dioxus | 系统 WebView（WKWebView / WebView2 / WebKitGTK） | Web 生态全部复用、体积小、前端人才即插即用 | 不是纯 Rust UI；各平台 WebView 有差异 |
| 原生控件 | NSH | 平台自己的控件（AppKit / UIKit / Win32 / GTK） | 原生观感与无障碍、一套代码多端 | 框架很新；各平台控件行为差异由框架抹平 |
| 即时模式 | egui | 每帧重建 UI 的自绘 | 代码极少、状态即界面、嵌入游戏引擎方便 | 非原生外观；复杂布局/动画不如保留模式 |

---

## 三、逐个点名

### 3.1 GPUI（Zed 团队）——性能天花板，但还在快速变化

- **混合即时 + 保留模式**，GPU 加速；macOS（Metal）最成熟，Windows / Linux 在追赶
- 经 Zed 编辑器生产验证：大列表、图表、120fps 动画是它的甜点
- **pre-1.0**，API 经常破坏性变更；依赖有三条路：
  1. **git 依赖** zed 仓库（官方推荐，最新但会变）
  2. crates.io 的 `gpui`（0.2.2，2025-10 发布，**已明显过时**）
  3. crates.io 的 **`gpui-pre`**（上游未修改快照，0.3.x）——gpui-kit 等组件库生态依赖的就是它
- 文档少，**读 Zed 源码和 examples 是必修课**

### 3.2 gpui-kit（Longbridge）——GPUI 的「整装套餐」

- 前身是 longbridge/gpui-component（仓库已改名跳转），**75+ 带文档组件**：表单、导航、弹窗、**虚拟滚动数据表格**（数十万行）、**代码编辑器**（Tree-sitter 高亮 + LSP）、Dock 拖拽布局、Markdown / 图表
- 分层清晰：`component`（成品 UI）/ `base`（无外观行为：滚动、焦点、动效）/ `assets`（图标）/ `shell`（JS 脚本扩展，宿主编译一次、插件脚本加载）
- crates.io 发布 `gpui-kit = "0.7"`，Apache-2.0，在 Longbridge Pro 商业产品里持续打磨
- ⚠️ **精确锁版本**：内部钉死某个 `gpui-pre` 版本，升级必须几个 crate 协同（见第七节）

### 3.3 Ely GPUI Components（社区）——轻量年轻的替代组件库

- GPUI 组件库，**浅色 / 深色两套配色**，可编译 **WebAssembly 在浏览器实时运行**
- MIT，git 依赖引入（`ely-gpui-component`），基于 `gpui-pre` 0.3.x
- 2026-10 才进入大众视野（数百 star），组件数量与打磨度不如 gpui-kit，但更轻、设计风格自成一派
- 同组织的 **ElyOffice**（离线优先桌面应用）是它的实战样例

### 3.4 NSH（Native Shell，Longbridge）——「Rust 版 React Native」

- 2026-10 新发布（v0.4，Apache-2.0），定位：**调度原生视图而非自绘**
- 两种写法：
  - **TSX 写界面**：QuickJS 引擎解释执行，**约 120ms 热更新**，运行时签名加载
  - **纯 Rust**：没有 bundle，Cargo 直接链接，根组件跑在引擎上
- 平台后端：AppKit / Win32 / GTK / UIKit 等原生视图；另有 **GPUI 后端**（嵌入 gpui-kit 应用）和 **TUI 后端**
- 覆盖 8 端：macOS / Windows / Linux / Web / iOS / Android / TUI / GPUI
- 非常新，API 未稳定，适合愿意陪跑的新项目

### 3.5 Tauri 2——Web 生态的最短路径

- 2024-10 发布 2.0 稳定版，**2026-09 已迭代到 2.12**；同一代码库出桌面（Win/macOS/Linux）+ **iOS / Android**
- 界面 = 任意 Web 框架（React / Vue / Svelte…），跑在**系统 WebView** 上；Rust 写核心逻辑，前后端用 `invoke` 通信
- 体积优势：不捆 Chromium，最小约 600KB、实际几 MB（Electron 动辄 80MB+）
- 插件生态（通知、生物识别、剪贴板…）+ **capabilities 权限模型**是 2.x 的重头戏
- 代价：UI 不是纯 Rust；Linux 的 WebKitGTK 版本差异要真机测

---

## 四、大对比表（2026-11）

| 框架 | 路线 | 界面写法 | 平台 | 成熟度 | 甜点场景 |
|---|---|---|---|---|---|
| GPUI | 自绘 GPU | Rust（Entity / Render） | macOS / Win / Linux | pre-1.0，Zed 验证 | 编辑器级性能工具 |
| gpui-kit | 自绘（GPUI 组件库） | Rust Builder | macOS / Win / Linux | 0.7，商业产品验证 | 数据密集型桌面 |
| Ely | 自绘（GPUI 组件库） | Rust | 桌面 + WASM 浏览器 | 早期社区项目 | 轻量 GPUI 界面 |
| NSH | 原生控件 | TSX 或纯 Rust | 8 端（含 iOS / Android） | 0.4，2026-10 新生 | 多端 + 热更新 |
| Tauri 2 | WebView | Web 框架 + Rust | 桌面 + iOS / Android | **2.12 稳定** | Web 团队做桌面/移动 |
| egui | 即时模式自绘 | Rust（每帧重建） | 桌面 / Web / 游戏引擎 | 成熟 | 小工具、调试面板 |
| iced | 保留模式自绘 | Rust（Elm 架构） | 桌面 / Web | 0.x，COSMIC 桌面背书 | 结构清晰的桌面应用 |
| Slint | 声明式 DSL | `.slint` + Rust / C++ / JS | 桌面 / 嵌入式 MCU | 1.x，商业支持 | 嵌入式 HMI |
| Dioxus | React 式全栈 | RSX + Hooks | Web / 桌面 / 移动 | 0.x 迭代快 | 一套 Rust 写全栈 |

:::tip 体积直觉
Hello World 级别的粗略参考（非同条件基准）：egui 约 5MB、iced / GPUI 系约 11–12MB、Tauri 几 MB、Electron 80MB+。要极小体积选 egui / Tauri，要功能全选自绘系组件库。
:::

---

## 五、怎么选：决策树

```mermaid
graph TD
    A["选型起点"] --> B{"复用 Web 前端生态?"}
    B -->|是| T["Tauri 2（壳）<br/>或 Dioxus（纯 Rust RSX）"]
    B -->|否，想纯 Rust| C{"应用类型?"}
    C -->|编辑器级高性能桌面| D["GPUI + gpui-kit（组件全）<br/>或 + Ely（轻量）"]
    C -->|多端原生控件 + 热更新| N["NSH"]
    C -->|小工具 / 调试面板 / 游戏内嵌| E["egui"]
    C -->|嵌入式 / MCU| S["Slint"]
    C -->|Elm 架构桌面| I["iced"]
```

三条经验法则：

1. **团队已有 Web 前端** → Tauri 2，不要犹豫，生态成熟度差一个量级
2. **纯 Rust 高性能桌面**（IDE、Git 客户端、数据库工具、AI 聊天面板）→ GPUI + gpui-kit，组件缺口最小
3. **要多端原生观感 + 热更新，且能接受新框架风险** → NSH；它和 GPUI 同门（Longbridge），组合路径顺畅

---

## 六、上手最小示例

### 6.1 gpui-kit：一个窗口 + 一颗按钮

```toml
# Cargo.toml —— 2026-11 社区典型组合，版本以 gpui-kit 当版文档为准
[dependencies]
gpui-kit = "0.7"
# gpui 本体：gpui-kit 精确锁定某个 gpui-pre 快照，必须跟着它走
gpui = { package = "gpui-pre", version = "=0.3.11" }
gpui_platform = { package = "gpui-pre-platform", version = "=0.3.11", features = ["font-kit", "runtime_shaders"] }
```

```rust
// 官方 Hello World 的 render 部分（有删节）
use gpui_kit::component::button::*;
use gpui_kit::component::*;
use gpui_kit::*;

pub struct HelloWorld;

impl Render for HelloWorld {
    fn render(&mut self, _: &mut Window, _: &mut Context<Self>) -> impl IntoElement {
        div()
            .v_flex()
            .gap_2()
            .size_full()
            .items_center()
            .justify_center()
            .child("Hello, World!")
            .child(
                Button::new("ok")
                    .primary()
                    .label("Let's Go!")
                    .on_click(|_, _, _| println!("Clicked!")),
            )
    }
}
```

Builder 链式调用（`.primary()` / `.small()` / `.on_click(...)`）对 Rust 开发者很顺手。

### 6.2 NSH：TSX 写界面

```bash
# 官方一键安装（执行前照例先读一遍脚本）
curl -fsSL https://nsh.dev/install.sh | sh
```

```tsx
// 官方示意：点击使计数 +1，改完约 120ms 热更新生效
<View onPress={() => count.update((n) => n + 1)}>
  <Text>Tap</Text>
</View>
```

不想写 TSX？同一框架也支持纯 Rust 组件，编译直接链接进二进制，没有 bundle。

### 6.3 Tauri 2：前端调 Rust

```rust
// src-tauri/src/main.rs
#[tauri::command]
fn greet(name: &str) -> String {
    format!("Hello, {}!", name)
}

fn main() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![greet])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
```

```js
// 前端（任意框架）
import { invoke } from '@tauri-apps/api/core';
const msg = await invoke('greet', { name: 'Rust' });
```

`npm create tauri-app@latest` 脚手架一条命令起步。

---

## 七、⚠️ 共同的大坑

1. **pre-1.0 的锁版本连锁**：gpui 系里 `gpui-pre` / `gpui-pre-platform` / 组件库 / assets 互相精确锁定，**要升一起升**，单升一个依赖解析直接失败；混用 git 版 gpui 和 crates.io 组件库会出现「两份 gpui」类型不匹配
2. **文档滞后于源码**：这个领域文档普遍追不上 API 变化，以仓库 `examples/` 和源码为准
3. **star 数 ≠ 生产就绪**：NSH、Ely 都是 2026 年下半年新项目，热度高但陪跑成本真实存在
4. **平台差异要真机测**：GPUI 的 macOS 体验 ≠ Windows / Linux 体验；Tauri 的 WebKitGTK 版本因发行版而异

---

## ✅ 专题总结

1. **先选路线再选框架**：自绘 GPU（GPUI 系）/ WebView（Tauri 2、Dioxus）/ 原生控件（NSH）/ 即时模式（egui）
2. **GPUI 是引擎，gpui-kit 与 Ely 是它的组件库**；gpui-kit 组件最全且有商业验证，Ely 更轻更年轻
3. **NSH = Rust 版 React Native**：TSX 热更新或纯 Rust，调度原生视图，8 端覆盖，但很新
4. **Tauri 2 是成熟度之王**：Web 生态 + Rust 核心 + 移动端，2.12 稳定
5. 嵌入式看 Slint，小工具看 egui，Elm 爱好者看 iced，Rust 全栈看 Dioxus

**上一**：[阶段 4：所有权](./04-ownership.md)　·　**下一**：主线阶段 5「借用与生命周期」编写中；或挑一个感兴趣的框架，直接克隆它的仓库跑 `examples/`。

---

## 💡 动手练习

<details>
<summary>练习 1：给四个场景选型（答案不唯一，说出理由）</summary>

- A. 团队有三个 React 前端，要做公司内部 IM 桌面端 → **Tauri 2**（复用前端，生态成熟）
- B. 纯 Rust 极客，要做高性能 Git 客户端，需要 diff 编辑器和大列表 → **GPUI + gpui-kit**（代码编辑器 + 虚拟表格现成）
- C. 要同时出 iOS / Android / 桌面，希望界面热更新、原生控件观感 → **NSH**（或保守一点 Tauri 2）
- D. 给 Bevy 游戏加个调试面板 → **egui**（游戏引擎集成最成熟）
</details>

<details>
<summary>练习 2：跑起 gpui-kit 的官方示例</summary>

```bash
git clone https://github.com/longbridge/gpui-kit
cd gpui-kit
ls examples            # 先看有哪些示例
cargo run --example <示例名>
```

观察 `component` / `base` 的分层；再试着把 6.1 的按钮换成 `.danger()`、`.small()`，体会 Builder 变体。
</details>

<details>
<summary>练习 3：Tauri 2  greet 命令</summary>

1. `npm create tauri-app@latest`，选任意前端模板
2. 加入 6.3 的 `greet` command 与前端 `invoke`
3. 进阶：给 command 加参数校验，再读一遍 2.x 的 capabilities 权限配置，理解「前端能调哪些 Rust 能力」是谁决定的
</details>

---

## 🔗 资源

- GPUI：[zed-industries/zed（crates/gpui）](https://github.com/zed-industries/zed/tree/main/crates/gpui)、[awesome-gpui 生态清单](https://github.com/zed-industries/awesome-gpui)
- gpui-kit：[longbridge/gpui-kit](https://github.com/longbridge/gpui-kit)
- Ely：[ELY-Open-Source/Ely-GPUI-Components](https://github.com/ELY-Open-Source/Ely-GPUI-Components)
- NSH：[nsh.dev](https://nsh.dev)、[longbridge/nsh](https://github.com/longbridge/nsh)
- Tauri 2：[v2.tauri.app](https://v2.tauri.app)
- 其他：[egui](https://github.com/emilk/egui)、[iced](https://github.com/iced-rs/iced)、[Slint](https://slint.dev)、[Dioxus](https://dioxuslabs.com)

---

## 🔗 相关心得

- [rust gui框架（2026-12-24）](/notes/2026-12-24-rust-gui框架)：当日随手记下的一页体感笔记
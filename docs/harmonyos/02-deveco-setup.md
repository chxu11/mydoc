---
title: 2.环境搭建
slug: '2'
mapShort: 环境
description: 装好 DevEco Studio（SDK 内置）、新建 Empty Ability 工程、读懂 entry 目录结构与 module.json5，并用 Previewer / 模拟器 / 真机三种方式把第一个页面跑起来。
keywords: [DevEco Studio, 环境搭建, SDK, Empty Ability, module.json5, 模拟器, Previewer]
tags: [鸿蒙]
---

# 2. 环境搭建 · 把 DevEco Studio 跑起来

## 🎯 学习目标

- 知道硬件 / 系统门槛，装好 DevEco Studio 与配套 SDK
- 新建第一个 ArkTS 工程，读懂 `entry/` 目录与 `module.json5`
- 会用 Previewer / 模拟器 / 真机三种方式验证页面

---

## 🍔 一句话比喻

> **DevEco Studio 像"整套厨房"**：灶台（编辑器）、烤箱（编译器）、
> 试吃间（Previewer / 模拟器）一次配齐，SDK 就是随厨房附带的食材库——
> 你不用单独去凑齐每一样。

---

## 一、硬件与系统门槛

| 项 | 要求 |
|---|---|
| 系统 | Windows 10/11 或 macOS |
| 内存 | ≥ 8 GB（推荐 16 GB） |
| 磁盘 | ≥ 20 GB 可用 |
| 模拟器 | 需 CPU 虚拟化支持（BIOS 开启 VT-x / SVM） |

---

## 二、安装 DevEco Studio

1. 到 [官方下载页](https://developer.huawei.com/consumer/cn/download/) 选对应系统的 DevEco Studio
2. 安装时 **SDK 内置、随 IDE 自动装配套版本**，无需单独下载
3. 装完在 `Help > About DevEco Studio` / `About HarmonyOS SDK` 核对版本

:::warning 不要手改 SDK
SDK 目录里的 `.d.ts` 是 API 声明，**手动改它"绕过"编译错误会在升级 IDE 时被覆盖**，
且队友无法复现你的构建。报错先查类型与版本对齐，别改声明文件。
:::

一个 IDE 可装多个 SDK；工程用 `compileSdkVersion` 指定编译用哪个。

---

## 三、新建第一个工程

`File → New → Project`，选模板 **Empty Ability**，配置：

- **Project Name**：工程名
- **Bundle Name**：包名，形如 `com.example.myapp`
- **Compile SDK**：选已装的 HarmonyOS SDK 版本
- **Language**：**ArkTS**

---

## 四、读懂工程结构

```
entry/
└─ src/main/
   ├─ ets/
   │  ├─ entryability/
   │  │  └─ EntryAbility.ts      # Stage 模型入口（UIAbility）
   │  ├─ pages/
   │  │  └─ Index.ets            # 第一个页面（ArkUI 声明式）
   │  └─ model/                  # 可选：业务逻辑
   ├─ resources/                 # 字符串 / 图片 / 配置
   └─ module.json5               # 模块清单
```

两个关键文件：

- **`module.json5`**：模块的"身份证"——声明 ability、页面路由、权限。
  地位类似 React 工程里的 `package.json` + 路由表，但格式是 JSON5。
- **`Index.ets`**：后缀 `.ets` 表示 ArkTS + ArkUI 声明式页面；
  `EntryAbility.ts` 是纯逻辑入口，两者分工 = "界面"与"生命周期"。

---

## 五、把页面跑起来（三种方式）

| 方式 | 适合 | 说明 |
|---|---|---|
| Previewer | 看 UI 最快 | IDE 内实时预览 `.ets`，不用启动设备 |
| Emulator | 无真机时 | 本地模拟器，需虚拟化；首次较慢 |
| 真机 | 最终验证 | 需开发者模式 + **签名**；用 hdc 连接 |

:::tip 与本站其它线的差别
React 能在浏览器 live-codeblock 里跑、`/lab` 能直接拖滑杆；
**鸿蒙跑不进浏览器**——必须本地 DevEco + 模拟器/真机。
所以本线"动手"小节给的是**可复制进 IDE 的代码**，而非网页内交互。
:::

---

## ✅ 阶段总结

1. DevEco Studio 自带 SDK；门槛 Win10/11 或 macOS、8 GB+ 内存
2. 工程从 **Empty Ability** 模板起；`module.json5` 是模块清单、`Index.ets` 是首页
3. 验证三件套：Previewer（快）→ 模拟器（无真机）→ 真机（需签名）

**下一**：[ArkTS 语法 · 戴上安全帽的 TypeScript](./03-arkts-basics.md)。
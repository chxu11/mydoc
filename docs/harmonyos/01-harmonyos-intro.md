---
title: 1.鸿蒙是什么
slug: '1'
mapShort: 介绍
description: 分清 HarmonyOS / NEXT / OpenHarmony / ArkTS / ArkUI 几个名字，建立"Stage 模型 + ArkTS + ArkUI"的技术栈心智模型，并对照已有 React 线看出声明式 UI 的同构。
keywords: [鸿蒙, HarmonyOS, HarmonyOS NEXT, OpenHarmony, ArkTS, ArkUI, Stage模型]
tags: [鸿蒙]
---

# 1. 鸿蒙是什么

## 🎯 学习目标

- 分清 HarmonyOS、HarmonyOS NEXT、OpenHarmony、ArkTS、ArkUI 各指什么
- 建立「Stage 模型 + ArkTS + ArkUI + DevEco Studio」的技术栈全景
- 看出它和本站 [React 线](../react/01-react-intro.md) 在"声明式 UI、状态驱动"上是同一套思想

---

## 🍔 一句话比喻

> **鸿蒙像"统一插座标准"**：应用只写一次（ArkTS + ArkUI），
> 插到手机、平板、智慧屏、手表、车机任意"插座"上都能用——
> 这就是它反复强调的"**一次开发，多端部署**"。

---

## 一、先把几个名字分清

| 名字 | 指什么 | 一句话 |
|---|---|---|
| HarmonyOS | 华为的商业发行版系统 | 装在消费者设备上的那个"鸿蒙" |
| HarmonyOS NEXT | 去掉 AOSP 兼容层的"纯血鸿蒙" | 不再跑 Android APK，只跑原生鸿蒙应用 |
| OpenHarmony | 开放原子开源基金会的开源底座 | HarmonyOS 的上游开源项目 |
| ArkTS | 应用开发语言 | TypeScript 的超集 + 一套静态化约束 |
| ArkUI | 声明式 UI 框架 | 用 ArkTS 写界面，状态一变自动重渲染 |
| 仓颉 | 华为自研的另一门语言 | 可选路线，本线不展开 |

:::tip 本线只讲主线
当前主推的原生路线是 **ArkTS + ArkUI（Stage 模型）**。
旧的 FA 模型、JS/Java API 已进入维护或废弃，**不要从它们入门**。
:::

---

## 二、技术栈全景

自底向上四层，记住各自负责什么：

- **Stage 模型**：应用怎么被系统拉起、怎么组织页面与生命周期（`UIAbility` 是入口）
- **ArkTS**：写逻辑的语言（TS 超集，见 [第 3 篇](./03-arkts-basics.md)）
- **ArkUI**：写界面的声明式框架（`@Component` + `build()`，见 [第 4 篇](./04-arkui-state.md)）
- **DevEco Studio + SDK**：IDE、编译器、模拟器、签名工具一套配齐（见 [第 2 篇](./02-deveco-setup.md)）

---

## 三、和 React 对照：同一套思想

如果你读过本站 [React 线](../react/01-react-intro.md)，会发现 ArkUI 几乎是"换了语法的 React"：

| 思想 | React | ArkUI |
|---|---|---|
| 组件 | 函数组件 | `@Component struct` |
| 描述界面 | JSX（`return <div>…`） | `build() { Column() { … } }` |
| 状态 | `useState` | `@State` |
| 状态变 → 重渲染 | `setState` 触发 re-render | 改 `@State` 自动重跑 `build()` |
| 父传子 | props | `@Prop` |

差别主要在**语法外壳**（TSX vs `.ets` 链式调用）与**运行目标**（浏览器 vs 鸿蒙设备），
而"声明式 + 状态驱动"的内核是一致的。带着 React 心智学 ArkUI 会快很多。

---

## 四、版本基线（避免学过期内容）

:::warning 钉死基线
本线以 **HarmonyOS NEXT / Stage 模型 / ArkTS + ArkUI** 为准。
写作时点 2026-11：最新 Release 为 **API 26 / DevEco Studio 26.0.0**（2026-08），
消费者稳定基线 HarmonyOS 6 对应 **API 20**。
本篇讲的组件 / 状态 / 布局等**基础语法跨 API 12+ 稳定**；具体 Kit 接口能增能改，
以 [官方版本说明](https://developer.huawei.com/consumer/cn/doc/harmonyos-releases/overview-2600) 为准。
:::

---

## ✅ 阶段总结

1. 鸿蒙原生主线 = **Stage 模型 + ArkTS + ArkUI**，IDE 是 DevEco Studio
2. NEXT 是"纯血"（不跑 APK），OpenHarmony 是开源底座，别混为一谈
3. ArkUI 与 React 共享"声明式 + 状态驱动"内核，可迁移已有心智

**下一**：[环境搭建 · 把 DevEco Studio 跑起来](./02-deveco-setup.md)。
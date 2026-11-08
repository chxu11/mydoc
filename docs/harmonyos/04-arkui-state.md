---
title: 4.ArkUI 组件与状态
slug: '4'
mapShort: ArkUI
description: 用计数器例子学会 @Component + build() 的声明式写法，对照 React 理解 @State/ @Prop/ @Link 的状态驱动重渲染与父子通信，并认识 Column/Row/Stack 布局容器。
keywords: [ArkUI, 声明式UI, '@State', '@Prop', '@Link', '@Component', build, 状态驱动, 布局]
tags: [鸿蒙]
---

# 4. ArkUI 组件与状态 · 鸿蒙版的 React

## 🎯 学习目标

- 写出第一个 ArkUI 组件：`@Component` + `build()`
- 对照 React 理解 `@State` / `@Prop` / `@Link` 与"状态变 → 自动重渲染"
- 认识 `Column` / `Row` / `Stack` 布局容器与链式属性

---

## 🍔 一句话比喻

> **ArkUI 像"鸿蒙版的 React"**：`build()` 就是 JSX，`@State` 就是 `useState`——
> 你只负责**改状态**，框架负责**把界面重新画对**，永远不要手动去戳 UI。

---

## 一、第一个组件：计数器

`pages/Index.ets`：

```ts
@Entry
@Component
struct Index {
  @State count: number = 0;

  build() {
    Column({ space: 12 }) {
      Text(`当前计数：${this.count}`)
        .fontSize(24)
      Button('+1')
        .onClick(() => {
          this.count++;        // 改状态，界面自动重渲染
        })
    }
    .width('100%')
    .padding(24)
  }
}
```

三个装饰器各司其职：

- `@Entry`：标记这是入口页面（被路由加载）
- `@Component`：标记这是一个可复用组件
- `@State`：标记**组件内部状态**——它一变，`build()` 自动重跑

---

## 二、对照 React：逐项同构

| 思想 | React | ArkUI |
|---|---|---|
| 组件定义 | `function Index() {…}` | `@Component struct Index {…}` |
| 描述界面 | `return (<div>…</div>)` | `build() { Column() { … } }` |
| 内部状态 | `const [c, setC] = useState(0)` | `@State count: number = 0` |
| 触发改值 | `setC(c + 1)` | `this.count++` |
| 父传子（单向） | props | `@Prop` |
| 父子双向 |  lifted state + callback | `@Link` |
| 子通知父 | 回调 props | `@Event` / 回调 |
| 样式 | className / style | 链式 `.fontSize()` / `.width()` |

内核完全一致：**声明式描述 + 状态驱动差量更新**。
读一遍本站 [React · 状态](../react/04-state.md) 再回看本篇，会发现只是外壳换了。

---

## 三、状态驱动重渲染

流程和你熟悉的 React 同构：

1. 用户点按钮 → 事件回调改 `@State count`
2. 框架侦测到状态变化 → **自动重跑 `build()`**
3. 对比前后描述 → 只更新变化的节点（差量）

:::warning 不要手动改 UI
ArkUI 里没有"拿到 Text 节点改文字"的正道。
想改显示，**改它绑定的状态**；手动戳 UI 既无效也违背声明式契约。
:::

---

## 四、布局容器与链式属性

| 容器 | 方向 | 对照 Web |
|---|---|---|
| `Column` | 纵向排 | `flex-direction: column` |
| `Row` | 横向排 | `flex-direction: row` |
| `Stack` | 层叠 | `position: absolute` 叠放 |
| `Flex` | 弹性换行 | `display: flex` + wrap |

属性用**链式调用**跟在组件后：`.width()`、`.height()`、`.margin()`、`.padding()`、`.fontSize()`。
等价于 React 里给元素挂 style / className，只是写法从"对象"变成"链"。

---

## 五、动手：计数器 + 一个 @Prop 子组件

把显示拆成子组件，体会 `@Prop` 单向下行：

```ts
@Component
struct CountView {
  @Prop count: number = 0;      // 父传下来，只读下行
  build() {
    Text(`计数：${this.count}`).fontSize(24)
  }
}

@Entry
@Component
struct Index {
  @State count: number = 0;
  build() {
    Column({ space: 12 }) {
      CountView({ count: this.count })   // 状态下行
      Button('+1').onClick(() => { this.count++; })
    }.padding(24)
  }
}
```

在 **Previewer** 里点 `+1`：父 `@State` 变 → 子 `@Prop` 跟着变 → 两处文字一起刷新。
再把 `@Prop` 换成 `@Link`（子可写回父），观察双向绑定的差别。

---

## ✅ 阶段总结

1. ArkUI 组件 = `@Component` + `build()`；入口页加 `@Entry`
2. `@State` 内部状态、`@Prop` 单向下行、`@Link` 双向；改状态即重渲染
3. 布局用 `Column/Row/Stack`，样式走链式属性；内核与 React 同构

**下一步**：本线首批到此。后续将补 Ability 与生命周期、小项目、发布上架；
想横向对照，回 [React · 状态](../react/04-state.md)，或去 [知识地图](/map) 看这条新线路。
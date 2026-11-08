---
title: 3.ArkTS 语法
slug: '3'
mapShort: ArkTS
description: ArkTS 是 TypeScript 的超集加一套静态化约束：本篇速览基础语法，列出与 TS 的关键差异（禁 any、禁结构类型等），并说明这些约束是为了编译期确定性与方舟编译器优化。
keywords: [ArkTS, TypeScript, 静态约束, 方舟编译器, ets, 类型系统]
tags: [鸿蒙]
---

# 3. ArkTS 语法 · 戴上安全帽的 TypeScript

## 🎯 学习目标

- 理解 ArkTS 与 TypeScript 的关系：**超集 + 约束**，不是另一门陌生语言
- 速览变量 / 函数 / 接口 / 类 / 泛型的基础写法
- 记住与 TS 的几条关键差异，避免把 TS 坏习惯带进来

---

## 🍔 一句话比喻

> **ArkTS 像"戴上安全帽的 TypeScript"**：工地（语法）还是同一个，
> 但强制系好帽带（静态约束）——换来的是编译期更早报错、
> 以及方舟编译器能做更确定的优化。

---

## 一、ArkTS 是什么

- 基于 **TypeScript** 扩展而来，文件后缀 `.ets`（含 ArkUI 时）或 `.ts`（纯逻辑）
- 在 TS 之上**加了一批约束**，把动态性收窄，让类型在编译期尽量确定
- 目的：更早暴露错误 + 利于 **方舟编译器（ArkCompiler）** 做静态优化

你已会的 TS 大部分可直接迁移；差异是"**更严**"，不是"更怪"。

---

## 二、基础语法速览

```ts
// 变量：显式类型注解
let count: number = 0;
const name: string = '鸿蒙';

// 函数：箭头函数与返回类型
const add = (a: number, b: number): number => a + b;

// 接口与类
interface User {
  name: string;
  age: number;
}
class Greeter {
  private prefix: string = '你好';
  greet(u: User): string {
    return `${this.prefix}, ${u.name}`;
  }
}

// 数组与泛型
let scores: number[] = [90, 85];
let box: Array<string> = ['a', 'b'];
```

---

## 三、与 TS 的关键差异（约束）

| TS 里可以 | ArkTS 里 | 原因 |
|---|---|---|
| `any` / `unknown` 兜底 | **禁用** | 逼你写清类型，编译期确定 |
| 结构类型（形状像就赋值） | **禁用**，需显式 `implements` / 继承关系 | 名义化，关系可静态判定 |
| 对象字面量赋给任意类型 | 字面量须对应**已声明的类 / 接口** | 杜绝"隐式形状" |
| `var` 声明 | **禁用**，用 `let` / `const` | 作用域确定 |
| 运行期随意改对象形状 | 受限（`delete` 等动态操作受限） | 布局可静态化 |

:::tip 以官方清单为准
约束条目会随版本微调，完整清单见官方 [ArkTS 语法约束](https://developer.huawei.com/consumer/cn/doc/harmonyos-guides/programming-language-overview)。
上表是入门最常撞的几条；撞报错时先对照"是不是把 TS 的动态习惯带进来了"。
:::

---

## 四、动手：故意撞一次约束

在 DevEco 里新建一个纯逻辑 `.ts`，写一段"TS 能过、ArkTS 报错"的代码，看编译器怎么拦：

```ts
// 试着把 any 与结构类型带进来，观察 ArkTS 报错
let loose: any = 1;          // 期望：禁用 any
interface Point { x: number }
const p: Point = { x: 1, y: 2 };  // 期望：字面量多余属性 / 结构类型受限
```

把报错读一遍，再改成显式类型与完整接口成员——**体会"安全帽"是在替你提前排雷**。

---

## ✅ 阶段总结

1. ArkTS = TS 超集 + 静态化约束；会 TS 就能快速上手
2. 最常撞的约束：禁 `any`、禁结构类型、字面量须对应声明类型、禁 `var`
3. 约束的目的不是刁难，而是编译期确定性 + 方舟编译器优化

**下一**：[ArkUI 组件与状态 · 鸿蒙版的 React](./04-arkui-state.md)。
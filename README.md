# 豆记 · 咖啡日历

一个围绕“拍照记录 → 自动抠图与标签 → 修正 → 加入月历 → 月度回顾”的移动端交互原型。

## 运行

```bash
npm run dev
```

## 验证

```bash
npm test
npm run build
npm run check:visual
```

真实照片会在浏览器本地调用 `@imgly/background-removal` 抠图；首次运行需要下载模型。标签识别目前是可替换的原型规则层。

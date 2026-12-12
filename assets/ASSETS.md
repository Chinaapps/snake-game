# assets 资源目录

本目录用于存放游戏的静态资源。当前游戏**不依赖任何外部图片或音频文件**：

- `favicon.svg`：站点图标（浏览器标签页图标），已在 `index.html` 中通过
  `<link rel="icon" type="image/svg+xml" href="assets/favicon.svg" />` 引用。
- 蛇身、食物、背景均由 Canvas 实时绘制；音效由 WebAudio API 实时合成。

## 如何添加自定义资源

1. **图片**：把文件（如 `apple.png`、`bg.jpg`）放入本目录，在 `script.js`
   中用 `new Image()` 加载后绘制，或在 `index.html` 中直接引用。
2. **音效**：把 `eat.mp3`、`over.mp3` 等放入本目录，用 `new Audio('assets/eat.mp3')`
   播放；注意 GitHub Pages 以静态文件方式提供，路径使用相对路径 `assets/...`。
3. **字体**：如需自定义字体，可将 `.woff2` 文件放入本目录，并在 `style.css`
   中通过 `@font-face { src: url('assets/xxx.woff2'); }` 引入，避免依赖外部 CDN。

> 部署到 GitHub Pages 时，保持 `assets/` 与 `index.html` 同级即可，
> 无需修改任何路径配置。

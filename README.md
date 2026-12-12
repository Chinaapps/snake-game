# 贪吃蛇 Snake Game

一个纯 HTML / CSS / JavaScript 实现的现代风格贪吃蛇小游戏，无需任何构建工具或外部依赖，打开即玩，可直接部署到 GitHub Pages。

## 🎮 在线试玩

- **立即游玩（GitHub Pages）**：<https://chinaapps.github.io/snake-game/>
- **源码仓库**：<https://github.com/Chinaapps/snake-game>

> 打开链接即可在浏览器中直接游玩，无需安装任何东西；手机端可滑动屏幕或使用虚拟方向键。

## ✨ 功能特性

- **双操控方式**
  - 桌面端：方向键 `↑ ↓ ← →` 或 `W A S D` 移动，`空格` 暂停 / 继续，`Enter` 开始 / 重开，`P` 暂停
  - 移动端：在画布上**滑动手指**转向，或使用屏幕下方的**虚拟方向键**
- **计分系统**：每个食物 +10 分，实时显示当前得分、最高分与速度等级
- **最高分持久化**：使用 `localStorage` 保存，关闭浏览器后依然保留
- **暂停 / 继续**：空格、暂停按钮或遮罩按钮均可；切换浏览器标签页时自动暂停
- **游戏结束判定**：撞墙或撞到自身即结束，显示本局得分与新纪录提示
- **重新开始**：游戏结束后一键再来一局
- **速度递增**：每吃 5 个食物提升一级速度，移动间隔从 160ms 逐步加快到 70ms
- **现代 UI**：液态玻璃质感卡片、渐变背景光斑、蛇身渐变与发光、食物脉动动画，适配手机与桌面
- **音效**：WebAudio 合成的吃食物 / 结束 / 开始音效，可一键静音（偏好本地保存）
- **响应式布局**：画布按视口自适应，触屏设备自动显示虚拟方向键

## 📁 目录结构

```
snake-game/
├── index.html        # 页面结构（画布、计分板、遮罩、虚拟方向键）
├── style.css         # 全部样式（玻璃拟态、响应式、动画）
├── script.js         # 游戏逻辑（状态机、循环、输入、渲染、存储、音效）
├── README.md         # 本说明文件
└── assets/
    ├── favicon.svg   # 站点图标（蛇 + 苹果）
    └── ASSETS.md     # 资源目录说明（如何添加图片 / 音效）
```

## 🚀 本地运行

### 方式一：直接打开（最简单）

双击 `index.html`，用任意现代浏览器（Chrome / Edge / Firefox / Safari）打开即可游玩。

> 说明：游戏不依赖 fetch 或模块加载，`file://` 方式也能正常运行；`localStorage` 在部分浏览器的 `file://` 模式下可能被限制，此时最高分无法保存，使用方式二可避免。

### 方式二：本地静态服务器（推荐）

在项目根目录执行：

```bash
# Python 3（多数系统自带）
python3 -m http.server 8000

# 或 Node.js
npx serve .
```

然后浏览器访问 <http://localhost:8000>。

## 🌐 部署到 GitHub Pages

1. 在 GitHub 新建仓库（例如 `snake-game`），将本目录内容推送到 `main` 分支：

   ```bash
   git init
   git add .
   git commit -m "feat: 贪吃蛇小游戏初版"
   git branch -M main
   git remote add origin https://github.com/<你的用户名>/snake-game.git
   git push -u origin main
   ```

2. 打开仓库页面 → **Settings（设置）** → **Pages**。
3. 在 **Build and deployment → Source** 中选择 `Deploy from a branch`。
4. **Branch** 选择 `main`，目录选择 `/root`，点击 **Save**。
5. 等待 1～2 分钟，页面顶部会显示站点地址，形如：

   ```
   https://<你的用户名>.github.io/snake-game/
   ```

6. 打开该链接即可游玩；之后每次 `git push` 到 `main`，Pages 会自动更新。

> 仓库需为 **Public（公开）** 才能使用免费的 GitHub Pages；私有仓库的 Pages 属于付费功能。

## 🎮 操作说明

| 操作 | 桌面端 | 移动端 |
| --- | --- | --- |
| 移动方向 | 方向键 / WASD | 画布滑动 / 虚拟方向键 |
| 暂停 / 继续 | `空格` 或 `P` | 右上角暂停按钮 / 遮罩按钮 |
| 开始 / 重开 | `Enter` 或 `空格` | 遮罩主按钮 |
| 静音切换 | 右上角喇叭按钮 | 右上角喇叭按钮 |

## 🛠 技术说明

- 画布固定逻辑分辨率 `630 × 630`（21 × 21 格，每格 30px），按 `devicePixelRatio` 高清渲染，CSS 自适应缩放。
- 游戏循环使用 `requestAnimationFrame` + 时间累加器，移动速度与帧率解耦。
- 方向输入使用队列缓存，避免同一帧内快速按键导致 180° 掉头自杀。
- 音效由 WebAudio API 实时合成，无需任何音频文件。
- 无第三方依赖、无构建步骤、无外部网络请求，适合静态托管。

## 📄 许可证

本项目代码可自由使用、修改与分发。

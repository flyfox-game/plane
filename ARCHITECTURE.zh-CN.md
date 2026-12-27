# 苍穹铸翼 · SKYFORGE — 架构设计文档

> 对应代码版本：本仓库当前工作区（未执行 git 提交）。
> 对应说明文档：[README.md](./README.md)（中文）、[README.en.md](./README.en.md)（English）。

## 1. 概述

### 1.1 项目目标

《苍穹铸翼 · SKYFORGE》是一款纯浏览器端、离线可玩的 **3D 舰载空战 + 战机设计游戏**。核心体验链为：

```text
主菜单设计战机（3 机体 × 4 涂装 × 3 难度）
  → 航母甲板弹射滑跑
  → 离舰爬升
  → 穿入云层（白雾视野）
  → 穿出云层，探测雷达点亮
  → 云上 3D 格斗：瞄准 / 锁定 / 机炮 / 一键寻敌并瞄准 / 眼镜蛇机动规避
  → 胜利「空域肃清」/ 要害命中「战机失能」/ 分数归零「分数耗尽」
  → 结算（方向键切换按钮）→ 本地历史统计 / 排行榜 / 本局或生涯海报分享
```

游戏全程不依赖任何第三方库、远程资源、构建工具或后端；`index.html` 双击即可运行，且对 `file://` 协议、无网络环境、桌面键鼠与手机触屏均做了适配。

### 1.2 关键约束与设计取舍

| 约束 | 设计取舍 |
| --- | --- |
| 零依赖、直接双击运行 | 使用原生经典脚本 `<script src="game.js">`（不使用 ES Module，避免 `file://` 模块跨域问题）；所有 JS 源码在构建时合并进单个 IIFE |
| 3D / 4D 格斗表现 | 不引入 Three.js，自研 Canvas 2D 软件 3D 管线；低多边形写实风格 + 程序化贴图（光晕、云团、烟雾） |
| 战机的“设计感”与逼真度 | 三种机体采用现代战斗机布局（单发多用途 / 鸭式三角翼截击 / 双发重型制空），以 10 边机身放样、雷达罩、框架式气泡座舱、进气道、边条翼、分块蒙皮机翼、挂架导弹、单垂尾或双外倾垂尾、12 边尾喷口等细节构建；纯代码生成，无模型文件 |
| 无音频素材仍要全程有音乐与丰富提示音 | 全部由 Web Audio API 实时合成：16 步音序器背景音乐 + 引擎 / 风环境声 + 25 种提示音 |
| 玩法规则严格可验证 | 分数、命中部位权重、segment-sphere 入射点判定、起飞时间线、云密度、敌机数量均为纯函数或显式常量，并有 `window.__SKY__` 调试接口配合端到端测试 |
| 无后端仍要统计与分享历史 | `localStorage` 保存偏好与最多 50 条战绩；分享海报、文案、PNG 下载、剪贴板、系统分享全部在浏览器本地完成 |
| 不主动提交 / 推送 | 开发期不执行任何 `git init` / `git commit` / `git push`，除非用户手工明确要求 |

### 1.3 需求追踪矩阵

| 需求 | 主要实现位置 | 验证方式（`tests/game.test.mjs`） |
| --- | --- | --- |
| 1 白天 / 黑夜模式 | `00-config.js` `THEME_DATA` / `buildPalette`；`40-world.js`；`styles.css` 变量；`10-audio.js` `setTheme` | 子测试 2：按钮 / N 键、`themeMix` 过渡、调色板 / meta / aria / 偏好持久化 |
| 2 无需额外依赖，直接浏览器运行 | `index.html`、`tools/build.mjs`、零 fetch 资源 | 子测试 1 / 16：资源列表、脚本 / 样式表、无外部网络请求、无异常 |
| 3 三档难度，敌机数量不同 | `DIFFICULTIES`（4 / 8 / 12，`maxActive` 2 / 3 / 4）；`Game._spawnEnemy` / `_updateSpawning` | 子测试 3 / 4：配置、开局同屏数、编队、完整波次击落 |
| 4 分数默认 100；要害立即结束；其他 −50 | `START_SCORE`、`NONCRITICAL_DAMAGE`、`PARTS`、`Game.applyPlayerHit` | 子测试 6：单次非致命、两次归零、三处要害逐一验证、先伤后致命、真实敌弹 |
| 5 分数减到 0 结束 | `applyPlayerHit` 中 `depleted = score <= 0 → finishRun('depleted')` | 子测试 6 / 6b |
| 6 击中 / 击落数量独立于分数 | `Game.hits` / `Game.kills` / `_handleEnemyHit`；HUD、记录、海报单列 | 子测试 7：正面与背面靶机、`hits/kills/score` 组合断言 |
| 7 航母起飞 → 入云 → 遇敌 | `INTRO`、`_updateIntro`、`_enterCombat`、`_fillInitialWave`、`world.cloudDensityAtAltitude` | 子测试 5：阶段轨迹、甲板高度、云密度峰值、穿云前无敌机、战斗生成 |
| 8 机头发射炮火 + 发射 / 命中 / 被击中音效 | `mesh.muzzles`（局部 z > 4.3）、`_firePlayerBullet`、`_cueFire` / `_cueHitEnemy` / `_cuePlayerHit` | 子测试 7（炮口局部坐标、`fire` / `hitEnemy` 计数）、子测试 10（真实 RMS 与 `cueCounts`） |
| 9 全程背景音乐 | `AudioEngine._scheduler` / `_scheduleStep` / `setMode` | 子测试 10：菜单 / 起飞 / 格斗 / 暂停 / 结算调度步数递增与 RMS 输出 |
| 10 GitHub 链接 | `index.html` 顶栏 `.github-link` 与页脚；`GITHUB_URL`；海报页脚 | 子测试 1：精确 href、`target`、`rel`、图标、尺寸、页脚链接 |
| 11 统计与分享历史 | `Game.history` / `getHistoryStats` / `getLeaderboard`；`65-share.js`；`UI` 档案与分享弹层 | 子测试 11 / 12 / 13 |
| 12 3D / 4D 视角 + 瞄准 | `20-render.js`、`30-models.js`、`40-world.js`、`Game` 镜头与锁定、准星 / 提前量 / 屏外箭头 / 雷达 | 子测试 1（Canvas 非空与面片 / 精灵统计）、7 / 8 / 8b / 14 |
| 13 中英文设计 / 说明文档 | `README.md`、`README.en.md`、`ARCHITECTURE.zh-CN.md`、`ARCHITECTURE.md` | 子测试 15：文件存在、长度、中英文关键词 |
| 14 不主动提交 / 推送 | 工作流程约定 | 本次未执行任何 git 提交或推送；文档「开发约定」章节显式声明 |
| 追加：探测系统与敌机引导 | `UI._updateRadar`、`Game._updateLockAndOverlays` 屏外引导箭头、`World` 雷达待机状态 | 子测试 5（阶段雷达文案）、8（雷达像素、方位 / 转向 / 高度文字、引导目标） |
| 追加：一键自动寻找并将炮头指向敌机 | `Game.setFindAssist` / `toggleFindAssist` / `_readSteer` 寻敌分支；HUD `#findBtn`、`F` 键、`findAssist` 事件 | 子测试 8：真实 `F`、自动转向并锁定、寻敌开火击落、方向键 / 按钮取消、背后目标掉头 |
| 追加：眼镜蛇机动规避锁定 | `Game.triggerCobra` / `_updateCobra`；敌机开火与敌弹更新分支；`_cueCobra`；HUD `#cobraBtn`、触屏 `#touchCobra`、`C` 键 | 子测试 8b：清弹、断点射、机头上仰 / 减速、无伤、恢复、冷却、按钮触发 |
| 追加：分数耗尽弹层底部按钮方向键切换 | `UI._navDialogButtons` / `_markBtnFocus` / `_clearBtnFocus`、`_syncState` 暂停聚焦、`_onKeyDown` 方向键分支、`.btn.is-focus` | 子测试 6b：循环、反向、描边、Enter 激活分享 / 重开、暂停弹层同样支持 |

## 2. 总体架构

### 2.1 分层视图

```text
┌──────────────────────────────────────────────────────────────────────────────┐
│ 表现层  index.html + styles.css + 70-ui.js (UI)                              │
│  顶栏 / 主菜单机库 / HUD（分数·独立统计·阶段·敌机·飞行参数·雷达·瞄准·眼镜蛇）      │
│  准星 DOM / 浮动文字 / 告警 / 暂停 / 结算 / 航迹档案 / 分享弹层 / Toast         │
└───────────────▲───────────────────────────────────────────────┬──────────────┘
                │ 事件 emit(evt)                                │ 输入写入 API
┌───────────────┴───────────────────────────────────────────────▼──────────────┐
│ 玩法层  60-game.js (Game)                                                     │
│  状态机 / 起飞时间线 / 玩家飞行模型 / 瞄准锁定 / 机炮 / 敌机 AI / 波次生成       │
│  部位判定与计分 / 寻敌引导 / 眼镜蛇机动 / 镜头 / 实体提交 / 历史记录            │
└───────┬────────────────────┬──────────────────────┬──────────────────────────┘
        │                    │                      │
┌───────▼─────────┐ ┌────────▼─────────┐ ┌──────────▼───────────┐ ┌─────────────┐
│ 世界 40-world.js │ │ 特效 50-effects  │ │ 音频 10-audio.js      │ │ 65-share.js │
│ 天空/海面/云团   │ │ 粒子/爆炸/涡流   │ │ 配乐/环境/提示音      │ │ 文案/海报   │
│ 航母/尾流/灯光   │ │                  │ │                      │ │             │
└───────┬─────────┘ └────────┬─────────┘ └──────────────────────┘ └─────────────┘
        │                    │
┌───────▼────────────────────▼──────────────────────────────────────────────────┐
│ 渲染层 20-render.js (Renderer3D) + 30-models.js + 00-config.js 纯函数          │
│  坐标基 / 透视投影 / 近平面裁剪 / 背面剔除 / 光照 / 距离雾 / 深度排序 / 贴图缓存   │
│  程序化网格：三机型、两敌机、起落架、航母                                      │
└───────────────────────────────────────────────────────────────────────────────┘
```

所有源码最终被拼接进同一个 IIFE（`game.js`），因此各文件中的顶层 `const` / `function` / `class` 在同一作用域内按编号顺序可见；不存在模块导入导出。

### 2.2 每帧运行时序

`80-main.js` 的 `requestAnimationFrame` 循环：

```text
frame(now):
  dt = clamp(now - last, 1/60 下限, 0.1 上限)          // 防止切后台恢复时物理跳变
  t0 = performance.now()
  1. game.frame(dt)
       menu     : world.update / effects.update / updateCamera(menu 展示台) / ambient
       paused   : world.update / updateCamera(保持) / ambient
       gameover : world.update / effects.update / updateGameOver(胜利跟拍或坠毁环绕) / ambient
       playing  :
         elapsed += dt
         phase != combat:
           introTime += dt; _updateIntro(dt)
           introTime >= 4.15 → _enterCombat()（生成首批敌机、切音乐、发告警）
         phase == combat:
           _updatePlayerControl(dt)       // 冷却计时 → 眼镜蛇 or 寻敌 / 手动转向 → 开火
           _updatePlayerBullets(dt)       // 扫掠求交、部位判定、命中 / 击落、音效、特效
           _updateEnemies(dt)             // AI 转向、移动、点射调度、受创冒烟
           _updateEnemyBullets(dt)        // 眼镜蛇清弹；扫掠命中本机 → applyPlayerHit
           _updateSpawning(dt)            // 补充敌机
           _checkVictory()
           （任意一步可能把 state 切到 gameover，后续战斗步骤跳过）
         cloudDensity 计算 / world.update / effects.update / updateCamera / ambient
  2. game.render(dt)
       renderer.beginFrame(cam + 光照 / 雾环境)
       world.renderBackdrop(renderer)     // 天空、星、日月、海面
       world.collect(renderer, game)      // 云团、航母、标线贴花、停放舰载机、灯光、尾流
       _submitEntities(renderer)          // 本机、敌机、尾焰、航行灯、子弹
       effects.render(renderer)
       renderer.flush()                   // 统一深度排序绘制
       _updateLockAndOverlays(renderer)   // 锁定、提前量、屏外箭头、瞄准点
       cloudDensity > 0 → _renderCloudVeil()  // 穿云白雾
  3. ui.update(dt)
       _syncState() / 准星 / 告警 / HUD / 探测雷达 / 眼镜蛇按钮
  4. 记录 FPS 与 frame 耗时
```

### 2.3 模块职责

| 文件 | 职责 | 对外主要符号 |
| --- | --- | --- |
| `src/00-config.js` | 全局常量、机型 / 涂装 / 难度 / 部位、色板、容器、几何数学、纯函数 | `GITHUB_URL`、`INTRO`、`ARENA`、`GAMEPLAY`、`DIFFICULTIES`、`AIRFRAMES`、`LIVERIES`、`PARTS`、`PLAYER_HIT_TABLES`、`classifyEnemyHit`、`rollWeightedPart`、`segmentSphere`、`makeBasis`、`localToWorld`、`worldToLocal`、`buildPalette`、`cloudDensityAtAltitude`、`compareRecords`、`resultMeta`、`mulberry32` |
| `src/10-audio.js` | Web Audio 图、音序器、环境声、全部提示音、调试状态 | `AudioEngine`、`AUDIO_BPM`、`DAY_CHORDS`、`NIGHT_CHORDS` |
| `src/20-render.js` | 软件 3D 渲染器 | `Renderer3D`、`NEAR_PLANE` |
| `src/30-models.js` | 程序化模型与缓存 | `addHull`、`addPlate`、`addFin`、`addWingSurface`、`addIntake`、`addMissile`、`buildFalcon`、`buildArrow`、`buildTitan`、`buildEnemyVulture`、`buildEnemyShrike`、`buildGearMesh`、`buildCarrierMesh`、`getPlayerMesh`、`getEnemyMesh`、`getModels` |
| `src/40-world.js` | 天空 / 海面直接绘制、云团、航母、尾流、昼夜插值 | `World` |
| `src/50-effects.js` | 粒子池与爆炸合成 | `Effects` |
| `src/60-game.js` | 游戏核心 | `Game`、`makeLookAtCamera` |
| `src/65-share.js` | 分享文案与海报 | `buildShareText`、`renderShareCard`、`SHARE_CARD`、`SHARE_FONT_CN`、`SHARE_FONT_NUM` |
| `src/70-ui.js` | 界面层 | `UI`、`escHtml`、`PHASE_LABELS` |
| `src/80-main.js` | 启动、主循环、`window.__SKY__` | — |

### 2.4 源码合并与交付产物

`tools/build.mjs`：

1. 读取 `src/` 下匹配 `/^\d+-.*\.js$/` 的文件，按字典序排序：`00 → 10 → 20 → 30 → 40 → 50 → 60 → 65 → 70 → 80`。
2. 生成：`banner + (function () { 'use strict'; ...parts })();` 写入 `game.js`。
3. 读取 `src/styles.css`，将 5 个字体占位符替换为 `data:font/woff2;base64,…`，加注释头写入 `styles.css`。
4. 运行时页面只加载 `styles.css` 与 `game.js`，无其它脚本 / 样式 / 资源；`index.html` 的内联脚本仅用于首屏前读取 `skyforge-prefs-v1` 恢复黑夜主题，防止闪烁。

### 2.5 坐标、单位与时间约定

- 世界坐标：`+X` 向右、`+Y` 向上、`+Z` 向前（飞机机头方向）。
- 飞机局部坐标：`+X` 右翼、`+Y` 座舱上方、`+Z` 机头；`makeBasis(pos, yaw, pitch, roll)` 返回 `{pos, right, up, forward}`。
  - `forward = (sin yaw · cos pitch, sin pitch, cos yaw · cos pitch)`
  - 未滚转基：`right0 = (cos yaw, 0, −sin yaw)`，`up0 = forward × right0`
  - 滚转：`right = right0·cos r − up0·sin r`，`up = up0·cos r + right0·sin r`（正滚转 = 右翼下压）。
- 速度单位：世界单位 / 秒。HUD 空速显示 `round(speed × 18)` km/h（56 → 1008 km/h）；高度显示 `round(y × 10)` m（212 → 2120 m）；航向显示偏航角 0–359°。
- 时间：`dt` 秒；起飞时间线常量 `rollEnd 1.8`、`climbEnd 4.6`、`cloudStart 2.72`、`cloudEnd 4.12`、`combatStart 4.15`。
- 特殊量程：相机近平面 0.55；雷达量程 260；云层带 70–168；战区中心 `(0, 212, 430)`，软边界 330、硬边界 520，高度 176–366。

## 3. 配置与数值系统（`src/00-config.js`）

### 3.1 核心常量

| 常量 | 值 | 说明 |
| --- | --- | --- |
| `START_SCORE` | 100 | 每局本机初始分数 |
| `NONCRITICAL_DAMAGE` | 50 | 非致命部位命中扣分 |
| `GITHUB_URL` / `SITE_URL` | `https://github.com/flyfox-game/plane` | 页面链接、分享文案与海报页脚 |
| `SHARE_CARD` | 1080 × 1440 | 分享海报尺寸 |
| `STORAGE_KEYS.prefs` / `.history` | `skyforge-prefs-v1` / `skyforge-history-v1` | 本地存储键 |
| `MAX_HISTORY` | 50 | 本地历史最大条数 |
| `GAMEPLAY` | `bulletSpeed 340`、`playerBulletLife 1.5`、`enemyBulletLife 2.4`、`enemyRadius 4.7`、`enemyVisualScale 1.28`、`lockRadius 78`、`lockRadiusMin 46` | 战斗手感常量 |
| `ARENA` | `cx 0, cy 212, cz 430, radius 330, hardRadius 520, minAlt 176, maxAlt 366, minPitch -0.70, maxPitch 0.72` | 格斗空域 |
| `INTRO` | 见 §3.5 | 航母 → 云层 → 格斗时间线 |

### 3.2 三档难度

| 字段 | 简单 `easy` | 中等 `medium` | 复杂 `complex` |
| --- | --- | --- | --- |
| `enemies`（敌机总数） | 4 | 8 | 12 |
| `maxActive`（同屏上限） | 2 | 3 | 4 |
| `enemySpeed` | 29 | 33 | 36 |
| `enemyTurn` / `enemyPitch` | 0.80 / 0.66 | 0.96 / 0.80 | 1.12 / 0.92 |
| `fireMin`–`fireMax` | 2.6–3.6 s | 2.2–3.05 s | 1.85–2.65 s |
| `burst`（每轮点射发数） | 2 | 2 | 2 |
| `spread`（垂直射向平面的散布半径 rad） | 0.145 | 0.125 | 0.125 |
| `bulletSpeed` | 178 | 190 | 202 |
| `spawnDelay`（补充间隔） | 1.70 s | 1.40 s | 1.00 s |
| `enemyHp` | 2 | 2 | 2 |

生成位置（`_spawnEnemy`）：

```text
slot      = spawnedIndex mod maxActive
spacing   = maxActive >= 4 ? 43 : 48
fwdD      = 108 + slot × 7 + rng × 30                // 玩家前方 108–169 单位
lat       = (slot − (maxActive−1)/2) × spacing + (rng×2−1) × 12
yLift     = [5, −8, 2, 11] [slot] + (rng×2−1) × 4
初始朝向   = atan2(player − pos) + (rng×2−1) × 0.2
首次开火   = 2.0 + slot × 0.62 + rng × 0.85 秒（错峰）
```

全局点射冷却 `enemyBurstCooldown`：每次发起新点射后 0.52 秒内其它敌机不能同时起手（眼镜蛇机动触发时提升到至少 1.65 秒）。敌机每发子弹的误差方向在一个与射向垂直的平面上均匀取半径 `spread × sqrt(rng) × 1.12` 的随机偏转；提前量按 `tLead = dist / bulletSpeed`、目标位置 `player.pos + player.vel × tLead × 0.88` 计算。

### 3.3 飞机设计与涂装

| 字段 | 隼式 `falcon` | 箭式 `arrow` | 雷式 `titan` |
| --- | --- | --- | --- |
| 定位 / 代号 | 均衡多面手 `F-01` | 轻型截击机 `A-02` | 重型炮艇机 `T-03` |
| `speed` | 56 | 59.5 | 53 |
| `agility` | 1.00 | 1.16 | 0.88 |
| `fireInterval` | 0.125 s | 0.115 s | 0.105 s |
| `hitRadius`（被敌弹命中半径） | 4.5 | 4.2 | 5.0 |
| `scale`（镜头距离倍率） | 1.0 | 0.94 | 1.07 |
| 设计参数刻度（速度 / 机动 / 射速） | 78 / 76 / 74 | 86 / 95 / 82 | 68 / 60 / 92 |

- 转向控制：`targetYawRate = sx × 1.12 × agility`，`targetPitchRate = −sy × 0.94 × agility`，其中 `sx/sy` 是经死区（0.06）处理后的归一化准星偏移；角速度以 `1 − exp(−9 dt)` 平滑，滚转目标 `clamp(sx × 0.82 + yawRate × 0.16, ±1.02)` 以 `1 − exp(−7.5 dt)` 跟随。
- 四种涂装（`LIVERIES`）：`azure 海隼蓝`、`crimson 赤焰红`、`aurora 极光青`、`obsidian 曜石黑`，各自提供 `primary / secondary / accent / canopy / dark / metal / trim` 七个颜色，用于网格、航行灯、界面与海报（海报使用主题色而非涂装色）。

### 3.4 部位、命中分类与权重

- 七个部位：`pilot 飞行员`、`cockpit 座舱`、`fuel 燃油系统`（`critical: true`）；`wing 机翼`、`engine 引擎`、`tail 尾翼`、`fuselage 机身`（`critical: false`）。
- 敌机局部命中分类 `classifyEnemyHit(local)`（`ax = |x|`）：

```text
ax > 1.45                               → wing
lz < −2.55                              → tail
lz > 2.25                               → cockpit
ly > 1.0 且 lz > −0.4                   → pilot
lz < −1.15 且 ly < 0.9：ax > 0.72 ? engine : fuel
ly < −1.25 且 |lz| < 1.6                → fuel
其余                                     → fuselage
```

- 本机被命中时按 `PLAYER_HIT_TABLES[difficulty]` 用 `rollWeightedPart` 抽取（权重见 README 表），各难度权重之和为 1（简单致命 14%、中等 18%、复杂 22%）。
- `segmentSphere(prev, next, center, radius)` 解二次方程取 **首次接触球面的入射点**：起点在球内时 `t = 0`；否则取 `t = (−b − sqrt(disc)) / 2a`，要求 `0 ≤ t ≤ 1`。这保证高速弹丸不会因帧步长穿入球心而误判部位（否则正面命中会被算成机身而不是座舱）。

### 3.5 起飞时间线与云层

```js
const INTRO = {
  rollEnd: 1.8, climbEnd: 4.6, cloudStart: 2.72, cloudEnd: 4.12, combatStart: 4.15,
  deckY: 9.2, startY: 10.8, startX: -1.4, rollZ0: -34, rollZ1: 30, combatAlt: 212, speed: 55,
};
```

- 甲板阶段（`t < rollEnd`）：`u = t / 1.8`；`z = −34 + 64·u^1.7`；`x = −1.4·(1 − smootherstep(u))`；最后 0.34 秒抬头 0.09 rad 并抬升 0.32；`speed = 18 + 44u`（用于仪表与音效，位置由公式驱动）；`showGear = true`。
- 爬升阶段（`t ≥ rollEnd`）：`u = (t − 1.8) / (4.6 − 1.8)`，`s = smootherstep(u)`；`y = lerp(11.12, 212, s)`；`z = 30 + 55·(t − 1.8)`；俯仰角由高度对时间导数 `vy` 得出：`pitch = atan2(vy, 55) × 0.82`，并在 `u > 0.84` 后平滑回零；`showGear = t < 2.22`。
- 阶段标签：`t < 2.72` 为 `climb`，`2.72 ≤ t < combatStart` 为 `clouds`；`frame()` 在 `introTime ≥ 4.15` 时调用 `_enterCombat()`。
- 云密度 `cloudDensityAtAltitude(y) = smoothstep(70, 104, y) × (1 − smoothstep(136, 168, y))`；渲染器用 `density = clamp01(game.cloudDensity)` 同时控制：
  - 雾参数：`fogStart = lerp(250, 5, density)`、`fogEnd = lerp(1050×nightMul, 125, density)`、`fogColor = mix(fog, cloudBlank, density × 1.05)`；
  - 云幕：`rgba(cloudBlank, density × 0.9)` + 6 团漂移亮云絮；`density > 0.012` 时叠加。

### 3.6 昼夜色板

`THEME_DATA.day` 与 `.night` 各自包含：天空三段（`skyTop / skyMid / skyHorizon`）、日 / 月（`sunCore / sunGlow / sunAlpha / moonAlpha / sunDir / moonDir`）、海面（`seaFar / seaMid / seaNear / seaGlint`）、云（`cloudLit / cloudShade / cloudBlank / cloudOpacity`）、雾 / 霾（`fog / haze`）、光照（`ambient / hemiSky / hemiGround / lightColor / lightDir`）、星空透明度 `starAlpha`、尾焰（`plume / plumeCore`）与曳光（`tracer / enemyTracer`）。`buildPalette(mix)` 对数组逐通道线性插值、对标量线性插值，并把光照 / 太阳 / 月亮方向归一化为 `v3`。`World.update` 以 `1 / 0.85` 每秒的速率逼近 `targetMix`。

## 4. 游戏循环与状态机（`src/60-game.js`）

### 4.1 状态机与子状态

```text
                 ┌────────── toMenu ──────────┐
                 ▼                            │
  ┌──────┐ startRun  ┌────────────────────┐ pause  ┌────────┐
  │ menu │──────────▶│ playing            │───────▶│ paused │
  └──────┘           │  phase: carrier    │◀───────│        │
     ▲               │  → climb → clouds  │ resume └────────┘
     │               │  → combat          │
     │               └─────────┬──────────┘
     │                         │ finishRun('victory' | 'critical' | 'depleted')
     │               ┌─────────▼──────────┐
     └─── toMenu ────│ gameover           │── startRun / restart ──▶ playing
                     └────────────────────┘
```

- `playing` 内的叠加子状态：
  - `findAssist = { active, targetId, targetName, savedMouseNx, savedMouseNy }`（一键寻敌引导）；
  - `cobra = { active, t, duration 1.45, cooldown 0…5.0, cooldownMax 5.0, startPitch, startYaw, startRoll, baseSpeed, dir, vaporTimer }`；
  - `input = { nx, ny, mouseNx, mouseNy, usingKeys, keys, mouseDown, keyFire, touchFire, debugFire, findActive }`。
- 调试 / 测试还使用 `debugFreezeSpawns`、`debugNoEnemyFire` 两个默认关闭的标志。

### 4.2 输入抽象与界面写入接口

| 方法 | 调用者 | 作用 |
| --- | --- | --- |
| `setAimNorm(nx, ny)` | 鼠标 / 触屏 pointermove | 写入 `mouseNx / mouseNy ∈ [−1, 1]` |
| `setKey(code, down)` | 方向键 / WASD | 增删 `input.keys` |
| `setMouseFire / setKeyFire / setTouchFire / setDebugFire` | 左键 / 空格 / 触屏开火 / 测试 | 分别控制开火保持状态，`_isFireHeld()` 取或 |
| `setFindAssist(on)` / `toggleFindAssist()` | `F` 键、HUD 按钮、调试 | 一键寻敌开关与状态事件 |
| `triggerCobra()` | `C` 键、HUD / 触屏按钮、调试 | 触发眼镜蛇机动，成功返回 `true` |
| `pause / resume / togglePause / toMenu / startRun` | UI 与调试 | 状态切换并发出事件 |

`_readSteer()` 的顺序：若 `findAssist.active` 且仍处于格斗 → 由寻敌算法直接写入 `nx/ny` 并返回；否则按方向键（归一化到 0.8）或鼠标偏移写入 `nx/ny`。鼠标瞄准坐标映射：`nx = clamp((clientX − cx) / (w × 0.42), −1, 1)`，`ny` 同理；准星屏幕位置 `sx = W/2 + nx × W × 0.42`。

### 4.3 起飞流程实现（`startRun → _updateIntro → _enterCombat`）

- `startRun()`：读取当前 `difficulty` 与 `design`，重置分数 / 命中 / 击落 / 发射、时间、弹匣、敌机、生成计数、`cobra`、`findAssist`、HUD 相关标志；玩家重置到甲板起点并放下起落架；按 `Date.now() ^ 0x51f15e3d` 生成随机种子；播放 `start` 与 `takeoff` 音效；切换 `audio.setMode('intro')`；发出 `runStart`、`phase carrier` 与告警；立即 `updateCamera(0)`。
- `_updateIntro(dt)` 按 §3.5 计算位置 / 姿态 / 速度并更新 `player.basis` / `player.vel`，在跨过 `climb`、`clouds` 时发出阶段事件、告警与 `cloud` 音效。
- `_enterCombat()`：把玩家放到 `(0, 212, 30 + 55×(4.15−1.8)) = (0, 212, 159.25)`，速度设为当前机体速度，清零鼠标偏移；`phase = 'combat'`，`combatTime = 0`，`enemyBurstCooldown = 0.8`，`spawnTimer = diff.spawnDelay`；未冻结生成时调用 `_fillInitialWave()` 立即生成 `maxActive` 架敌机；切换 `audio.setMode('combat')`、播放 `radio` 音效；发出 `phase combat` 与「穿出云层 · 探测到 N 个敌机信号 · 跟随雷达引导接敌」告警。

### 4.4 本机飞行与瞄准

`_updatePlayerControl(dt)`：

1. 递减 `cobra.cooldown`；若 `cobra.active` → 调用 `_updateCobra(dt)` 并返回（无视手动 / 寻敌输入、不开火、不更新寻敌）。
2. `_readSteer()` → `sx = deadzone(nx, 0.06)`、`sy = deadzone(ny, 0.06)`。
3. 平滑偏航 / 俯仰角速度并积分：`yaw = wrap(yaw + yawRate·dt)`、`pitch += pitchRate·dt`。
4. 水平软边界：`rad > 330` 时按 `smoothstep(330, 520, rad)` 比例朝战区中心偏航。
5. 高度软边界：低于 `minAlt + 22 = 198` 时抬头，高于 `maxAlt − 22 = 344` 时低头；俯仰限幅 `[−0.70, 0.72]`。
6. 滚转平滑跟随 `targetRoll`；沿机头前向积分位置；高度硬限幅 `[174, 370]`；水平硬边界 `520 + 36` 拉回。
7. 更新 `basis` 与 `vel`；`thrust = 0.95 + 0.12|sx|`。
8. 递减 `fireCooldown`；若 `_isFireHeld()` 且冷却为 0 → `_firePlayerBullet()` 并重置冷却为 `fireInterval`。

**瞄准射线与子弹汇聚（`_computeAimRay` / `_firePlayerBullet`）**：

```text
focal = (H/2) / tan(cam.fov/2)
rayDir_cam = normalize( (reticleX − W/2)/focal, −(reticleY − H/2)/focal, 1 )
rayDir_world = camRight·x + camUp·y + camForward·z
depth = 170（默认）
若 lockedEnemy 存活：depth = dot(enemy.pos − cam.pos, camForward) / max(0.2, dot(rayDir, camForward))，限定 18…460
aimPoint = cam.pos + rayDir_world × depth
muzzle = mesh.muzzles[muzzleIndex++ % 2] 经 player.basis 变换到世界（机头两侧炮口）
bullet.vel = normalize(aimPoint − muzzle) × 340
```

- 这一收敛方式使「准星压在敌机身上」时子弹从机头炮口出发恰好穿过目标所在深度，同时消除追尾镜头高度与炮口偏移造成的视差；未锁定时在 170 单位处理想汇聚。
- 锁定检测（`_updateLockAndOverlays`，在渲染排序之后）：对每架存活敌机投影到屏幕，`screenR = 4.7 × scale`，阈值 `clamp(screenR × 1.75 + 20, 46, 118)`，取距准星最近且小于阈值的敌机为 `lockedEnemy`；目标变化时播放 `lockOn` 提示音。`lockInfo` 包含 `id / name / callsignZh / callsignEn / distance / screen / screenR / threshold / leadScreen / screenDist / leadDist`。
- 提前量：`t = dist / 340` 迭代两次 `t = |enemy.pos + enemy.vel·t − player.pos| / 340`，`leadPos = enemy.pos + enemy.vel·t`，投影为 `leadScreen`。
- 屏幕叠加层：锁定角框（脉冲缩放）、提前量菱形 `◆` 与 `LEAD` 标签、点状连线；未锁定时最近敌机 / 已锁定目标之外的屏外敌机被投影到以屏幕中心为心的椭圆边缘绘制方向箭头，未锁定时的最近敌机使用主题高亮色放大箭头并标注「引导 xxx m」。

### 4.5 玩家子弹、敌机命中与统计

`_updatePlayerBullets(dt)` 对每发子弹记录 `prev`，推进 `pos += vel·dt`，`life −= dt`；对每架存活敌机调用 `segmentSphere(prev, pos, enemy.pos, 4.7)`。命中后调用 `_handleEnemyHit(e, hit.point)`：

```text
local   = worldToLocal(e.basis, hit.point)
partKey = classifyEnemyHit(local)
critical= PARTS[partKey].critical
hits += 1
e.hp -= 1
killed  = critical || e.hp <= 0
effects.hitSpark(point, critical)
audio.sfx('hitEnemy', { killed, critical, part: partKey })
emit 'hitEnemy'
if killed:
  e.alive = false; kills += 1
  effects.explosion(e.pos, 1.08, palette)
  hitFlash = critical ? 0.16 : 0.12
  从 enemies 移除；若为锁定目标则清空锁定；spawnTimer = min(spawnTimer, 0.6)
  emit 'killEnemy'
else:
  冒烟（hp < maxHp 时每 0.12s 从尾喷口附近生成烟团）
  emit 'damageEnemy'
```

- UI 收到 `hitEnemy` 后在碰撞点的屏幕投影位置弹出浮动文字（命中 / 要害 / 击落），触发 `hitFlash`，HUD 命中 / 击落由事件同步立即更新。
- `hits` / `kills` 与 `score` 完全独立：`_handleEnemyHit` 不读写 `this.score`。

### 4.6 敌机 AI 与波次生成

`_updateEnemies(dt)` 对每架非 dummy 敌机：

1. 目标预测点 `predicted = player.pos + player.vel × clamp(dist / bulletSpeed, 0, 0.85) × 0.62`；期望方向 = 指向预测点。
2. `dist < 44` 时脱离：远离向量 0.65 + 侧向切向向量 `orbitDir × 0.95`；否则叠加侧向正弦规避 `weave = sin(combatTime × 1.15 + phase) × (dist < 120 ? 0.14 : 0.26) × orbitDir`。
3. 高度约束：低于 190 抬头、高于 305 低头；离战区中心超过 420 时向中心加权；归一化后求目标偏航 / 俯仰（俯仰限幅 ±0.74）。
4. 以 `turnRate × dt` 为最大步长转向偏航 / 俯仰（俯仰步长 ×0.78），滚转目标 `clamp(dyaw × 1.9 + 0.12 sin(...), ±0.95)` 平滑跟随；沿前向以 `speed` 移动，高度限幅 181–325。
5. 点射调度：
   - `cobraNow = cobra.active`；若正在眼镜蛇机动，不推进点射、不计入被锁定警告、不发起新点射；
   - `burstLeft > 0`：每 0.118 秒发射一发 `_fireEnemyBullet`；
   - `fireTimer ≤ 0` 且 `!cobraNow && !debugNoEnemyFire` 且 `burstLeft == 0`、`enemyBurstCooldown ≤ 0`、`42 < dist < 330`、`facing > 0.962` → 开始 `diff.burst` 发点射，重设 `fireTimer = lerp(fireMin, fireMax, rng) × (0.88 + 0.24 rng)`，`enemyBurstCooldown = 0.52`；
   - 任何敌机 `fireTimer < 0.5 && facing > 0.955 && dist < 285` 时 `incoming = true`，全局每 0.74 秒播放一次 `warning` 告警音，UI 显示红色警示条。
6. 受损（`hp < maxHp`）时每 0.12 秒生成尾烟。
7. dummy 敌机（测试用 `debugAddTarget`）静止不动且不参与开火。

`_spawnEnemy()` 使用 §3.2 的槽位公式、呼号表 `CALLSIGNS`（秃鹫、赤隼、夜枭……最多 12 个），设置 `variant = idx % 2`（秃鹫 / 伯劳）、`orbitDir = idx % 2 ? −1 : 1`、`speed = enemySpeed × (0.92 + 0.16 rng)`、`turnRate = enemyTurn × (0.9 + 0.2 rng)`、`fireTimer` 错峰。`_fillInitialWave()` 在进入格斗时连续生成 `maxActive` 架；`_updateSpawning(dt)` 在 `enemies.length < maxActive && spawnedCount < enemiesTotal` 时按 `spawnTimer` 补充，击落敌机后 `spawnTimer` 被压到 0.6 秒以内。

`_fireEnemyBullet(e, diff)`：从敌机放大 1.28 倍后的机头炮口 `localToWorld(e.basis, mz × 1.28)` 生成；目标点 `player.pos + player.vel × tLead × 0.88`；在垂直射向平面内取随机偏转 `spread × sqrt(rng) × 1.12`；子弹速度 `diff.bulletSpeed`，寿命 2.4 秒，音效 `enemyFire` 按相对横向位置声像。

### 4.7 敌弹碰撞与本机受创（`_updateEnemyBullets` / `applyPlayerHit`）

- `_updateEnemyBullets(dt)`：若 `cobra.active`，直接清空 `enemyBullets` 并返回；否则逐发推进并调用 `segmentSphere(b.prev, b.pos, player.pos, airframe.hitRadius)`。命中时移除子弹、弹出叠加层位置并调用 `applyPlayerHit(b.forcedPart || null, hit.point)`。
- `applyPlayerHit(partKey, worldPoint)`（仅 `state === 'playing' && phase === 'combat'` 生效）：

```text
key      = 合法指定部位 || rollWeightedPart(PLAYER_HIT_TABLES[difficulty], rng)
critical = PARTS[key].critical
lastHitPart = key
若 critical:
  effects.hitSpark(pos, true)
  audio.sfx('playerHit', { critical: true, depleted: false, part: key })
  emit 'playerHit'
  emit 'alert'（要害命中：xxx 被击中 · 任务立即终止）
  finishRun('critical', key)                     // 分数不变
  返回 { critical: true, gameOver: true, result: 'critical' }
否则:
  score = max(0, score − 50)
  depleted = score <= 0
  effects.hitSpark(pos, false)
  audio.sfx('playerHit', { critical: false, depleted, part: key })
  emit 'playerHit' → UI 触发红屏、分数弹跳、同步 HUD
  emit 'scoreDelta' { delta: −50, score }
  若 depleted:
    emit 'alert'（…分数归零，任务终止）
    finishRun('depleted', key)
    返回 { critical: false, depleted: true, gameOver: true, result: 'depleted' }
  emit 'alert'（xxx 中弹 · 分数 −50（剩余 50））
  返回 { critical: false, depleted: false, gameOver: false }
```

- 因此：分数只可能取 100 / 50 / 0；致命命中不改分；任何一次非致命命中后分数为 50，再受一次非致命命中即 0 并结束。

### 4.8 眼镜蛇机动（`triggerCobra` / `_updateCobra`）

- 触发条件：`state === 'playing' && phase === 'combat' && !cobra.active && cobra.cooldown <= 0`。成功时：
  1. 若 `findAssist.active` 先 `setFindAssist(false)`（恢复鼠标偏移、发出 `findAssist false` 事件）。
  2. 记录 `startPitch / startYaw / startRoll / baseSpeed`，`dir = normalize(player.vel)`，`cooldown = 5.0`，`t = 0`。
  3. 遍历敌机：跳过 dummy；`burstLeft > 0` 计入 `broken` 并清零 `burstLeft / burstTimer`，`fireTimer = max(fireTimer, 1.75 + rng × 0.75)`。
  4. `broken += enemyBullets.length`；清空 `enemyBullets`；`enemyBurstCooldown = max(enemyBurstCooldown, 1.65)`；`incomingFiring = false`；`warnBeepTimer = 0.35`；`fireCooldown = max(fireCooldown, duration × 0.9)`。
  5. `audio.sfx('cobra', { broken })`；`emit 'cobra' { phase: 'start', broken, cooldown }`。
- 机动期间每帧 `_updateCobra(dt)`（`u = t / duration`，`duration = 1.45`）：

| 段 | `u` 范围 | 俯仰系数 `k` | 速度系数 `sk` |
| --- | --- | --- | --- |
| 拉起 | 0 – 0.26 | `smootherstep(u / 0.26)` | `1 − 0.68 × smootherstep(u / 0.42)`（持续到 0.42） |
| 保持 | 0.26 – 0.62 | 1 | 0.32（0.42 – 0.72） |
| 改出 | 0.62 – 1.0 | `1 − smootherstep((u − 0.62) / 0.38)` | `0.32 + 0.68 × smootherstep((u − 0.72) / 0.28)` |

```text
peak    = clamp(max(0.98, startPitch + 0.92), 0, 1.03)
pitch   = startPitch + (peak − startPitch) × k
yaw     = startYaw
roll    = startRoll × (1 − k) + sin(u × 3π) × 0.16 × k
speed   = baseSpeed × sk
pos    += dir × speed × dt                     // 沿触发动量方向滑行，而非机头方向
vel     = dir × speed
每 0.05s 在左右翼尖生成白色涡流烟团（effects.smokePuff）
u ≥ 1 时：active = false，恢复到 startPitch / startYaw / startRoll × 0.6 / baseSpeed，
          basis 与 vel 按机头重建，emit 'cobra' { phase: 'end' }
```

- 敌机侧防护：`_updateEnemies` 中 `cobraNow` 阻止推进点射、发起新点射、触发 `incoming`；`_updateEnemyBullets` 在 `cobra.active` 时清空在途弹并直接返回；因此整个 1.45 秒窗口内本机不会受到敌弹伤害。
- 交互：UI 在 `cobra` 事件与每帧 `_updateCobraControls` 中切换按钮文案 —— 就绪「眼镜蛇机动」/ 机动中「机动中 x.xs」/ 冷却「冷却 x.xs」；雷达文案在机动中切换为「眼镜蛇机动 x.xs / 规避中 · 敌方锁定已中断」；准星在机动期间隐藏；结束后提示「眼镜蛇机动完成 · 改出后可继续开火」。
- 暂停时 `playing → paused`，`frame` 不再推进战斗逻辑，因此机动与冷却都会冻结；`finishRun` / `toMenu` / `startRun` 会清理 `cobra` 状态。

### 4.9 一键寻敌并瞄准（`setFindAssist` / `toggleFindAssist` / `_readSteer`）

- `setFindAssist(true)`：仅在格斗阶段且有存活敌机时生效；保存 `savedMouseNx / savedMouseNy`；若存在存活且仍在敌机列表中的 `lockedEnemy` 则预选其 `id / name`，否则留空由 `_readSteer` 选取最近目标；`audio.sfx('lockOn')`；`emit 'findAssist' { active: true }`。
- `setFindAssist(false)`：清理目标、`input.findActive = false`、恢复保存的鼠标偏移（未保存则 0,0）、`emit 'findAssist' { active: false }`。
- `_readSteer()` 寻敌分支：

```text
target = 当前 targetId 对应且存活的敌机
         ?? 遍历存活敌机取距玩家最近者
若 target 变化：更新 targetId / targetName，emit 'findTarget'；非首次时发出「目标切换为 xxx」告警
sp = renderer.projectPoint(target.pos)（使用上一帧相机，renderer.cam 在每帧 beginFrame 时更新）
若 sp 存在且位于屏幕扩展范围 [−0.6W, 1.6W] × [−0.6H, 1.6H]：
  nx = clamp((sp.x − W/2) / (W × 0.42), −1, 1)      // 把准星压到目标投影位置
  ny = clamp((sp.y − H/2) / (H × 0.42), −1, 1)
  |nx| < 0.035 → 0；|ny| < 0.035 → 0
否则（目标在身后或视野之外）：
  desiredYaw   = atan2(dx, dz)
  desiredPitch = atan2(dy, max(1, hypot(dx, dz)))
  nx = clamp(angleDelta(yaw, desiredYaw) × 1.7, −1, 1)
  ny = clamp(−(desiredPitch − pitch) × 2.2, −1, 1)
inp.nx = nx; inp.ny = ny; inp.usingKeys = false; inp.findActive = true
```

- 随后 `_updatePlayerControl` 照常把 `nx/ny` 经死区、角速度平滑、滚转与位置积分驱动飞机。准星位置由 `renderer.aimScreen = (W/2 + nx·0.42W, H/2 + ny·0.42H)` 决定，因而直接落在目标投影上，锁定检测（阈值 46–118px）随之触发；`_computeAimRay` 使用锁定目标深度收敛炮口射线，实现「炮头指向敌机」。因为目标投影依赖相机，存在一帧反馈延迟，但闭环收敛稳定（测试中约 1 秒内完成锁定）。
- 不自动开火：寻敌分支只写转向输入，不触碰 `_isFireHeld` 或 `fireCooldown`。
- 自动结束：`_readSteer` 在 `!inCombat || enemies.length === 0` 时调用 `setFindAssist(false)`；`pause()`、`triggerCobra()`、`finishRun()`、`startRun()`、`toMenu()` 也会取消。
- 手动接管：UI 在方向键 / WASD 按下时先调用 `g.setFindAssist(false)` 再写入按键；触屏 pointerdown 也会先取消。`F` / HUD 按钮 / 触屏「一键寻敌」为切换开关。
- 状态事件：`findAssist { active }` → UI 更新 `#findBtn`、`#hudRadar.is-finding`、准星 `is-finding` 与告警 / Toast；`findTarget` 用于后续扩展。

### 4.10 结束与记录（`_checkVictory` / `finishRun`）

- `_checkVictory`：`state === 'playing' && phase === 'combat' && enemies.length === 0 && spawnedCount >= enemiesTotal` → `finishRun('victory', null)`。
- `finishRun(result, partKey)`：
  1. 以当前 `score / hits / kills / shots / enemyTotal / duration / result / part` 等构造 `rec`（经 `_sanitizeRecord` 规范化）。
  2. `prevBest = 排序后的旧历史第一条`；`newRecord = prevBest ? compareRecords(rec, prevBest) < 0 : (rec.kills > 0 || rec.hits > 0)`。
  3. `rank = [...history, rec].sort(compareRecords).findIndex(id)`，写入历史头部并截断到 50 条、保存 `localStorage`。
  4. 清空开火输入、子弹、锁定、寻敌；`cobra.active = false`；`state = 'gameover'`；`audio.setMode('over')`。
  5. 胜利：本机继续自动平飞（`_updateVictoryCamera` 缓转、自动高度 / 边界）；播放 `victory`。失败：隐藏本机，生成爆炸与烟团，`rig.shake = 1.2`，播放 `defeat`；镜头由 `_updateDefeatCamera` 围绕 `deathPos` 缓慢环绕。
  6. 发出 `gameover { record, rank, newRecord, result, part }`，UI 弹出结算面板并默认聚焦「再战一局」。

### 4.11 镜头模型

- 追尾镜头 `_buildFollowCamera(dist, height)`：

```text
f = player.basis.forward
baseRight = (cos yaw, 0, −sin yaw)；baseUp = f × baseRight
camRoll = player.roll × 0.42
camRight / camUp = baseRight / baseUp 绕 f 滚转 camRoll
camPos = player.pos − f × dist + camUp × height + 抖动偏移（camRight·sin(71t), camUp·cos(59t)）× rig.shake
```

- 各阶段目标参数（再乘以机体 `scale`）：`carrier` 15.2 / 4.0 / fov 1.035；`climb` 16.4 / 4.9 / 1.085；`clouds` 16.8 / 5.0 / 1.10；`combat` 17.4 / 5.5 / `1.095 + 0.04|nx| + 0.008(开火)`；进入格斗前 0.5 秒已开始向战斗参数过渡。`updateCamera(dt)` 以 `1 − exp(−4.8 dt)` 平滑距离 / 高度 / FOV，`rig.shake` 以 `exp(−5.2 dt)` 衰减。
- 主菜单展示台 `_updateMenuCamera`：本机悬停在航母前上方 `(sin(0.3t), 31 + 0.8 sin(0.55t), 13 + 1.4 cos(0.4t))`，机头朝向航母与云层方向 `yaw = π + 0.1 + 0.13 sin(0.23t)`，镜头在机头前方按 `orbit = −0.88 + 0.2 sin(0.11t)` 缓慢摆动，`makeLookAtCamera` 生成基；宽屏时 `offsetX = −0.075W`、`offsetY = 0.03H` 把飞机放到海报文字与机库面板之间，窄屏改为居中偏上。
- 坠毁 / 胜利镜头分别由 `_updateDefeatCamera` 与 `_updateVictoryCamera` 生成；`updateGameOver(dt)` 每帧分派。

## 5. 3D 渲染管线

### 5.1 变换、投影与裁剪（`src/20-render.js`）

- `beginFrame(cam)`：重置 DPR 变换（`ctx.setTransform(dpr,0,0,dpr,0,0)`）、清空绘制项与统计；`focal = (height/2) / tan(fov/2)`；`cam.cx = width/2 + offsetX`，`cam.cy = height/2 + offsetY`；把光照方向转换到相机空间 `lightCam`；背景填充雾色。
- `toCamera(p)` / `dirToCam(d)` 计算相机空间坐标（`x` 向右、`y` 向上、`z` 向前）；`projectCam(cp)` 返回 `{x: cx + cp.x·focal/z, y: cy − cp.y·focal/z, z, scale: focal/z}`。
- `_clipNear(ptsCam)` 对多边形做 Sutherland–Hodgman 近平面裁剪（`z ≥ 0.55`），线段裁剪内联在 `addLine3D`。
- `submitMesh(mesh, basis, opts)`：
  1. 将局部基变换到相机空间：`rc / uc / fc = dirToCam(basis.right/up/forward)`，`pc = toCamera(basis.pos)`；`scale` 乘到每个局部顶点。
  2. 每个面：相机空间法线 `nCam = rc·n0 + uc·n1 + fc·n2`；世界法线 Y 分量 `nwy = R.y·n0 + U.y·n1 + F.y·n2`；顶点变换并求平均中心。若 `dot(nCam, center) ≥ 0` 为背面：单面面片剔除，双面面片翻转法线。
  3. 光照（`face.e` 自发光面片跳过）：`ndl = max(0, dot(nCam, lightCam))`；`hemiT = 0.5 + 0.5·nwy`；`shade = ambient + mix(hemiGround, hemiSky, hemiT) × 0.55 + lightColor × ndl × 0.78`；分量相乘；`opts.flash` 把颜色向白色混合 72%。
  4. 距离雾：按相机中心距离 `d = |centerCam|`，`fk = smoothstep(fogStart, fogEnd, d) × fogScale`（自发光 × 0.3），向 `fogColor` 混合。
  5. 近平面裁剪 → 投影 → 屏幕包围盒与极小面片剔除 → 推入绘制项 `{kind:'poly', pts, depth, color, alpha, strokeW}`；面积 > 120px² 的面片带 0.7px 同色描边。
- 深度排序与合批 `flush()`：按 `depth` 降序排序；`poly` 用 `fill()`（可带同色描边），`sprite` 用 `drawImage(tex, x − s/2, y − s/2, s, s)`，`line` 用 `stroke()`；`additive` 项切换 `globalCompositeOperation = 'lighter'`；结束后复位 `globalAlpha = 1` 与混合模式；统计 `polys / sprites / lines`。

### 5.2 精灵、光晕与贴图缓存

- `addSprite({ pos, size, texture, alpha, additive, cullNear, depthBias, maxPx })`：相机空间 `z < max(0.55, cullNear)` 或投影尺寸 < 0.7 / > maxPx 或完全离屏时跳过。
- `getGlow(rgb, core)`：128×128 径向渐变（核白 → rgb 46% → 透明），按颜色键缓存；尾焰、爆炸、航行灯、炮弹光点、甲板灯光、尾流泡沫共用。
- `getCloudTexture(mix, variant)`：把 `themeMix` 量化为 12 档，缓存 `cloud:<q>:<v>`（3 种变体）；每个纹理 160×160，由 4 个偏移径向渐变瓣（受光云白 → 云影 → 透明）叠出蓬松体积感。
- `getSmokeTexture(rgb)`：96×96 柔和烟雾圆斑，按颜色缓存。
- `addFlatPoly(worldPts, colorCss, { depthBias })`：世界坐标多边形直接提交，用于航母甲板标线贴花；`depth = scz − depthBias`。

### 5.3 天空与海面（`src/40-world.js`）

- `horizonInfo(renderer)`：取相机前向的水平分量 `h` 与其右向 `hr = (h.z, 0, −h.x)`；`projectDir(h ∓ hr × 1.4)` 得到海平线两点 `pL / pR` 与平均高度 `hy`。由于随相机滚转 / 俯仰 / 偏航旋转，海平线自动倾斜。
- `renderBackdrop(renderer)` 顺序：
  1. **天空渐变**：`createLinearGradient(0, hy − 0.9H, 0, hy + 10)` 三段。
  2. **星空**：190 颗方向在半球均匀分布并偏向上方的星点；仅当 `starAlpha > 0.015` 且投影位于海平线之上时绘制，亮度按 `sin(time × twinkle + phase)` 闪烁，较大星点带十字光芒。
  3. **太阳 / 月亮**：分别按 `sunDirV / moonDirV` 投影；`lighter` 叠加径向光晕与圆盘渐变；月亮额外绘制 5 个陨石坑圆斑。
  4. **海面**：沿 `pL→pR` 方向单位向量取指向屏幕下方的法线 `n`，构造 `pL, pR, pR + n×3.2(W+H), pL + n×3.2(W+H)` 的 `Path2D` 并用三段蓝渐变填充，因此任意滚转都完整覆盖海平线下方。随后 `ctx.clip(seaPath)`，依次绘制沿倾斜海平线的两层雾霭粗线、日 / 月光柱 17 条随机宽度横划、世界坐标的 19 条透视波浪横线（随 `camPos.z` 移动、左右端带相位差）以及 12 条近景碎浪短划。
- 主菜单 / 航母阶段相机低空海面占据大部分画面；格斗阶段位于 212 高度，海面落在云海之下。

### 5.4 程序化模型（`src/30-models.js`）

**基础图元**：

| 函数 | 作用 |
| --- | --- |
| `addPoly / addRawFace` | 以 Newell 法线 + hint 定向写入面片 `{v, n, c, e, d, a}`；颜色以十六进制缓存为 RGB 数组 |
| `addHull(faces, sections, opts)` | 沿 Z 轴对椭圆截面环放样：每个截面 `{z, w, h, y}` 生成 `sides` 个顶点；连接相邻环为四边形并按轴线外侧翻面；首尾盖为 `noseColor / tailColor`；`colorFn(i,k,sides,part)` 支持逐段 / 逐面着色、`tailCapEmissive` 让喷口发光 |
| `addBox` | 轴对齐六面体，可逐面配色 / 跳过面 / 自发光 |
| `addPlate(faces, pts, offset, opts)` | 平面多边形 + 沿 `offset` 的第二层 + 侧壁挤出；`normalHint` 定向；按 `top / bottom / edge` 着色；机翼、尾翼、边条、襟翼、导弹尾翼均使用它 |
| `addFin` | 倾斜垂直尾翼：下段（70% 高度）与上段翼尖（30%）两片 `addPlate`，可指定外倾 x 与前后缘 z 收窄 |
| `addWingSurface` | 现代机翼：主翼面 + 后缘襟副翼（略薄、换色）+ 可选翼尖识别带，三个 `addPlate` 拼成蒙皮分块 |
| `addIntake` | 6 边放样进气道：前端深色开口盖 + 着色唇口环 + 主色外罩 |
| `addMissile` | 6 边放样弹体（尖端、过渡、中段色环、尾段色环、尾盖）+ 4 片十字尾翼 |
| `addPylon` | 挂架小盒 |
| `mirrorX` | 将点集沿 X 镜像生成左右对称件 |

**玩家三机型（均已按现代战斗机细节重制）**：

| 机型 | 布局 | 关键几何（局部 z：机头 → 尾） | 主要细节 |
| --- | --- | --- | --- |
| 隼式 `FALCON` | 单发轻型多用途战斗机（F-16 系布局） | 10 边机身 11 截面 z 4.50 → −3.58；下颌进气道 x=0、y=−0.7、z 2.18 → 0.4；切尖三角翼 z 1.98 / −2.08 根弦 → x 4.58 翼尖；单垂尾 y 0.56 → 2.34；12 边喷口 z −3.5 → −4.52 | 深色雷达罩、机背脊线、8 边框架气泡座舱（前后框深蓝、中段玻璃）、附面层隔板、机头空速管（至 z 5.14）、边条翼、襟副翼分块、橙色翼尖带、翼尖 / 翼下挂架 + 4 枚导弹（十字尾翼）、全动平尾、单垂尾橙色翼尖、机腹副油箱、发光喷口内芯、翼尖航行灯坐标 → 炮口 (±0.25, −0.04, 4.62) |
| 箭式 `ARROW` | 单发鸭式三角翼截击机 | 10 边机身 11 截面 z 4.88 → −3.48；两侧进气道 x=±0.74、z 2.62 → 0.5；大三角翼 z 2.35 / −2.95 根弦 → x 4.55 翼尖（z −2.55…−2.0）；大后掠单垂尾 y 0.5 → 2.46；喷口 z −3.42 → −4.44 | 前移气泡座舱 + 机头 IRST 玻璃球、鸭翼（z 3.06 → 2.05）、边条、翼尖 / 翼下导弹、两片内倾腹鳍、12 边喷口与发光内芯、炮口 (±0.22, 0, 4.94) |
| 雷式 `TITAN` | 双发重型制空战斗机 | 10 边机身 11 截面 z 4.44 → −3.45；双进气道 x=±0.86、z 2.42 → 0.32；宽大后掠翼 x 4.94、z 2.15 → −2.42；双引擎舱 x=±0.92 自 z 1.55 至 −3.95，双 12 边喷口 z −3.9 → −4.54；双外倾垂尾 x ±1.26 → ±1.6、y 0.6 → 2.34 | 机背脊线、气泡座舱、IRST 球、双垂尾根部整流、双垂尾橙色翼尖、平尾、边条、翼下双挂架共 4 枚重型导弹、双发光喷口内芯、炮口 (±0.32, −0.04, 4.5) |

- `mesh` 统一结构：`{ faces, muzzles:[2], nozzles:[…], tips:{left,right}, flameScale, name }`；`Game._submitPlayer` 用 `muzzles`（开火）、`nozzles`（尾焰精灵）、`tips`（红 / 绿航行灯、眼镜蛇翼尖涡流）与 `flameScale`（尾焰大小）。三机型面片数约 500–700；均满足 `muzzles.z > 4.3` 的机头炮口约定。
- 敌机（保持红 / 紫色调以区分敌我）：
  - 秃鹫 `Vulture`（variant 0）：6 边机身 z 4.28 → −3.5，后掠翼 x 4.2、单垂尾、翼尖橙色带、单喷口。
  - 伯劳 `Shrike`（variant 1）：6 边机身 z 4.25 → −3.45，后掠翼 + 翼尖小翼（`addFin`）、翼下吊舱、单喷口。
  - 渲染时统一放大 `GAMEPLAY.enemyVisualScale = 1.28` 倍（含炮口 / 尾焰 / 航行灯 / 烟点坐标），碰撞半径 `enemyRadius = 4.7`，使远处敌机在画面中清晰可辨。
- 起落架 `buildGearMesh()`：前起落架（z 3.0）与两个主起落架（x ±1.05、z −0.3），支柱 + 轮胎 + 轮毂，仅航母滑跑阶段显示；飞机中心在甲板上时 y = 10.8 = 甲板 9.2 + 起落架触地高度 1.6。
- 航母 `buildCarrierMesh()`：
  - 舰底红色带（y 0.1–1.6）、主船体（x ±10.8，z −43…39）、舷侧甲板边缘层、收窄舰艏（至 z 54）与舰艏甲板延伸、舰艉平台、左舷走廊体、右舷突出部。
  - 甲板顶面按 Z 每 1.5 单位切条、每段左右两块（约 120 块，带 ±2.4% 明暗抖动）以保证深度排序正确；标线生成 `decals` 数组（中线虚线、两侧边线、滑跑导引线、斜角着舰区边线与 11 条横纹、弹射器轨道、舰岛警示黄线、两部升降机边框、禁区斜纹；剔除舰岛覆盖区）。
  - 舰岛：下层基座、上层驾驶室、自发光窗带（正面 + 侧面）、窗檐、烟囱与顶部黑盖、桅杆、横桁、雷达板、红色桅顶灯、后桅；甲板近防炮两座。
  - 甲板边灯（每 6.2 单位一对，排除舰岛区）+ 中线灯 8 个 + 舰岛 5 盏导航 / 窗灯，共约 40 个灯光位置写入 `lights` 并在夜晚以更大更亮的加色光晕提交。
  - 停放舰载机 4 架（复用玩家机型网格，缩放 0.52，带起落架）位于甲板两侧，玩家滑跑路径（x ≈ −1.4 → 0，z −34 → 30）保持净空。

### 5.5 云团、航母与灯光提交（`World.collect`）

- 云团生成（`_buildClouds`，种子 `20261227`）：
  - 8 个起飞走廊云簇（中心 y 94–148，z 56–184，r 30–46），保证爬升路径穿过浓云；
  - 5×4 云海网格（跳过原点格，带 ±60/±45 抖动，去重后 19 个）+ 8 个随机低云，y 108–140，r 32–56，`flat = 0.18–0.2`；
  - 9 座积云塔（y 146–160，r 30–42，`flat 0.46`，云顶接近格斗高度）；
  - 9 组远景云墙（z 990–1110，r 56–78）。
  - 每个云簇含 1 个中心大云团 + 若干随机分布的云团，合计约 320 个精灵；提交时按距离（`820 + r` 外剔除、`620` 起淡出）和后方剔除，纹理按 12 档主题缓存。靠近相机的云团使用 `cullNear = size × 0.46` 避免精灵突然糊屏，穿云由白雾接管。
- 航母距离相机 560 内提交全部面片（`fogScale 0.8`）、标线贴花（`addFlatPoly`，`depthBias 1.15`）、停放舰载机与起落架；灯光在 430 内以 `additive` 光晕提交（白天 α 约 0.18–0.4，夜晚 0.6–0.88，随距离衰减）；尾流 50 余个泡沫精灵在 520 内提交。
- 主菜单展示时相机距航母约 18–36，航母、标线、停放舰载机、灯光与云墙全部参与排序。

### 5.6 特效（`src/50-effects.js`）

- 数据：`sprites[]`（glow / smoke）、`sparks[]`、`rings[]`；`maxParticles = 520`。
- 接口：`muzzle(pos, themeMix)`、`hitSpark(pos, critical)`、`smokePuff(pos, opts)`、`explosion(pos, scale, palette)`、`update(dt)`、`render(renderer)`。
- 爆炸 = 1 中心闪光 + 13 火热球（4 档暖色、随机方向速度、`drag 2.6`）+ 10 烟团（灰色、上升、缓慢扩散）+ 20 高速火花（受重力 34）+ 1 个由 18 段屏幕朝向线段构成的冲击环。
- 粒子上限裁剪：`_trim()` 仅保留最新精灵 / 火花；渲染时按寿命计算扩张与透明度、使用缓存贴图提交到统一深度排序通道。

## 6. 音频系统（`src/10-audio.js`）

### 6.1 音频图

```text
voices ──▶ musicIn ──▶ musicFilter(lowpass) ──▶ musicGain ──┐
           ▲   ▲                                             │
     delaySend  reverbSend ─▶ Convolver(2.1s) ─▶ 0.32 ──────┤
     (3 步延迟, 反馈 0.26, 输出 0.34) ─▶ musicFilter          │
sfxBus ─────────────────────────────────────────────────────┼─▶ master(0.86) ─▶ Compressor ─▶ Analyser ─▶ destination
engineBus(0.6) ── 引擎双振荡器 + 风声 ───────────────────────┘
```

### 6.2 解锁与调度

- `unlock()`：由 `UI` 在 `window` 捕获阶段的 `pointerdown / keydown / touchstart` 中调用（另有 `audioHint` 与各按钮点击）；首次创建 `AudioContext` 并构建节点；`setInterval(45ms)` 驱动 `_scheduler()`；启动 `nextNoteTime = currentTime + 0.08`；如处于 suspended 则 `resume()`。失败时记录 `failed / lastError` 且不抛异常。
- `_scheduler()`：`nextNoteTime < now − 0.5` 时重置为 `now + 0.06`（防止后台节流后补发风暴）；`while (nextNoteTime < now + 0.2 && guard < 8)` 调用 `_scheduleStep(step, nextNoteTime)`，`step++`、`nextNoteTime += AUDIO_STEP_DUR`（`60/150/4 = 0.1s`），`musicStepsScheduled++`。
- 高速推进版 8 小节主题配乐（`AUDIO_BPM = 150`，每小节 16 步、每步 0.1 秒，共 128 步一轮约 19.2 秒）：
  - 和声：白昼 `C – G – Am – F │ C – G – F – G`（根音 MIDI 48, 43, 45, 41, 48, 43, 41, 43）；黑夜 `Em – C – G – D │ Em – C – Am – B`（40, 48, 43, 50, 40, 48, 45, 47）。`chordTones` 将根音上移一个八度后加入三度（小调 3 / 大调 4）与五度。
  - 主旋律：`DAY_MELODY` / `NIGHT_MELODY` 为 8 个小节各一组 `[步位, MIDI, 时值(步), 力度倍率]`，构成「主题 A（1–4 小节）+ 副歌 B（5–8 小节）」的完整铜管旋律，高音区 E5–E6。
- `_scheduleStep(step, t)`：`bar = floor(step/16) % 8`、`s = step % 16`；根据当前 `mode` 与 `theme` 选择和弦、乐器与密度：

| `mode` | 底鼓 | 军鼓 | 踩镲 / 沙锤 | 贝斯 | 钟琴琶音 | 铜管主旋律 | 其他 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `menu` | s=0,4,8,10（s=0,8 重、s=4,10 轻） | s=4,12 极轻 | 偶数步踩镲 + 奇数步沙锤 | s=0 长根音 + s=8 重击 + s=12 五度 | 每 2 步（每小节 8 音循环型） | 小节 0–3 与 6–7 | 每小节 Pad |
| `intro` | s=0,4,8,12（逐小节 +0.045）；后两小节加 s=14 轻击 | 第 2 小节起 s=4,12（渐强） | 偶数步踩镲、后两小节反拍开镲（s=2,6,10,14）+ 奇数步沙锤 | 每 2 步推进（s=6,14 跳八度）+ s=3,11 十六分弱起 | 白昼第 2 小节起 16 分、第 1 小节 8 分；黑夜前两小节 8 分、后两小节 16 分 | 全 8 小节（音量 ×0.062） | 第 5 小节起 s=6,14 切分和弦 |
| `combat` | s=0,4,7,8,12,14（7、14 为轻击补拍） | s=4,12 + 隔小节末拍 s=15 幽灵音 | 16 分踩镲：s%4=2 为反拍（白昼开镲 0.075、黑夜实音 0.06），s%4=0 重音 0.068，其余 0.036；奇数步沙锤 | 每 2 步律动（根音 → 八度 → 五度 → 八度）+ s=3,11 十六分弱起（奇数小节 s=11 升八度） | 白昼 16 分（4 音循环）；黑夜 8 分 | 全 8 小节（副歌音量 ×0.084） | 每小节 s=6 切分和弦（小节 5–8 增强）+ 奇数小节 s=14 切分和弦 |
| `paused` | — | — | — | — | s=8 单个钟琴音 | — | s=0 长 Pad（调度继续） |
| `over` | s=0,8 轻击 | s=8 极轻 | s=2,6,10,14 轻踩镲 | s=0 长根音 + s=12 五度 | s=0,8 稀疏长音 | 全 8 小节（时值 ×1.22、音量 ×0.05） | 每小节 Pad |

- 音量与滤波 `_applyMix()` 以 `setTargetAtTime(…, 0.16)` 平滑：

| `mode` | `musicGain` | `musicFilter` 截止（白昼） | 夜晚倍率 |
| --- | --- | --- | --- |
| menu | 0.44 | 4800 Hz | × 0.72 |
| intro | 0.52 | 5800 Hz | × 0.72 |
| combat | 0.58 | 7200 Hz | × 0.72 |
| paused | 0.17 | 560 Hz | × 0.72 |
| over | 0.36 | 2000 Hz | × 0.72 |

- 操作说明压低配乐：`setHelpDuck(on)` 把 `this.duck` 设为 `HELP_MUSIC_DUCK`（0.4）或 1 并重新调用 `_applyMix()`——压低时实际增益为「场景增益 × duck」（菜单 0.44 → 0.176、暂停 0.17 → 0.068），滤波截止再乘以 0.7 收暗，仍以 0.16s 平滑过渡；配乐调度与当前场景编曲不变。`UI.openHelp()` 在暂停之后调用 `setHelpDuck(true)`，`closeHelp()` 以及 `startRun()` / `showGameOver()` 的弹层重置调用 `setHelpDuck(false)`；`getDebugState().duck` 暴露当前倍率。

- 乐器合成（全部实时创建节点并 `stop()`，`scheduledNotes` 计数；为配合 150 BPM 高速节奏，鼓组击打时值整体缩短）：
  - `_kick`（正弦 156→46Hz、0.14s + 高通噪声点击 0.02s）、`_snare`（带通噪声 1800Hz、0.12s + 三角 192→150Hz、0.09s）、`_hat`（高通噪声闭镲 8.6kHz / 0.03s，开镲 7.2kHz / 0.13s）、`_shaker`（高通噪声 5.8kHz、0.025s、轻微声像）。
  - `_bass`（锯齿 + 半频方波经 720→240Hz 低通，增益包络先起后收）。
  - `_pluck(t, freq, dur, peak, night, fx)` 钟琴拨弦：三角基音 + 高八度正弦泛音；白昼叠加低八度失谐锯齿经 2300→560Hz 低通（暖木质感），黑夜改为低八度三角衬底；送入延迟与卷积混响。
  - `_pad`（每个和弦音两路 ±6 cent 失谐锯齿经 620→1500Hz 低通慢开，送入混响）。
  - `_lead(t, freq, dur, peak, night, fx)` 铜管合成主旋律：失谐锯齿 + 三角波经动态低通包络（白昼最高 4.2× 基频、黑夜 3.0×，起音 0.026s 后随音符衰减收暗），再叠加高八度正弦泛音；按 `fx` 送入延迟与混响。
  - `_stab(t, tones, peak, night)` 切分铜管和弦：每个和弦音叠加锯齿 + 方波，经 1950→820Hz 低通（黑夜 1150→520Hz）后 0.34s 衰减，送入混响。
- 环境声 `updateAmbient({ engine, engineFreq, wind, cloud, theme })`：`Game._updateAmbientAudio()` 每帧按状态调用 —— 菜单发动机 0.065 / 48Hz；甲板 0.16→0.46 / 44→78Hz；爬升 0.24 / 74Hz；云层 0.2 / 68Hz 风更强；格斗 0.18 + 0.05|nx| / 64 + 16|nx|；暂停归零；结算胜利 0.1 / 52Hz、失败归零。`_buildEngine` 创建锯齿 + 方波低通引擎与带通风噪循环节点。

### 6.3 提示音与调试

- `sfx(name, opts)`：`cueCounts[name]++`（并对 `hitEnemy` 击落计数 `hitEnemyKill`、`playerHit` 致命计数 `playerHitCritical`）；`sfxLog` 记录 `{name, killed, critical, part, at}`（最多 60 条）；若已解锁则 `_play(name, opts, currentTime + 0.006)`，异常写入 `lastError`。因此未解锁时测试也能断言事件被触发。
- 合成原语：`_tone({type, f0, f1, dur, peak, attack, hold, filter, pan, dest, linear, detune})` 与 `_noise({dur, peak, attack, filter, pan, dest})`，支持指数 / 线性扫频、低通 / 高通 / 带通滤波、声像与包络；`_connectOut` 按 `opts.pan` 使用 `StereoPannerNode`。
- 25 个 cue 分支（`_play` switch）：`fire`、`hitEnemy`、`playerHit`、`cobra`、`lockTick`、`lockOn`、`warning`、`enemyFire`、`radio`、`click`、`select`、`start`、`takeoff`、`cloud`、`victory`、`defeat`、`toast`；配方见 README 音频表。
- `sampleRms()` 从 `AnalyserNode.getFloatTimeDomainData` 计算 RMS，用于真实输出验证；`getDebugState()` 返回 `unlocked / failed / muted / mode / theme / ctxState / musicStepsScheduled / scheduledNotes / step / musicGain / masterGain / cueCounts / ambient / lastError`。

## 7. 界面层（`index.html`、`src/styles.css`、`src/70-ui.js`）

### 7.1 DOM 分区

```text
#app[data-state=menu|playing|paused|gameover][data-phase=...]
├─ canvas#scene                       全屏 3D 画布（z 0）
├─ .vignette / .speed-lines / .hit-flash / .damage-flash
├─ #floatLayer                        浮动文字（命中 / 击落 / 眼镜蛇机动等）
├─ header.topbar                      品牌 + 主题切换 + 音效 + 暂停 + 战绩 + 说明 + GitHub
├─ .hud
│   ├─ #hudScore                     机体分数、难度、−50 动画、两段完整度条、规则提示
│   ├─ .hud-log                      #hitsValue / #killsValue 独立统计
│   ├─ .hud-sortie                   任务阶段 + 敌机剩余 / 总数 / 指示条
│   ├─ #hudRadar                     探测雷达 canvas + 信号数 + 量程 + 引导文字 + #findBtn
│   ├─ .hud-flight                   空速 / 高度 / 航向 + 座机设计 + 按键提示
│   ├─ .hud-aim                      瞄准系统：#lockState / #lockDistance / 提前量提示
│   ├─ #incomingWarn                 被锁定警示（含 C 眼镜蛇机动提示）
│   └─ #cobraBtn                     眼镜蛇机动按钮（就绪 / 机动中 / 冷却）
├─ #alert                            顶部中央告警条
├─ #reticle                          准星角框 / 脉冲环 / 中心点 / 标签
├─ .touch-controls                   #touchCobra + #touchFire（hover:none / pointer:coarse 显示）
├─ #screenMenu                       主菜单（左侧海报文案 + 右侧机库面板 + 页脚）
├─ #screenPause / #screenOver / #screenHistory / #screenHelp / #screenShare  模态弹层（各带遮罩）
│   └─ #screenHelp                   操作说明弹窗：4 张 .help-card（机库 / 空战 / 全局 / 规则）+ #helpDoneBtn
├─ #toast                            顶部层级 92 的轻提示
└─ #audioHint                        桌面端首次交互前的配乐提示（手机端隐藏）
```

### 7.2 主菜单与机库设计

- 左侧：`eyebrow`、大标题「苍穹铸翼 / SKYFORGE」、简介、四枚标签（3D 追尾视角、三档难度 · 4 / 8 / 12 架敌机、探测雷达 · 自动寻敌、要害判定 · 独立战绩）、`#menuHistoryBtn` 航迹档案入口、`#menuHelpBtn` 操作说明入口与实时记录摘要。
- 右侧 `.menu-panel`（玻璃拟态、最大高度 `calc(100vh − 118px)` 可滚动）：
  - 3 张 `.airframe-card`（名称、英文、定位、描述、速度 / 机动 / 射速条形与数值）；
  - 4 个 `.livery-swatch`（三色圆点 + 名称）；
  - 3 张 `.diff-card`（编号、名称、英文、巨大敌机数、同屏与火力描述、该难度最佳战绩）；
  - `#startBtn` 渐变主按钮与操作提示。
- 所有卡片点击经事件委托调用 `selectAirframe / selectLivery / selectDifficulty`；`Game` 校验 `state !== 'playing'` 后更新并 `savePrefs()`、发出 `prefs` 事件，`UI.refreshMenu()` 同步选中态、`designCode`、`liveryName`、`hudDesign`、最佳战绩与菜单摘要。菜单 3D 展示台直接读取 `game.design`，切换后下一帧即重建模型。
- 操作说明 `panel-foot`：机库面板底部为三行分组说明（机库：难度 / 机体 / 涂装 / 出航；空战：瞄准转向 / 开火 / 一键寻敌 / 眼镜蛇机动；全局：暂停 / 航迹档案 / 昼夜 / 静音），另有 `.panel-foot__touch` 触屏说明行，仅在 ≤ 860px 或粗指针设备显示。
- 手机 ≤ 620px：机库卡片变横向紧凑行，描述隐藏；难度卡片隐藏英文与最佳战绩，三列仍可见；`panel-foot` 代替顶部悬浮音频提示说明「点击即开启配乐」。

### 7.3 输入映射

- **指针**：`window pointermove` 在非触屏且 `_canAim()`（`playing && phase==='combat'` 且无模态弹层）时更新瞄准；触屏仅在 `_aimPointerId` 匹配时更新。`#scene pointerdown`：触屏先取消寻敌并记录指针 id；鼠标左键设 `setMouseFire(true)`。`window pointerup / pointercancel` 释放开火 / 指针。`window blur` 释放所有按键与开火。canvas 禁止右键菜单与拖拽。
- **键盘**（`_onKeyDown`，忽略输入框与 Ctrl / Meta / Alt 组合）：
  - 全局：`N` 主题、`M` 静音（模态弹层打开时也有效）；
  - 弹层优先：操作说明打开时 `Esc / H` 关闭、方向键 / `WASD` 在底部按钮间切换、Enter / Space 原生激活聚焦按钮（无按钮焦点时关闭）、其余按键隔离；分享打开时仅 `Esc` 关闭，其余按键隔离（焦点在按钮上时保留 Enter / Space 原生激活）；档案打开时 `Esc / L` 关闭、Enter 在非按钮上关闭；
  - `L`：任意非弹层状态打开档案（战斗中先暂停）；`H`：任意非弹层状态打开操作说明弹窗（战斗中先暂停）；
  - `playing`：`P / Esc` 暂停，`F` 一键寻敌，`C` 眼镜蛇机动，`Space` 开火保持，方向键 / `WASD` 转向（同时取消寻敌）；
  - `paused`：`P / Esc` 继续，方向键切换暂停按钮，Enter 原生激活聚焦按钮或继续；
  - `menu`：Enter 启动（在卡片上按 Enter 也直接出航），方向键 / `WASD` 切难度，`1/2/3` 直达难度，`Q/E` 切机体，`C` 切涂装；
  - `gameover`：方向键在结算按钮间循环，Enter 原生激活（或直接重开），`Esc` 返回机库，`R` 重开。
- **触屏按钮**：`#touchFire` 与 `#touchCobra` 使用 `pointerdown` 触发、`pointerup / cancel / leave` 释放（眼镜蛇为点击触发）。

### 7.4 弹层焦点管理与方向键导航

- 工具函数：
  - `_clearBtnFocus(root)`：移除 `root` 下 `.btn.is-focus`；
  - `_markBtnFocus(btn, root)`：先清空再给指定按钮加 `.is-focus`；
  - `_navDialogButtons(container, dir)`：收集 `.dialog-actions .btn` 中未禁用且可见（`offsetParent !== null`）的按钮；若当前焦点在列表内则按 `(idx + dir + n) % n` 循环，否则 `dir > 0` 取第一个、`dir < 0` 取最后一个；调用 `_markBtnFocus` 并 `btn.focus()`（自动滚动弹层使其可见）。
- 结算弹层：`showGameOver` 在属性填充和 `_syncState(true)` 之后调用 `_markBtnFocus(restartBtn, screenOver)` 与 `restartBtn.focus({preventScroll:true})`。`_onKeyDown` 的 `gameover` 分支把 `← / ↑ / A / W` 映射为 −1，`→ / ↓ / D / S` 映射为 +1，并 `preventDefault`；`Enter` 在焦点为按钮时直接返回交给浏览器原生 click，否则启动新局。`pointerdown` 命中按钮时清除 `.is-focus`，改由浏览器原生聚焦。
- 暂停弹层：`_syncState` 在 `state === 'paused' && !modal` 且焦点不在 `#screenPause` 内时聚焦 `resumeBtn` 并加标记；暂停分支方向键复用 `_navDialogButtons(screenPause, dir)`。若从暂停打开航迹档案，`modal = true` 时不会抢焦点；关闭档案后重新同步。
- 样式：`.btn.is-focus { outline: 3px solid var(--accent-2); outline-offset: 2px; box-shadow: 0 0 0 5px var(--accent-soft), …; transform: translateY(-1px); }`；两个弹层的按钮上方都有 `.over-keyhint` 明示按键——结算弹层 `#overKeyHint`（`← → ↑ ↓ 方向键切换底部按钮 · Enter 确认 · R 再战一局 · Esc 返回机库`），暂停弹层 `#pauseKeyHint`（`← → ↑ ↓ 方向键切换按钮 · Enter 确认 · P / Esc 继续任务`）。
- 游戏内操作说明：机库底部 `panel-foot` 分组列出机库选择、空战操作与全局按键，触屏设备追加触屏说明行；格斗 HUD 左下 `.hud-keys` 以四行键位速查显示（≤ 1260px 隐藏；≥ 1261px 时眼镜蛇按钮 `bottom: 156px` 上移以避开变高的飞行参数面板）；暂停弹层新增 `.pause-guide` 操作说明标签（瞄准转向、开火、一键寻敌、眼镜蛇机动、航迹档案、昼夜 / 静音、雷达引导、触屏按钮）。
- 操作说明弹窗 `#screenHelp`：4 张 `.help-card` 速查卡（01 机库选择、02 空战操作、03 全局按键、04 规则与引导，共 18 条），宽屏 2×2 网格、≤ 720px 单列可滚动。入口为顶栏 `#helpBtn`（「说明」）、主菜单 `#menuHelpBtn` 与全局 `H` 键；`#helpDoneBtn`（「知道了」）或 `#helpCloseBtn` / 遮罩 / `Esc` / `H` 关闭。`UI.help` 状态纳入 `_syncState` 的 `modal` 判定：打开时菜单 / 暂停 / 结算弹层全部隐藏，若处于战斗中则先调用 `g.pause()` 冻结战斗；`_canAim()`、准星与锁定警告、开火输入同样以 `!help.open` 隔离，`openHistory / openShare` 在说明打开时直接返回，保证同一时刻只有一个模态弹层。关闭后 `_restoreFocus` 把焦点还给触发元素；若来自暂停状态，`_syncState` 会让暂停弹层重新显示并把焦点放回 `resumeBtn`。`getState().overlay.help` 与 `anyModal` 暴露该状态，`window.__SKY__` 提供 `openHelp() / closeHelp() / toggleHelp()`。打开弹窗时调用 `audio.setHelpDuck(true)` 把背景音乐压低至当前场景增益的 0.4 倍（滤波再 ×0.7），关闭时 `setHelpDuck(false)` 恢复；配乐调度不中断。

### 7.5 HUD 同步与探测雷达

- `UI.update(dt)` 每帧先 `_syncState(false)` 同步 `dataset.state / dataset.phase` 与各弹层 `hidden`；`_last*` 缓存避免重复写 DOM。
- HUD 更新：分数变化时同步 `#scoreValue`、两段 `#scorePips`（≥ 50 为一段，100 为两段）与 `.is-wounded`；`hits / kills`、阶段标签、敌机剩余与指示条（按总数动态生成）、空速 `speed × 18`、高度 `y × 10`、航向 `yaw` 度；准星位置 `translate3d(aimScreen.x, aimScreen.y, 0) translate(-50%, -50%)`、`.is-locked / .is-hot / .is-finding / .is-visible` 与标签文本（`锁定 · 名称 · 距离` / `寻敌 · 锁定 …` / `寻敌引导中…` / `搜索目标`）；`#incomingWarn` 显隐。
- 结算与受击事件 `scoreDelta` / `playerHit` 会在处理器内立即调用 `this.update(0)`，因此同一帧内 DOM 即反映扣分，无需等待下一帧。
- **`_updateRadar(g)`**：
  1. 画布 272×272，逻辑坐标 136×136、`scale = 2`；中心 (68,68)、半径 60。
  2. 背景径向渐变 + 机头视野扇区（±0.48 rad）→ 0.34 / 0.67 / 1 三档距离环、十字线、12 个方位刻度（每 90° 加长）→ 9 条拖尾扫描线（`sweep = (rig.time × 1.9) mod 2π`）→ 敌机光点 → 本机光标 → 外圈与 `F` 方位字母。
  3. 敌机坐标：`dx = e.x − p.x, dz = e.z − p.z`；`fwd = dx sin yaw + dz cos yaw`，`right = dx cos yaw − dz sin yaw`；`bx = cx + right/260·R`，`by = cy − fwd/260·R`；超过 `R − 5.5` 时按方向投影贴边并降低透明度。小三角按 `e.yaw − yaw` 旋转；引导目标额外绘制虚线连线与脉冲圈。
  4. 主目标：`lockedEnemy`（存活）否则最近存活敌机。文字分支：非格斗阶段显示待机 / 搜索 / 穿云文案；格斗且 `cobra.active` 时显示「眼镜蛇机动 x.xs / 规避中 · 敌方锁定已中断」；否则按区域 / 距离 / 转向角 / 高度差生成（`absDeg ≤ 12` 保持航向，`≥ 165` 调头，其余左 / 右转；`|dy| > 18` 换算为 `dy × 10 m` 偏高 / 偏低），寻敌中追加「寻敌」前缀与「自动逼近」，锁定时显示「已锁定 · 距离 / 准星跟随 ◆ 提前量开火」。
  5. 缓存 `_radarInfo` 只在文字 / 计数 / 类名变化时写 DOM。
- `_updateCobraControls(g)` 缓存键 `intro / active:<剩余0.1s> / cool:<冷却0.1s> / ready`，同步 `#cobraBtn` / `#touchCobra` 的 `label / disabled / is-active / is-cooling / title / aria-pressed`。

### 7.6 模态、事件与焦点

- 弹层互斥与覆盖：`_syncState` 计算 `modal = history.open || share.open`；`menu / pause / over` 在 `modal` 为真时隐藏；`screenHistory` 在分享打开时隐藏，`screenShare` 层级 `z-index 66`；遮罩点击（`[data-close]`）与对话框 `stopPropagation` 区分；`Esc` 关闭最上层，从历史打开分享时关闭分享会回到历史。
- 事件通道：`game.emit(evt)` → `UI.handleEvent`：

| 事件 | UI 行为 |
| --- | --- |
| `alert` | `showAlert(text, kind, duration)`，2–3 秒后淡出；`gameover` / `runStart` 清理 |
| `phase` / `runStart` / `paused` / `resumed` / `menu` | 更新 `dataset.phase`、清理缓存、同步弹层与菜单 |
| `scoreDelta` | `_flashScoreDelta(delta)` + `update(0)` |
| `playerHit` | `_flashDamage(critical)`（全屏红晕、分数面板抖动）+ `update(0)` |
| `hitEnemy` | 组成「命中 / 击落! · 部位（要害）」浮动文字，颜色按 hit / crit / kill；调用 `_flashHit(killed)` |
| `enemyIncoming` | 告警「敌方增援抵达 · 呼号」 |
| `findAssist` | `_setFindUI(active)`；开启时告警「一键寻敌已开启 · 自动寻找并瞄准最近敌机（按 F 或方向键切回手动）」与提示音；关闭时 Toast「寻敌引导已关闭 · 已切回手动驾驶」 |
| `cobra` | `start`：在玩家位置弹出「眼镜蛇机动!」浮动文字、告警「眼镜蛇机动！敌方炮火锁定已中断 ×N · 冷却 5 秒」、清空按钮缓存；`end`：Toast「眼镜蛇机动完成 · 改出后可继续开火」 |
| `gameover` | `showGameOver` 填充标题 / 描述 / 统计 / 徽章，写 `dataset.tone`，同步弹层并聚焦「再战一局」 |
| `theme` | `_applyTheme` 更新 `html[data-theme]`、切换按钮、`meta[name=theme-color]`；若分享打开则重绘海报并重新生成 Blob |
| `prefs` | `refreshMenu()` |

### 7.7 分享弹层与海报

- 打开流程 `openShare(scope)`：校验 `lastRun` / 历史；若战斗中就暂停；`share.open = true`；`_captureShareScene()` 把 `#scene` 画布复制成最多 1440 宽的快照；立即 `_renderSharePoster()` 同步绘制一次（保证点击后立即可见），随后等待 `document.fonts.load('400 40px "Smiley Sans"')` 与 `'700 40px "Barlow Condensed"'` 完成后在仍打开且 token 一致时重绘并 `_prepareShareBlob()` 调用 `canvas.toBlob('image/png')` 缓存 Blob。
- `_renderSharePoster()`：`_buildSharePayload()` 生成 `{ mode, theme, url, stats, recent, record?, rank?, newRecord? }`；`buildShareText(payload)` 填充 `#shareText`；`renderShareCard(ctx, payload, isRun ? scene : null)` 重绘 1080×1440 海报；更新两个范围按钮的可用与选中态、`aria-label`、说明文字、`#shareNativeBtn.hidden = typeof navigator.share !== 'function'`；`share.blob = null`。
- `setShareScope(scope)`：切换模式、递增 token、重绘并重新生成 Blob、同步弹层（分享期间顶部导航仍可被 `N / M` 操作）。
- 保存 `saveShareImage()`：优先用缓存 Blob；否则 `toBlob` 回调；创建 `URL.createObjectURL` 与临时 `<a download>` 并 `click()`，1.8 秒后 `revokeObjectURL`；Toast「战绩海报已保存」。
- 复制 `copyShareText()`：`navigator.clipboard.writeText` → `textarea + execCommand('copy')`（`finally` 移除节点）→ `_selectShareText()`（Range 选中 `pre` 内容）并 Toast 手动复制提示。
- 系统分享 `nativeShare()`：`withBlob` 生成 `File([blob], _shareFileName(), { type:'image/png' })`；`canShare({ files })` 通过则带文件，否则纯文字；`invoke(data, withFiles)` 捕获同步异常；Promise 拒绝时 `AbortError` 静默、带文件失败回退纯文字、纯文字失败回退复制；成功 Toast「已调起系统分享」。
- 文件名：`skyforge-run-score<score>-<kills>kill-<YYYYMMDD>.png` / `skyforge-career-<totalKills>kill-<YYYYMMDD>.png`。

**海报绘制 `renderShareCard`（`src/65-share.js`）**：

- 主题 `shareTheme(theme)`：白昼 `bg0 #061626 / bg1 #0b2942 / bg2 #123b58 / accent #ff7b36 / accent2 #7ee3ff`；黑夜 `bg0 #020617 / bg1 #07162f / bg2 #0a2142 / accent #55e3ff / accent2 #ffbf5e`；共用 `ink / dim / gold / ok / panel / line`。
- 版式（1080×1440）：
  1. 全幅三段背景 + 斜向装饰细线 + 右上径向辉光。
  2. 顶部 `heroH = 612`：本局模式把场景快照 cover 裁切后叠加四段从透明到 `sceneFade` 的垂直渐变（顶部 0.72、0.28 处 0.08、0.62 处 0.42、底部 1.0）；生涯模式绘制雷达同心环、十字线与 1.55× 战机徽记剪影 + 渐隐。
  3. 顶部品牌行：闪电形图标 + 「苍穹铸翼」46px + `S K Y F O R G E`；右侧标签 `VETERAN · 中等难度 · F-01` / `CAREER · 生涯档案`。
  4. 标题区（y ≈ 486）：`COMBAT REPORT · 空战战报` 或 `FLIGHT LOG · 飞行档案`，88px 标题，32px 描述。
  5. 主数据区（y ≈ 700）：`italic 800 196px` 最终分数（本局）或累计击落（生涯）；右侧 52px 徽章（新纪录金色、本地第 N 名描边、TOP 3、胜率、单局最佳）；副标题为座机设计或出航 / 完成次数。
  6. 六项统计 2×3 网格（y 924 / 1046）：本局为命中次数、击落敌机、命中率、战斗用时、座机设计、历史出航；生涯为出航次数、累计命中、命中率、任务完成、最佳击落、胜率。
  7. 底部面板（y 1186，高 148）：本局展示 4 项生涯累计（出航 / 击落 / 命中 / 命中率）；生涯展示最近 3 条出航（日期、难度、结果、分数、命中、击落）。
  8. 页脚（y 1364 分隔线）：左侧 `SKYFORGE · YYYY.MM.DD`，右侧 `github.com/flyfox-game/plane`。
- 字体常量：`SHARE_FONT_CN = '"Smiley Sans", "Microsoft YaHei", "PingFang SC", "Noto Sans SC", sans-serif'`，`SHARE_FONT_NUM = '"Barlow Condensed", "Arial Narrow", "Helvetica Neue", sans-serif'`。所有文本使用 `textBaseline / textAlign` 显式定位，`ctx.save()/restore()` 配对。

### 7.8 响应式与主题

- CSS 变量：`:root, html[data-theme='day']` 与 `html[data-theme='night']` 定义 `--accent / --accent-ink / --accent-soft / --accent-2 / --gold / --danger / --ok / --ink / --ink-2 / --ink-3 / --bg / --panel / --panel-solid / --panel-soft / --line / --line-strong / --glass-blur / --shadow / --brand-glow`。
- 断点：1260（收紧主菜单列宽、隐藏按键提示、HUD 边距）、1120（GitHub 文字隐藏、第 4 个英雄标签隐藏）、`min-width 1021 and max-height 820`（紧凑菜单，隐藏机体描述与难度最佳）、1020（单栏可滚动菜单，机体卡片三列，HUD 飞行参数与瞄准面板压缩、雷达 236px）、860（顶栏图标化，机体卡片竖条压缩，雷达 216px）、620（手机竖屏：隐藏品牌文字与标签页说明，HUD 分数 / 敌机 / 统计压缩，瞄准面板隐藏，飞行参数全宽，雷达移至左下 238px、眼镜蛇按钮上移 168px、触屏按钮显示、告警移至 196px），以及 `max-height: 520px and orientation: landscape` 横屏压缩。
- 动效：`floatUp / scoreDelta / scoreShake / hitFlash / damageFlash / warnPulse / blink / pipPulse / barBounce / hintFloat / fadeIn / dialogIn`；`prefers-reduced-motion: reduce` 时全部压缩到 0.01ms。

## 8. 数据持久化、分享与调试接口

### 8.1 本地存储与容错

- `Game._loadPrefs()`：读取 `skyforge-prefs-v1`，校验 `theme ∈ {day, night}`、`difficulty ∈ DIFFICULTY_ORDER`、`airframe ∈ AIRFRAME_ORDER`、`livery ∈ LIVERY_ORDER`，非法字段回退默认值（`day / medium / falcon / azure`）。
- `Game._loadHistory()`：读取 `skyforge-history-v1`，必须为数组；最多取前 50 条；每条经 `_sanitizeRecord`：
  - 非法对象返回 `null` 丢弃；生成或保留字符串 `id`；
  - `difficulty / airframe / livery` 非法时分别回退 `medium / falcon / azure`；`theme` 非 `night` 即 `day`；
  - `score` 限制 0–100；`hits / kills / shots / enemyTotal` 取非负整数；`result` 只允许 `victory / critical / depleted`；`part` 非法置 `null`；`duration` 保留 1 位小数；`accuracy` 缺省按 `hits / shots` 重新计算并限制 0–100。
  - 任何 `localStorage` 读写异常均被 `try/catch` 吞掉，保证 `file://` 或隐私模式下仍可游玩。

### 8.2 记录、统计与排序

- 单条记录字段：`id, date, difficulty, airframe, livery, theme, score, hits, kills, shots, enemyTotal, result, part, duration, accuracy`。
- `compareRecords(a, b)`：`kills` 降序 → `hits` 降序 → `score` 降序 → `date` 升序（先达成者靠前）。
- `getLeaderboard(limit)`：克隆、排序、切片并附加 `rank = index + 1`；档案界面取 5 条。
- `getHistoryStats()`：`missions`、`totalKills`、`totalHits`、`totalShots`、`victories`、`hitRate = round(totalHits/totalShots×100)`（上限 100）、`winRate = round(victories/missions×100)`、`bestKills`、`bestHits`、`bestRecord`（按 `compareRecords`）、`byDifficulty` 分难度统计。
- `getBestByDifficulty()`：各难度最佳记录，用于主菜单「最佳：x 击落 · 已肃清 / 暂无出航」。
- `clearHistory()`：置空并保存 `[]`。

### 8.3 `window.__SKY__` 调试接口

```js
window.__SKY__ = {
  game, renderer, world, effects, audio, ui,
  get models(),                              // 懒构建 getModels()
  share: { SITE_URL, SHARE_CARD, buildShareText, renderShareCard },
  logic: { START_SCORE, NONCRITICAL_DAMAGE, GITHUB_URL, STORAGE_KEYS, DIFFICULTIES, DIFFICULTY_ORDER,
           AIRFRAMES, AIRFRAME_ORDER, LIVERIES, LIVERY_ORDER, PARTS, PART_ORDER, CRITICAL_PARTS,
           PLAYER_HIT_TABLES, INTRO, ARENA, GAMEPLAY, CLOUD_LAYER, THEME_DATA, buildPalette,
           cloudDensityAtAltitude, classifyEnemyHit, rollWeightedPart, resultMeta, compareRecords,
           segmentSphere, makeBasis, localToWorld, worldToLocal, formatDate, formatDateTime,
           formatDuration, clamp, lerp, smoothstep, angleDelta, mulberry32 },
  getState(),                                // 见下
  startRun(cfg), skipIntro(), advance(sec), aimAtEnemy(idOrIndex), setAim(nx, ny), fire(on),
  toggleFind(on), triggerCobra(), addTarget(opts), clearEnemies(), freezeSpawns(on),
  setNoEnemyFire(on), setSpawns(n), hitPlayer(part), spawnEnemyBullet(opts), setScore(v),
  forceVictory(), pause(), resume(), toMenu(), openHistory(), closeHistory(),
  openShare(scope), closeShare(), refreshPoster(), audioRms(), clearStorage(),
};
```

- `getState()` 返回：`state, phase, theme, themeMix, difficulty, design, score, hits, kills, shots, elapsed, introTime, combatTime, enemiesTotal, enemiesSpawned, enemiesAlive, enemies[], playerBullets, enemyBullets, bullets, player{x,y,z,yaw,pitch,roll,speed,showGear,alive,vx,vy,vz}, camera, aim{nx,ny,mouseNx,mouseNy,screenX,screenY,firing,usingKeys}, locked, cloudDensity, incoming, findAssist{active,targetId,targetName,inputNx,inputNy}, cobra{active,t,duration,cooldown,cooldownMax,ready}, historyCount, lastRun, lastRank, lastNewRecord, overlay{menu,pause,over,history,share,shareScope,anyModal}, prefs, seed, audio, audioLog(最近 20), rendererStats, rendererSize, perf, shareState`。
- 测试专用辅助语义：
  - `skipIntro()`：把 `introTime` 置为 `combatStart` 并直接调用 `_enterCombat()`（若 `debugFreezeSpawns` 为真，则跳过初始波次生成），随后 `updateCamera(0)`。
  - `addTarget(opts)`：生成一架不计入 `spawnedCount` 的调试敌机（默认 `dummy: true` 静止不攻击，可指定 `dx/dy/dz/yaw/hp/variant/dummy/speed`），用于可重复的命中、锁定、寻敌与眼镜蛇测试；它被击落时仍正常计入 `hits / kills`。
  - `freezeSpawns(true)` 阻止自动补充与初始波次；`setNoEnemyFire(true)` 阻止敌机发起新点射（不影响 `debugSpawnEnemyBullet` 注入的炮弹）。
  - `advance(sec)`：不渲染，仅以 1/60 步长循环调用 `game.frame(dt)`（最多 2400 步或 30 秒，状态离开 `playing` 即停止），最后 `updateCamera(0)` 与 `ui.update(0)`；模拟 `F` 寻敌 / 锁定时测试会在每步之前自行调用 `game.render(0); ui.update(0)` 以更新相机投影。
  - `forceVictory()`：清空敌机并把 `kills` 置为 `enemiesTotal`、`hits ≥ kills`、`shots ≥ hits`，再调用 `finishRun('victory')`，保证生成的记录自洽。
  - `hitPlayer(part)`：直接调用 `applyPlayerHit(part)`；`spawnEnemyBullet(opts)` 生成可控起点、速度与 `forcedPart` 的敌弹。
  - `setScore(v)`：直接写入并限制 0–100。

## 9. 构建、字体与交付

### 9.1 构建脚本

见 §2.4。脚本全部使用 `node:fs` / `node:path` / `node:url`，无第三方依赖；输出日志包括 `game.js` 与 `styles.css` 体积及脚本顺序。修改 `src/` 后必须重新运行，否则 `index.html` 加载的仍是旧产物。

### 9.2 字体与子集说明

- 与 `shooting` 不同，本项目需展示大量动态中文文案（主题标签、部件名、雷达引导、历史记录、分享文案等），因此 `assets/fonts/SmileySans-Oblique.ttf.woff2` 采用**完整得意黑**（约 1.1MB），经 base64 内嵌后 `styles.css` 约 1.6MB；Barlow Condensed 500/600/700/800 共四个 woff2 约 85KB。
- 字体只通过 `@font-face` 从 `styles.css` 内的 data URI 加载，`document.fonts.load` 在生成海报前等待字体就绪；无网络字体请求。

### 9.3 零依赖保证

- `index.html` 仅含 1 个本地脚本与 1 个本地样式表；favicon 为内联 `data:image/svg+xml`。
- 所有图标（GitHub、太阳、月亮、音量、暂停、战绩、开火、品牌标）均为内联 SVG 或 CSS，无图片文件；素材目录仅包含字体与文档截图。
- 测试通过 CDP `Network.requestWillBeSent` 与 `performance.getEntriesByType('resource')` 双重断言无 http/https/ws 请求。

## 10. 测试策略与验收

### 10.1 零依赖测试驱动

`tests/game.test.mjs` 仅使用 `node:test`、`node:assert/strict`、全局 `fetch` 与 `WebSocket`：

1. 以 `--headless=new --disable-gpu --remote-debugging-port=0 --user-data-dir=<临时目录>` 启动本机 Edge / Chrome（`BROWSER_PATH` 可覆盖，找不到时给出明确错误）。
2. 读取 `DevToolsActivePort` 获取端口，连接页面目标的 WebSocket；封装 `send(method, params)`、`evaluate(expression)`（`Runtime.evaluate`，`returnByValue + awaitPromise`，异常转抛为 Node Error）、`waitFor(expr)`、`navigate / reload / clearStorageAndReload`、`press / hold`（`Input.dispatchKeyEvent`，Enter 带 `text: '\r'` 以触发原生按钮激活）、`click`（DOM `.click()`）、`clickReal` / `clickAt`（`Input.dispatchMouseEvent` 触发真实 pointerdown 解锁音频）、`setViewport`（`Emulation.setDeviceMetricsOverride`）。
3. 监听 `Runtime.exceptionThrown`、`console.error`、`Network.requestWillBeSent`；全部子测试结束后断言两个错误数组为空。

### 10.2 子测试覆盖矩阵

| # | 子测试 | 关键断言 / 技巧 |
| --- | --- | --- |
| 1 | 离线加载与主菜单 | 零外部请求、字体、Canvas 采样（平均亮度 / 颜色种类 / 面片 / 精灵）、GitHub 属性、初始音频锁定 |
| 2 | 昼夜模式 | `themeMix` 阈值等待、调色板亮度对比、`meta` / `aria` / 音频主题、刷新立即恢复 |
| 3 | 飞机设计 | 12 网格面数、炮口坐标、快捷键与偏好持久化 |
| 4 | 三档难度 | 逐难度用自动瞄准机器人（每步 `aimAtEnemy → render → fire → advance`）真实打完 4 / 8 / 12 架，校验同屏数、记录、音效计数 |
| 5 | 起飞流程 | 0.1s 步进记录阶段轨迹并同步读取雷达文字；云密度峰值、穿云前无敌机、4.15s 进入格斗、初始甲板状态 |
| 6 | 分数与要害 | 同步读取 HUD / delta / pips / alert / 音效；三处要害逐一；先伤后致命；`spawnEnemyBullet` 真实碰撞；权重和 |
| 6b | 结算方向键导航 | 真实方向键循环 / 反向、`document.activeElement.id`、`.is-focus` 唯一与描边、Enter 原生打开分享 / 重开、暂停弹层同样支持 |
| 7 | 机炮与独立统计 | 直接调用 `_firePlayerBullet` 校验局部炮口坐标；正面靶机一击座舱击落；背面靶机先尾翼（hits+1 / kills 不变 / hp=1）再击落；分数始终 100 |
| 8 | 雷达与一键寻敌 | 雷达透明度非零像素计数；真实 `F`、不手动移动准星完成转向锁定；寻敌期间开火击落并自动退出；方向键接管、真实点击 HUD 按钮；正后方目标掉头锁定 |
| 8b | 眼镜蛇机动 | 构造锁定 + 在途弹 + 点射状态，真实 `C`；验证清弹 / 断点射 / 音效 / HUD 与雷达；逐帧峰值俯仰、最低速度、注入炮弹与敌机强行开火均无伤；结束恢复与冷却；冷却拒绝与再次触发；按钮点击触发 |
| 9 | 暂停 / 静音 | 时间与敌机位置冻结、`advance` 无效、`P / Esc / 按钮`、`M` 状态类名、暂停 → 档案 → 暂停 → 重开 / 返回机库 |
| 10 | 真实 Web Audio | 真实鼠标点击解锁、5 个阶段调度步数与 `AnalyserNode` RMS、`cueCounts`、暂停压低与恢复、静音主增益与调度持续 |
| 11 | 历史战绩 | 空档案、三局记录字段与排名、统计 tile、本局高亮、刷新持久化、两步清空、损坏 JSON、脏数据清洗、排序平局 |
| 12 | 本局分享 | 海报像素 / 尺寸、文案、范围切换、键盘隔离、`N` 重绘、三种复制回退、真实 PNG 解码 1080×1440、系统分享成功 / 取消 / 失败回退、自动关闭 |
| 13 | 生涯分享 | 生涯海报与文案、主题重绘、PNG 文件名、关闭回到档案、无记录禁用 |
| 14 | 响应式 | 390×844 与 1024×768 下滚动宽度、元素矩形在视口内、雷达 / 飞行 / 瞄准 / 分数 / 敌机面板无重叠、手机雷达像素与按钮尺寸 |
| 15 | 纯逻辑、模型与文档 | 8 处局部命中示例、`segmentSphere` 入射点、云密度、元数据、难度配置、四份文档存在 / 长度 / 关键词 |
| 16 | 全程无异常与外部请求 | `pageErrors` 与 `externalRequests` 均为空 |

### 10.3 手工验证建议

- 双击 `index.html` 后故意不发任何按键：主菜单应无声音并显示「点击任意处开启背景音乐」；点击天空区域后应立刻听到配乐与引擎声。
- 在试玩中分别用鼠标与纯键盘完成：起飞 → 穿云 → 雷达指示方位 → 移动到敌机锁定 → 开火；按 `F` 观察自动掉头并锁定；被红色警示锁定后按 `C` 观察眼镜蛇机动清弹与按钮冷却。
- 故意让座舱 / 燃油 / 飞行员被命中，或连续被非致命命中两次，确认结算标题与底部按钮方向键切换、Enter 触发、分享弹层正常。
- 在手机或 DevTools 设备模式检查触屏拖拽瞄准与「眼镜蛇 / 开火」按钮；在夜间模式下打开分享弹层，确认海报配色与场景随 `N` 切换。

## 11. 已知约束与后续演进方向

### 11.1 现状约束

- 软件 3D 渲染基于 Canvas 2D 画家算法：面片按中心深度排序，极端相机位置下相邻面片可能偶发排序瑕疵（已通过甲板切条 + 贴花深度偏置、近平面裁剪缓解）；不提供真实阴影、反射或后处理。
- 玩家战机使用约 500–700 个面片，12 架敌机同屏时总提交面片约 2000+；低端集成显卡 / 软件光栅化下帧率会下降，但物理步长 `dt` 上限 0.1s 保证逻辑稳定。
- 音频必须由用户交互解锁；`file://` 下不同浏览器对 `localStorage` 持久化策略略有差异，失败时游戏静默降级为不保存。
- 敌机 AI 为追尾 / 预测提前量 / 规避脱离的轻量级模型，不具备地形利用、导弹或编队战术；难度差异主要体现在数量、同屏上限、火力与散布。
- 海报使用完整得意黑嵌入，`styles.css` 约 1.6MB；首屏初次解析略慢于子集字体，但完全离线可用。

### 11.2 后续演进方向

- 为敌机增加导弹 / 热诱弹与更丰富的编队战术，同时复用眼镜蛇机动与探测雷达框架。
- 引入飞机设计的更多可调参数（机翼形状、涂装编辑器、挂载方案）并将参数更深入映射到飞行模型，同时保证初始分数与规则不变。
- 增加手柄（Gamepad API）支持与可自定义键位；为分享海报增加更多主题模板与多语言切换。
- 在不破坏 `file://` 直接运行的前提下，将部分渲染热路径（顶点变换、裁剪）迁移到 TypedArray / WebGL，并保持无第三方依赖。

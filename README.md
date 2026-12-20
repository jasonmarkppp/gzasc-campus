# 广应科 · 肇庆校区校园漫游

从东校门出发，骑车去至善楼、到图书馆办借阅，或在操场和电脑队友打场夺旗赛。这个非官方单人项目使用 Three.js 与 WebGL 2，支持桌面键鼠和手机触控。游戏进度保存在本机浏览器。

[下载 v2.0.0 源码 ZIP](https://github.com/jasonmarkppp/gzasc-campus/releases/download/v2.0.0/gzasc-campus-2.0.0.zip) · [版本说明](https://github.com/jasonmarkppp/gzasc-campus/releases/tag/v2.0.0) · [玩法与操作](docs/PLAY.md) · [资源和构建说明](docs/ASSETS.md)

## 先选你要的文件

| 你想做什么 | 需要的文件 |
| --- | --- |
| 直接玩 | 解压作者分享的夸克完整交付包，双击最外层的 `index.html` |
| 查看或测试代码 | 下载本仓库，安装依赖后运行 `npm test` |
| 修改并运行完整校园 | 下载本仓库和同版本交付包，按下方步骤导入资源 |
| 修改模型或查看 4K 原图 | 打开交付包内的 Blender 工程、GLB 或 `4K/` 文件夹 |

GitHub 提供网页游戏源码、地点数据、构建工具与测试。约 971 MiB 的完整交付包由作者通过夸克网盘另行分享。模型、贴图、原声短片、图册和生成好的 HTML 都放在那份交付包中。获取素材请使用作者发布的分享链接。

## 本地运行

使用 **Node.js 24 LTS** 和自带的 npm。已下载源码 ZIP 的读者可直接进入解压后包含 `package.json` 的文件夹，从 `npm ci` 开始。

```sh
git clone https://github.com/jasonmarkppp/gzasc-campus.git
cd gzasc-campus
npm ci
npm test
```

将 `广应科肇庆校区-完整交付-v2.0.0.zip` 放到源码文件夹旁边，或把下面的路径改为文件所在位置。无需提前解压。

```sh
npm run assets -- "../广应科肇庆校区-完整交付-v2.0.0.zip"
npm run web
npm run preview
```

打开 [http://127.0.0.1:8937/](http://127.0.0.1:8937/)。按 `Ctrl+C` 关闭预览。修改源文件后，重新执行 `npm run web` 并刷新页面。预览服务只监听本机，可以用环境变量 `SOLO_PORT` 修改端口。

已有解压目录或同版本 `网页发布包.zip` 时，导入命令也可以直接指向它们。导入器仅接收清单中的 82 份素材，逐个检查大小和 SHA-256，忽略包内的网页代码。完整构建在本地进行，不需要在线站点、云端密钥或游戏服务器。

## 四种玩法

| 模式 | 目标 |
| --- | --- |
| 自由漫游 | 步行或骑车探索 40 个地点，切换第一和第三人称，收集 8 枚印章 |
| 早八抢单车 | 从东校门取车，经行政中心和科技广场，在 60 秒内赶到至善楼 |
| 新生报到 | 在东门、行政中心、图书馆和宿舍办理四个环节，东西区进度独立 |
| 操场夺旗 | 单挑或 3 对 3，和电脑角色争夺三面旗，按持有时间计分 |

主菜单还能打开 26 张 3840 × 2160 静帧、总平测距和约 16 秒的原声短片。自由漫游时可导出 4K 实机画面。实时渲染分辨率随设备性能变化。

## 构建与测试

| 命令 | 用途 |
| --- | --- |
| `npm test` | 无素材即可运行，检查地点搜索、单车、夺旗、存档、资源清单及导入逻辑 |
| `npm run test:full` | 导入后运行，增加真实地表、导航、碰撞、视角与玩法模拟 |
| `npm run web` | 生成静态站点 `site/`，通过 HTTP 或 HTTPS 访问 |
| `npm run build` | 同时生成 `site/` 和可直接双击的离线单页 `dist/index.html` |
| `npm run verify` | 在完整构建后校验 85 个网页文件、离线资源、4K 尺寸及实际模型解码 |
| `npm run package` | 在完整构建后校验并导出 `dist/网页发布包.zip`，再逐项回读检查 |

部署时只发布 `site/` 的内容。所有资源使用相对地址。`assets/`、`site/`、`dist/` 与本机配置已加入 Git 忽略列表。

## 从哪里开始改

| 位置 | 内容 |
| --- | --- |
| `src/home.html`、`src/start.js`、`src/solo.css` | 主菜单、模式选择、载入与返回 |
| `src/missions.mjs`、`src/field.mjs`、`src/activities.mjs` | 竞速、报到、夺旗、成绩卡及本地存档 |
| `src/body.mjs`、`src/routes.mjs`、`src/trail.mjs`、`src/chase.mjs` | 人物移动、路线、自动前进与相机碰撞 |
| `src/explore9.js`、`src/pedestrian9.js`、`src/student.mjs`、`src/bicycle.mjs` | 场景加载、角色、骨骼动作与自行车 |
| `src/atlas.*`、`src/places.mjs` | 图册、测距与地名别称 |
| `data/`、`scripts/`、`tests/` | 校区数据、打包工具与自动测试 |

## 复原范围和使用说明

项目按米建模，主要呈现公开资料中可辨认的一、二期室外空间。楼位、道路、高度和部分细节含估算。三、四期范围与竣工外观待核实，未建室内和地下空间。游戏中的距离和报到路线只供体验，实际情况以学校通知为准。

本仓库公开供阅读和交流，项目代码暂未指定开源许可证。第三方依赖保留各自的许可条款。有关素材、公开参考资料及授权范围，请见 [第三方说明](THIRD_PARTY.md)。

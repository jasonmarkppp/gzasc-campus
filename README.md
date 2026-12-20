# 广应科 · 肇庆校区校园漫游

**[MIT 开源](LICENSE) · [下载源码 ZIP](https://github.com/jasonmarkppp/gzasc-campus/releases/download/v2.0.1/gzasc-campus-2.0.1.zip) · [玩法与操作](docs/PLAY.md) · [参与开发](CONTRIBUTING.md) · [QQ 群与赞赏](#交流与赞赏)**

从广州应用科技学院肇庆校区东门出发，骑车赶一节早八，去图书馆办借阅，再到操场和电脑队友抢旗。这个非官方单人项目使用 Three.js 和 WebGL 2，支持电脑键鼠和手机触控，进度保存在本机浏览器。

![校园漫游主菜单，东校门前的校园向导和四种单人玩法](docs/screenshots/home.jpg)

## 逛一圈校园

| 自由漫游 | 早八抢单车 |
| :---: | :---: |
| [![从东校门出发，第三人称步行打卡](docs/screenshots/walk.jpg)](docs/screenshots/walk.jpg) | [![骑上单车，沿路线前往行政中心](docs/screenshots/ride.jpg)](docs/screenshots/ride.jpg) |
| 切换第一和第三人称，探索 40 处地标，收集 8 枚印章。 | 从东门取车，经过行政中心和科技广场，60 秒内赶到至善楼。 |
| **操场夺旗** | **新生报到** |
| [![操场上的三对三夺旗赛和 A、B、C 旗点](docs/screenshots/flags.jpg)](docs/screenshots/flags.jpg) | [![东校门、行政中心、图书馆、学思苑 A 四站报到纪念卡](docs/screenshots/welcome.jpg)](docs/screenshots/welcome.jpg) |
| 选单挑或 3 对 3，和电脑角色争夺三面旗，按持有时间计分。 | 办完四站手续，领取宿舍钥匙和纪念卡。东西区进度独立保存。 |

点击实机截图可看大图。主菜单还有 26 张 3840 × 2160 渲染图、总平测距和约 16 秒的原声短片。漫游时按 `C` 可以导出 4K 实机画面。

## 交流与赞赏

欢迎 [提 Issue](https://github.com/jasonmarkppp/gzasc-campus/issues/new/choose) 纠正校园细节，也欢迎 [Fork](https://github.com/jasonmarkppp/gzasc-campus/fork) 后提交 PR。第一次贡献可以从补一个地名别称开始，[贡献指南](CONTRIBUTING.md) 里有完整示例，无需先下载模型。

| QQ 交流群 | 为爱发电 · 支付宝赞赏 |
| :---: | :---: |
| <a href="docs/community/qq-group.png"><img src="docs/community/qq-group.png" alt="用 QQ 扫码加入校园漫游交流群" width="236"></a> | <a href="docs/community/alipay.jpg"><img src="docs/community/alipay.jpg" alt="用支付宝扫码自愿赞赏项目作者" width="188"></a> |
| 用 QQ 扫码，聊聊想去的地点和想玩的模式。 | [自愿支持作者](SUPPORT.md)，金额随意。游玩和参与开发均免费。 |

手机上可点开原图后保存，再用对应应用从相册识别。

## 先选你要的文件

| 你想做什么 | 需要的文件 |
| --- | --- |
| 直接玩 | 解压作者分享的夸克完整交付包，双击最外层的 `index.html` |
| 查看或测试代码 | 下载本仓库，安装依赖后运行 `npm test` |
| 修改并运行完整校园 | 下载 v2.0.1 源码和 v2.0.0 完整交付包，按下方步骤导入资源 |
| 修改模型或查看 4K 原图 | 打开交付包内的 Blender 工程、GLB 或 `4K/` 文件夹 |

GitHub 提供游戏源码、地点数据、构建工具与测试。约 971 MiB 的完整交付包由作者通过夸克网盘另行分享，包含模型、贴图、原声短片、图册和生成好的 HTML。**已有 v2.0.0 交付包可以直接复用。** 详见 [资源校验与构建说明](docs/ASSETS.md)。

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

已有解压目录或配套 `网页发布包.zip` 时，导入命令也可以直接指向它们。导入器仅接收清单中的 82 份素材，逐个检查大小和 SHA-256，忽略包内的网页代码。完整构建在本地进行，不需要在线站点、云端密钥或游戏服务器。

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

## MIT 许可证

仓库中的原创代码、构建脚本、测试、文档和项目原创数据按 [MIT 许可证](LICENSE) 开源。可以使用、修改、分发和商用，复制或分发软件及其实质性部分时请保留版权和许可声明。

第三方依赖遵循各自的许可证。单独分发的模型、贴图、音乐、视频，以及文档中的标识和二维码不随源码统一授权。详见 [第三方说明](THIRD_PARTY.md)。

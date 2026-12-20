# 一起完善校园漫游

欢迎提交 Pull Request（PR）。如果你第一次参与，可以先改一个同学们常用的地名别称。没有模型包也能运行搜索、存档、夺旗和单车的基础测试。

## 用网页修改文档

只想改错字或补充玩法说明？登录 GitHub 后，在浏览器里就能完成，无需安装 Node.js 或下载模型包。

1. 打开要修改的文件（例如 [玩法与操作](docs/PLAY.md)），点击铅笔图标。如果出现 **Fork this repository**，点击它，在自己账号下创建副本。
2. 编辑后点 **Preview** 检查排版，再点 **Commit changes...**，写明改动并按提示提交到新分支。
3. 在比较页面确认目标是 `jasonmarkppp/gzasc-campus` 的 `main` 分支，检查差异后点 **Create pull request**，填好说明再确认提交。

如果维护者建议修改，继续在自己副本的同一分支上提交，原 PR 就会自动更新。

## 第一次提交

1. [Fork 仓库](https://github.com/jasonmarkppp/gzasc-campus/fork)，把下面的 `YOUR_USERNAME` 换成你的 GitHub 用户名。
2. 使用 Node.js 24 和 npm，在本地新建一个分支并运行测试。

```sh
git clone https://github.com/YOUR_USERNAME/gzasc-campus.git
cd gzasc-campus
git switch -c improve/place-search
npm ci
npm test
```

3. 在 [src/places.mjs](src/places.mjs) 里找到 `nicknames`。例如，图书馆对应 `09`，已有「图书馆」「自习室」「借书」等关键词。补充经同学确认的常用叫法时，在 [tests/content.test.mjs](tests/content.test.mjs) 里加一条断言，检查能否找到正确地点。
4. 再跑一次 `npm test`。只提交与本次改动相关的文件。

```sh
git add src/places.mjs tests/content.test.mjs
git diff --cached
git commit -m "补充图书馆的搜索别称和测试"
git push -u origin improve/place-search
```

5. 打开 [提交 PR](https://github.com/jasonmarkppp/gzasc-campus/compare)，选择 **compare across forks**。目标选 `jasonmarkppp/gzasc-campus` 的 `main`，来源选你 Fork 中的分支。写清改动原因、效果和验证步骤。

## 想改地图或玩法

| 想改的内容 | 建议先看 | 怎么验证 |
| --- | --- | --- |
| 校园地名、图册说明 | [地点数据](data/buildings.json)、[取景点](data/shots.json) | 确认编号、显示名称和关联机位一致 |
| 单车和报到 | [任务逻辑](src/missions.mjs)、[交互](src/activities.mjs) | 分别测试东西区进度、计时、取车和重新开始 |
| 操场夺旗 | [夺旗规则](src/field.mjs) | 检查单挑、组队和同人数争夺时的计分 |
| 移动、路线和镜头 | [移动](src/body.mjs)、[导航](src/routes.mjs)、[相机](src/chase.mjs) | 写明起点、移动方向和触发问题的按键 |
| 首页和触控 | [菜单](src/home.html)、[交互](src/start.js)、[样式](src/solo.css) | 尽量提供桌面或手机截图，标注浏览器和屏幕尺寸 |

如果有 [v2.0.0 素材包](docs/ASSETS.md)，可在仓库根目录执行下面的完整检查。路径请换成实际文件位置。

```sh
npm run assets -- "../广应科肇庆校区-完整交付-v2.0.0.zip"
npm run test:full
npm run build
npm run verify
npm run preview
```

打开 [本机预览](http://127.0.0.1:8937/)，按 PR 里的步骤试一次。没有素材包也欢迎提交，在 PR 中写明已测和未测的部分即可。

## 反馈校园细节

可以直接 [提 Issue](https://github.com/jasonmarkppp/gzasc-campus/issues/new/choose)。例如「从东校门面向行政中心，沿右侧人行道走到第一个路口」，比「东门有点偏」更容易复现。若提供照片，请确认有权分享，并遮挡人脸、车牌、学号及其他个人信息。

## 提交范围和许可

- 一个 PR 尽量集中解决一个问题。较大改动可先开 Issue 讨论，避免重复工作。
- 请保留原始素材、交付 ZIP、构建结果、浏览器存档和本机配置在本地。可在 PR 说明中附必要的截图。
- 贡献的原创代码、测试、数据和文档按本项目 [MIT 许可证](LICENSE) 分发。引入第三方内容时，请说明来源和许可，并保留原有版权声明。
- 发现安全问题时，请勿在公开 Issue 或 PR 中粘贴密码、密钥或私人数据。

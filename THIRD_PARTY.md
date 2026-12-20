# 第三方组件与参考资料

## 运行时

- [Three.js](https://github.com/mrdoob/three.js) 0.180.0 使用 MIT 许可证，提供渲染、相机、骨骼与资源加载功能。
- [meshoptimizer](https://github.com/zeux/meshoptimizer) 1.3.0 使用 MIT 许可证，提供网格编码与解码。

构建脚本将[本项目的 MIT 许可证](LICENSE)和这两项依赖的完整许可证写到网页脚本与离线单页中。下方附有依赖的许可原文。构建工具 esbuild、sharp、yauzl 和 yazl 的版本由 `package-lock.json` 固定，许可信息随 npm 依赖提供。

## 公开建模参考

- [广州应用科技学院校园风景](https://www.gzasc.edu.cn/news/tsxy/xyfj.htm) 与 [肇庆校区航拍](https://www.gzasc.edu.cn/zs/info/1361/4351.htm) 用于对照外立面、校门和道路。
- [2026 普高入学指南](https://www.gzasc.edu.cn/zs/pdf/2026pugaoruxuezhinan.pdf) 第 26、27 页用于对照商业街和总平图。[学校全景](https://www.720yun.com/t/88vkbl7lg1y?scene_id=130167053) 用于对照设施。
- [Esri World Imagery](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer) 与 [Mapzen Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) 用于比对相对布局和周边高程。影像底图未随源码附送。
- 场景使用 [Poly Haven](https://polyhaven.com/license) 的 CC0 材质及环境光，包括 [Clean Asphalt](https://polyhaven.com/a/clean_asphalt)、[Grass Ground](https://polyhaven.com/a/grass_ground)、[Concrete Pavers 02](https://polyhaven.com/a/concrete_pavers_02)、[Concrete Floor 02](https://polyhaven.com/a/concrete_floor_02) 和 [Kloofendal 38d Partly Cloudy Pure Sky](https://polyhaven.com/a/kloofendal_38d_partly_cloudy_puresky)。

## 图片与素材

本项目为非官方独立制作。校名、标识、参考影像、单独提供的模型、视频和音乐的权利归相应权利人所有，请在另行传播或商用前确认所需授权。README 的游戏画面来自本项目实机截图。QQ 群码和支付宝赞赏码由维护者提供，用于联系和自愿支持。发布自己的派生项目时，建议更新或移除这两个入口，避免误导读者。

以下 MIT 文本分别对应标明的第三方组件。项目自己的许可见根目录 [LICENSE](LICENSE)。

## Three.js

```text
The MIT License

Copyright © 2010-2025 three.js authors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.
```

## meshoptimizer

```text
MIT License

Copyright (c) 2016-2026 Arseny Kapoulkine

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

# 插花游戏

一间可以慢慢创作的网页版 3D 花艺工作室。挑几枝花，拖动花朵调整高低和疏密，换一只花瓶，再从自己喜欢的角度拍下作品。三维花材和花器由 Three.js 实时建模，窗边光影和橡木桌面由 Blender Cycles 烘焙。

## 在线地址

https://evegoodevening.github.io/flower-arranging/

## 运行

需要 Node.js 20.19+ 或 22.12+。

```sh
npm ci
npm run dev
```

以终端输出的本地地址打开。需要指定端口时可用 `npm run dev -- --port 5174 --strictPort`。

```sh
npm test
npm run build
npm run preview
```

`npm test` 检查同一花头的瓣尖高度与间距、同种花枝的差异、自动摆放时的花茎避让、姿态与颜色的独立性、资源释放和旧草稿兼容性。`npm run build` 先做 TypeScript 检查，再将生产文件生成到 `dist/`。部署到 GitHub Pages 项目子目录时使用 `npm run build -- --base /flower-arranging/`。

界面适配桌面和手机。需要支持 WebGL 2 的现代浏览器，建议开启硬件加速。Google Fonts 不可用时使用系统字体。游戏运行和构建都无需安装 Blender。

## 离线版

运行 `npm run offline` 可生成 `output/插花游戏.html`。用支持 WebGL 2 的浏览器直接打开即可游玩。花材预览、纹理、脚本和许可声明都在文件里，使用系统字体，无需联网。离线文件与线上站点的收藏相互独立。不同浏览器对本地文件存储的支持有差异，重要作品建议下载高清图片。

## 截图

### 桌面工作台

![花材目录、3D 花束与花枝调整面板](docs/screenshots/desktop.png)

### 同色玫瑰

同一花色、同一朝向下的卷心、露蕊、含苞和重瓣玫瑰。对照图使用工作台的花头模型，隐藏了枝叶和花器。

<img src="docs/screenshots/variations.png" alt="四种同色玫瑰的花心和外瓣轮廓对照" width="560" />

连续添加 [八枝同色玫瑰](docs/screenshots/roses.png)，可以看到同一花形内的花瓣层数、开度、偏向和叶片也有差别。另有 [四种同色郁金香的侧视图](docs/screenshots/tulips.png)。

### 沉浸模式

![「落日花园」灵感花束的沉浸视图](docs/screenshots/immersive.png)

### 手机端

<img src="docs/screenshots/mobile.png" alt="手机端工作台与「月光白」灵感花束" width="390" />

## 玩法

- 点击花材卡片添加花枝。鼠标也可以把花拖到喜欢的位置。可选花园玫瑰、郁金香、波斯菊、绣球花、银莲花、小雏菊、满天星和尤加利。
- 点选花枝后拖动花朵改变姿态。在「调整花枝」面板中可以微调花色、高度、倾角、朝向和位置。手机上点选花朵会自动切换面板。
- 「换花形」依次切换同一花材的形态，保留颜色和位置。尤加利可「换枝形」。「再添一枝」保留花色，优先选用花束中较少见的花形。每枝的细节随作品保存，换色和刷新都保留原来的轮廓。
- 可以选用素白陶瓶、烟色玻璃、赤陶花器或褶影瓷瓶，搭配亚麻白、鼠尾草、浅玫瑰三种空间色调。下方的三束灵感作品均可继续编辑。
- 拖动空白处旋转视角，滚轮或双指缩放。选花后点「特写」或双击花朵看细节，点「全景」返回原来的视角。工具栏支持视角锁定、重置和沉浸模式。
- 用 `Ctrl/Cmd + Z` 撤销，`Ctrl/Cmd + Shift + Z` 或 `Ctrl/Cmd + Y` 重做，`Delete` 移除选中的花枝，`Esc` 退出特写或沉浸模式。清空和切换灵感花束也可以撤销。
- 在「保存作品」中可下载 1800 × 1800 PNG。全景会为整束花留出边距，特写会保留近景构图。收藏预览为 600 × 600 JPEG，再次打开作品可以重新构图并导出高清图。

每束最多 36 枝花材，收藏夹最多 12 件作品，撤销历史最多 60 步。草稿和收藏只保存在当前浏览器的 localStorage，清除浏览器数据会移除它们。浏览器禁用存储时仍可插花和下载图片。

## 实现位置

- `src/catalog.ts`、`src/composition.ts` 定义花材、形态、灵感作品和新增花枝的避让规则。旧草稿中完全相同的复制枝会获得可复现的独立花形，原有位置和花色不变。
- `src/botanicals.ts`、`src/blooms.ts`、`src/rose.ts`、`src/foliage.ts` 生成花瓣、花蕊、花萼、枝叶和穿过瓶口的花茎。
- `src/surfaces.ts` 按材质批量构造曲面。`src/materials.ts` 从本地纹理中提取花瓣、叶脉和陶土肌理。素材来源和生成提示词见 [材质说明](tools/materials.md)。
- `src/pottery.ts`、`src/room.ts`、`src/lens.ts` 处理花器、室内光影、桌面落瓣、遮蔽和景深。
- `src/studio.ts` 管理按需渲染、相机、拾取、花枝拖动、预览与图片导出。拖动和旋转时降低采样，停下后补绘一次清晰画面。静止时每边最多按 2 倍采样，整个画布最多约 250 万像素。
- `src/main.ts`、`src/storage.ts`、`index.html` 与 `src/style.css` 负责界面、操作历史、草稿和收藏。

## 制作素材与 Blender 工程

启动开发环境后，用同一浏览器访问开发地址下的 `/tools/catalog.html`。这个页面可以用游戏中的实际模型重新生成 15 张 WebP，保存到 `public/catalog/`。支持目录选择的浏览器可以一次写入全部文件，也可以逐张下载。更改花材、花器或预设后应更新相应图片。

在同一页面下载灵感花束的 GLB，有本地草稿时也可以下载「当前草稿」。GLB 包含独立花枝、花器、落瓣和贴图。下列命令使用 Blender 5 和 Cycles，在 GLB 同目录生成照片与打包贴图的可编辑工程。将路径换成实际下载位置。

```sh
blender -b --python tools/render_studio.py -- --bouquet /path/to/spring.glb --save
```

附加 `--draft` 可快速试渲染。脚本会重建窗帘、窗外树影、木桌、灯光和相机，并将花瓣的透光材质及玻璃瓶内的水转换为 Cycles 材质。离线渲染和游戏中的实时光影会有差异。开发工具和 Blender 工程均不进入网页构建。

单独运行以下命令可以重新烘焙工作台的墙面和橡木桌面。加 `--oak-only` 只生成桌面，加 `--draft` 时将预览写入 `dist/draft/`。

```sh
blender -b --python tools/render_studio.py
```

## 第三方声明

点击页面底部的「第三方许可」可打开完整声明弹窗，滚动阅读或通过「查看原文」打开文本文件。支持关闭按钮、Esc 或点击弹窗外部关闭；桌面与手机端均可使用，且不依赖 3D 工作台成功初始化。

版权与完整许可证见 [THIRD_PARTY_NOTICES.txt](public/THIRD_PARTY_NOTICES.txt)，包含 Three.js、Vite 随构建输出的运行时辅助代码，以及通过 Google Fonts 加载的 Inter 和 Noto Serif SC 字体；另列出仅用于开发的直接依赖。

`npm run build` 会将声明原样复制到 `dist/THIRD_PARTY_NOTICES.txt`，部署或再分发时请一并保留。字体文件由 Google Fonts 托管，不包含在 `dist/` 中。升级依赖或更换字体时，请根据锁文件和上游许可证同步更新声明。

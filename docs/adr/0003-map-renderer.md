# ADR-0003: 地图渲染器

- **状态**: 已接受
- **日期**: 2026-11-15
- **范围**: 地图模块
- **相关**: [ADR-0001 技术栈基线](0001-tech-stack.md), [地图数据模型](../design/map-model.md), [地图编辑器](../design/map-editor.md)

## 背景

Worlder 的地图是平面图片底图加矢量覆盖层:

- 底图是 PNG/JPG/WebP, 可能有 8K 以上, 需要分块加载.
- 上层是城市, 地标, 道路, 铁路, 航线, 等高线, 海岸线等矢量要素.
- 需要按缩放级别显示不同细节 (LOD), 标签避让, 点击地标弹出卡片.
- 需要地图编辑: 加点, 移动, 画线, 拖顶点, 吸附, 撤销.
- 线稿需要压感变宽.

地图不是真实经纬度地图, 不需要 Web Mercator, 地理瓦片服务或 GIS 投影.

## 决策

地图模块使用 OpenLayers.

## 理由

1. 自定义投影: `Projection` 可以用 `units: 'pixels'` 和 `extent: [0, 0, width, height]`, 和地图数据模型的左上角原点, y 向下, 图片像素坐标一致.
2. 内置编辑交互: `Draw`, `Modify`, `Snap`, `Select`, `Translate` 覆盖第一版的编辑需求, 不需要依赖第三方插件.
3. 标签和 LOD: `Style` 函数拿到 `resolution`, `Text` 支持 `declutter`, `offsetX/Y`, `rotation`, 适合按缩放显示不同要素和标签.
4. 大图底图: `ImageStatic`, `Zoomify`, `IIIF`, `TileImage` 覆盖单图和多级瓦片.
5. 渲染性能: Canvas 和 WebGL 渲染, `VectorSource` 可以按视口加载, `forEachFeatureAtPixel` 做点击和 hover.
6. TypeScript: 官方类型, 和现有栈匹配.
7. Electron 应用, 包体积不是主要限制.

## 备选

### Leaflet

更简单, 生态成熟, `CRS.Simple` 也能做平面地图. 但:

- 编辑要依赖 Leaflet.draw 或 Geoman.
- 标签避让要插件或自写.
- 大图瓦片要自己拼 URL 和坐标系.
- 要素多了以后要自己控制渲染.

适合只看图, 打点, 弹卡片的版本; 不适合作为地图编辑器的长期基础.

### MapLibre GL

WebGL 渲染和样式表达能力强, 但它是给经纬度和 Web Mercator 设计的. 把平面图片硬塞进去会有投影变形, 大图切片也不自然. 不选.

### PixiJS

渲染自由度和性能最好, 但平移, 缩放, 命中测试, 标签, 编辑交互都要自己写. 成本太高. 不选.

## 后果

正面:

- 编辑交互, 标签避让, 大图加载不用自己造.
- 数据模型和渲染坐标一致, 少一层转换.
- 以后要素变多, 有 WebGL 和按视口加载的余地.

代价:

- 学习曲线比 Leaflet 陡, 概念更多.
- 没有官方 React 绑定, 需要一层薄封装; 卡片用 React Overlay.
- 包体积更大, 但 Electron 应用里不是决定性因素.
- 压感变宽的线稿仍然要自定义 Canvas/SVG 渲染, OpenLayers 不直接提供.
- 卡片 "完全离开视口才关闭" 仍要自己实现.

## 后续

- 地图模块封装成独立组件, React 只管理容器, 卡片和工具栏.
- 数据模型的 `minZoom` 换算成 OpenLayers 的 `resolution` 范围.
- 先做压感线稿的渲染试验, 确认变宽路径或 ribbon polygon 方案.
- 大图导入时生成瓦片金字塔, 缓存放 `.worlder/cache/`.
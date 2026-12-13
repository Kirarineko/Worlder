# 地图数据模型

- **状态**: 第一版已实现, 大图和 LFS 延后
- **日期**: 2026-11-22
- **范围**: 图片地图, 矢量要素, 矢量线稿, 子地图, 卡片, Git LFS
- **相关**: [地图编辑器](map-editor.md), [ADR-0003 地图渲染器](../adr/0003-map-renderer.md), [文档管理总览](document-management.md)

## 实现说明

第一版实现了 `map.json`, 底图复制, GeoJSON 图层, 地标卡片和子地图导航. 与早期草案的差异:

- 要素关联文档使用 `doc` 字段保存世界相对路径, 暂未引入全世界的 `entryId` 索引.
- 绘制工具只生成点或线几何, 类型和图层含义在右侧属性栏里选择.
- 等高线暂不提供, 旧数据仍可读取, 新地图不再创建等高线图层.
- 底图使用 `ImageStatic` 直接加载, 暂不生成瓦片金字塔.
- 资源协议按流读取底图. 单边最多 32768 像素, 总计最多 67108864 像素. 超限的旧底图会跳过加载并显示提示, 矢量图层仍可使用.
- 线稿按 GeoJSON LineString 保存和编辑, 暂不支持压感 `widths` 和闭合平滑工具.
- 区域可以读取和显示, 暂不提供多边形绘制工具.
- 底图替换, LFS 和缓存缩略图暂未实现.
- 图层可见性写回 `map.json`, 与草案中的本地状态不同.

## 范围

第一版支持:

- 导入 PNG/JPG/WebP 作为底图.
- 矢量要素: 城市, 地标, 道路, 铁路, 航线, 区域 (第一版只读或导入).
- 矢量线稿: 等高线, 海岸线, 河流, 国界.
- 点击地标打开卡片, 跳转文档, 跳转子地图.
- 按缩放级别显示不同细节 (LOD).

第一版不做:

- 位图绘画层和位图笔刷. 见 [地图编辑器](map-editor.md).
- 高程图, DEM, 自动等高线, 山体阴影, 3D 地形.
- 从底图自动识别海岸线.
- 真实经纬度地图.

## 坐标

- 原点在左上角, x 向右, y 向下.
- 坐标单位是底图的参考像素, 不是屏幕像素.
- `extent` 定义地图坐标范围.
- `image.transform` 定义底图像素如何映射到地图坐标.
- 映射公式: `mapX = imageX * scaleX + offsetX`, `mapY = imageY * scaleY + offsetY`.
- 要素和线稿都使用地图坐标.
- 换底图时保持 `extent` 不变, 调整 `transform`, 地标不需要重新放置.
- 第一版不支持旋转和经纬度; 以后需要时加 `map.type` 和 `transform.rotation`.

## 创建与导入

创建地图:

1. 输入名称, 生成 slug 和稳定 ID.
2. 导入底图 PNG/JPG/WebP.
3. 读取图片宽高, 设置 `extent` 为图片参考尺寸.
4. 写入 `map.json`, 生成预览和分块缓存.
5. 如果世界启用了 LFS, 把底图加入 LFS.

换底图:

1. 保持 `extent` 不变.
2. 用 `transform` 对齐新图.
3. 清理旧的分块缓存.
4. 重新生成预览.

地图列表不写死在 `worlder.json`; 应用扫描 `maps/*/map.json`, 索引放 `.worlder/`.

## 目录

```text
maps/<map-slug>/
  map.json
  base.png              # Git LFS
  layers/
    cities.geojson
    landmarks.geojson
    roads.geojson
    railways.geojson
    routes.geojson
    lines.geojson
    regions.geojson
  strokes/
    contours.geojson
    coastlines.geojson
  styles/
    map.json
```

- `base.*` 用 Git LFS.
- `layers/` 放点, 线, 面要素.
- `strokes/` 放矢量线稿.
- `styles/` 放符号和 LOD 规则.
- 缩略图和分块缓存放 `.worlder/cache/`, 不进 Git.

## map.json

```json
{
  "schemaVersion": 1,
  "id": "01J...",
  "title": "世界地图",
  "type": "image",
  "image": {
    "path": "base.png",
    "width": 8192,
    "height": 6144,
    "transform": { "scaleX": 1, "scaleY": 1, "offsetX": 0, "offsetY": 0 }
  },
  "extent": { "width": 8192, "height": 6144 },
  "zoom": { "min": 0, "max": 6 },
  "notes": { "point": "", "line": "", "polygon": "" },
  "style": "styles/map.json",
  "layers": [
    { "id": "cities", "type": "features", "file": "layers/cities.geojson", "visible": true },
    { "id": "roads", "type": "features", "file": "layers/roads.geojson", "visible": true },
    { "id": "lines", "type": "features", "file": "layers/lines.geojson", "visible": true },
    { "id": "contours", "type": "strokes", "file": "strokes/contours.geojson", "visible": true }
  ]
}
```

- `id` 是稳定 ID, 用 ULID, 不用文件路径做引用.
- `type` 第一版只有 `image`; 以后可以加 `geo`.
- `layers` 的顺序就是渲染顺序.
- `visible` 是默认可见性, 用户改动写回 `map.json`.
- `notes` 是该地图的点, 线, 面三类通用笔记, 只用于编辑器提示, 不影响渲染.
- `style` 指向样式文件.
- `zoom` 是允许的缩放范围, 可以是小数.
- 路径都相对 `map.json` 所在目录.

## 要素

地图要素和文档条目分开:

- 文档条目是 "这个地点是什么".
- 地图要素是 "这个地点在这张地图上的出现".
- 同一个城市可以出现在世界地图和区域地图上, 两个要素用同一个 `entryId` 指向同一篇文档.
- 一个要素也可以不关联文档, 卡片显示 "创建条目".
- 第一版一个要素一个主文档; 多个相关文档用文档双链解决, 不做多文档数组.

示例:

```json
{
  "type": "Feature",
  "id": "01J...",
  "geometry": { "type": "Point", "coordinates": [4210, 1875] },
  "properties": {
    "kind": "city",
    "class": "capital",
    "name": "银城",
    "entryId": "01J...",
    "label": { "offset": [8, -8], "minZoom": 1, "priority": 10 },
    "subMaps": [
      { "mapId": "01J...", "label": "银城城区" }
    ]
  }
}
```

| 字段 | 说明 |
| --- | --- |
| `kind` | `city`, `landmark`, `road`, `rail`, `air`, `basic-line`, `region` |
| `class` | 由 `kind` 决定, 例如 `capital`, `city`, `town`, `village`; `basic-line` 没有等级 |
| `name` | 显示名称 |
| `entryId` | 关联的文档条目 ID, 可空 |
| `label` | 标签偏移, 最小缩放, 优先级和线要素 LOD 模式, 可空 |
| `subMaps` | 子地图列表, 可空 |

- 要素 ID 用稳定 ID, 不用数组下标.
- 一条线或一个面也是一个要素, `geometry` 用 `LineString` 或 `Polygon`.
- 要素按 ID 排序, 一个要素一行, 键顺序固定, 方便 Git diff.
- 加载时保留未知字段, 避免旧版本覆盖新字段.

## 线稿

第一版线稿用矢量, 不用位图.

```json
{
  "type": "Feature",
  "id": "01J...",
  "geometry": { "type": "LineString", "coordinates": [[0, 0], [120, 80], [240, 140], [0, 0]] },
  "properties": {
    "kind": "contour",
    "class": "default",
    "brush": "contour",
    "width": 2,
    "widths": [1.0, 1.1, 0.9, 1.0],
    "color": "#8a6a3a",
    "opacity": 1,
    "closed": true,
    "smoothing": 0.6
  }
}
```

- `kind`: `contour`, `coastline`, `river`, `border`.
- `widths` 可选, 与坐标点一一对应, 用来存压感宽度. 没有 `widths` 时用固定 `width`.
- `closed`: 等高线通常是闭合曲线; 闭合时首尾坐标相同.
- `smoothing`: 0 到 1, 平滑程度.
- 等高线是手绘的, 没有高程数据. 应用只提供闭合, 平滑, 等距偏移, 不验证等高线是否正确.
- 海岸线第一版只画线, 不自动填充陆地/海洋.

## 样式与 LOD

样式文件按 `kind` 和 `class` 配置:

```json
{
  "city": {
    "capital": { "minZoom": 0, "symbol": "city-capital", "size": 18 },
    "city": { "minZoom": 2, "symbol": "city", "size": 14 },
    "town": { "minZoom": 4, "symbol": "town", "size": 10 },
    "village": { "minZoom": 6, "symbol": "village", "size": 8 }
  },
  "road": {
    "highway": { "minZoom": 0, "width": 3, "color": "#b8860b" },
    "main": { "minZoom": 3, "width": 2, "color": "#e3b341" },
    "local": { "minZoom": 5, "width": 1, "color": "#ffffff" }
  },
  "contour": {
    "default": { "minZoom": 3, "width": 1.5, "color": "#8a6a3a" }
  }
}
```

- `minZoom` 是该 class 开始显示的最小缩放级别.
- 道路按等级着色: 高速深黄, 主干黄, 小路白.
- 铁路默认双色交错加描边: 干线黑白, 支线灰白.
- 作者只判断 class, 不写具体缩放数字.
- 没有 `class` 时用 `default`.
- 标签用 `label.minZoom` 和 `label.priority`; 第一版用 OpenLayers 的 `declutter` 加手动偏移.
- 线要素的 `label.lod` 有两种模式: `hide` 完全隐藏, `collapse` 收缩为 1px 线条; 默认 `hide`.
- LOD 隐藏标签时, 城市保留直径 3px 的小点, 普通地标不渲染图标.
- 线要素低于 `label.minZoom` 时按 `label.lod` 隐藏或收缩, 不再只隐藏文字.
- 符号第一版一个 class 一个图标, 大小随缩放调整; 以后再加多级图标.
- LOD 只控制矢量要素和线稿, 不给底图增加细节.

## 渲染器

第一版使用 OpenLayers, 见 [ADR-0003](../adr/0003-map-renderer.md).

- 自定义 `Projection`, `units: 'pixels'`, `extent: [0, 0, width, height]`, 和地图坐标一致.
- 内置 `Draw`, `Modify`, `Snap`, `Select`, `Translate`, 适合地图编辑.
- `Style` 函数拿到 `resolution`, `Text` 支持 `declutter`, 适合 LOD 和标签.
- `ImageStatic`, `Zoomify`, `IIIF`, `TileImage` 支持大底图.
- 数据模型保留 `minZoom`; 渲染时换算成 `resolution` 范围.
- 变宽线稿仍需自定义 Canvas/SVG 渲染, 见 [地图编辑器](map-editor.md).

MapLibre 更适合真实经纬度地图, 不适合这种平面图片.
Leaflet 更简单, 但编辑, 标签避让和大图瓦片要更多插件和自写代码, 不选.

## 缓存

以下都是派生数据, 放 `.worlder/cache/`, 不进 Git:

- 小于 4096px 的底图用 `ImageStatic` 直接加载; 更大的图生成分块金字塔, 用 `TileImage` 或 `Zoomify`.
- 子地图缩略图, 例如 512px 宽的 WebP.
- 地图索引和渲染临时数据.

底图或子地图改动后, 清理对应的缓存.

## 子地图与卡片

### 子地图

- 子地图是独立图片, 有自己的 `map.json`, 底图, 坐标, 图层, 线稿和样式.
- 子地图和父地图之间没有坐标映射, 只做导航.
- 父地图的要素用 `subMaps` 数组挂子地图, 一个地标可以挂多个.
- 打开子地图时压入导航栈, 面包屑显示 `世界地图 > 银城 > 王宫`.
- 返回时恢复父地图的视口和图层状态.
- 第一版在同一个地图面板切换, 不新开窗口.
- 子地图关系要校验循环.

### 卡片

- 点击地标打开, 锚定在地标上.
- 内容: 标题, 类型, 简介, 关联文档, 子地图缩略图.
- 简介取文档的摘要字段; 没有摘要时取正文前几行.
- 缩略图显示整张子地图, 用缓存的预览图, 不加载子地图全图.
- 缩略图由应用生成, 存 `.worlder/cache/`, 子地图改动后刷新.
- 多个子地图时显示缩略图列表, 每个缩略图对应一个子地图.
- 动作:
  - `聚焦`: 把当前地图放大到地标.
  - `进入子地图`: 切换到子地图全图.
  - 点缩略图: 在卡片里放大预览, 再进入子地图.
- 关闭规则:
  - 点地图空白处关闭.
  - 从地图空白处开始, 使用抓手工具并按住左键拖动时不关闭; 拖动结束仍按 "完全离开视口" 判断.
  - 使用抓手工具单击空白, 没有拖动时仍然关闭.
  - 卡片完全离开地图视口时关闭.
  - Escape, 关闭按钮, 点另一个地标, 切换地图, 进入编辑模式时关闭.
  - 点击卡片本身或地图控件不关闭.
  - 点击和拖动用位移阈值区分, 例如 4px.
  - 卡片比视口高时, 用锚点判断, 否则永远不会完全离开.
  - 打开时自动平移一次, 之后不要持续自动平移.
- 返回父地图时恢复视口, 默认不自动打开卡片.

## Git LFS

`.gitattributes`:

```text
maps/**/base.* filter=lfs diff=lfs merge=lfs -text
```

- 只对底图和未来位图图层用 LFS.
- GeoJSON, 样式, 图标不用 LFS.
- 世界创建或第一次导入底图时询问是否启用 LFS.
- 应用检测 `git lfs`; 最好和 Git 一起打包.
- 如果世界已经提交过大图, 后开 LFS 需要 `git lfs migrate import`.
- 历史视图要把 LFS 指针解析成缩略图.
- 远程 LFS 有存储和流量配额, 要提示用户, 并提供导出和备份.
- 缩略图和分块缓存放 `.worlder/cache/`, 不进 Git.

## 校验

加载和保存时检查:

- 坐标在地图范围内.
- 要素 ID 唯一且稳定.
- `entryId` 能解析到文档, 或明确为空.
- `subMaps[].mapId` 能解析到地图.
- 子地图没有循环.
- 图层文件存在, 样式引用存在.
- GeoJSON 合法, 要素顺序和键顺序稳定.
- 未知字段保留.

## 延后

- 位图绘画层, 位图笔刷, 橡皮, 涂抹, 填充.
- 高程图, DEM, 自动等高线, 山体阴影, 3D.
- 从底图自动识别海岸线.
- 海岸线的陆地/海洋填充.
- 真实经纬度地图.
- 多窗口.

# 内置图案素材预设（边框 / 花纹 / 蒙版）设计

日期：2026-12-21
分支：`feat/builtin-patterns`（基于 `feat/layer-parallax`）
状态：已确认方向（素材预设，类似图层预设；程序化生成矢量素材，无需手绘）

## 1. 目标

让用户不找图、不上传，直接在图片字段里挑选内置的边框、花纹、蒙版素材，选完后仍可继续用
现有图层 / 混合 / 透明度 / 全息 / 视差等能力调整。

- 图片效果（`image.path`）：边框、花纹两类彩色透明底素材，按现有图片通路出图。
- 图像蒙版（`imageMask.path`）：黑白蒙版素材，供图蒙版裁切。
- 法线贴图（`image.normalPath`）不提供素材预设（法线需数据编码，不在这批素材范围内）。
- 蒙版擦除（`maskErase.path`）仍是画笔入口，不提供预设。

素材全部由代码生成 SVG（几何曲线、渐变、对称图案），非手绘、无版权问题、任意缩放清晰；
同一种纹样参数化批量出变体。第一批覆盖：金色装饰边框、几何/科技边框、扭索纹、星芒、祥云、
青海波、菱形格、半调圆点、电路纹、星点、回纹、四角星徽等；蒙版为黑饰白底，默认 `line` 模式
即可只保留饰纹区域。

## 2. 方案

### 2.1 路径约定（schema 不升版本）

内置素材用虚拟路径 `builtin:<assetId>`，例如 `builtin:frame-deco-gold`。写入的仍是现有字符串
字段（`image.path` / `imageMask.path`），schema 字段与 `CURRENT_SCHEMA_VERSION = 10` 不变。
`@prismwright/schema` 导出：

- `BUILTIN_ASSET_PREFIX = "builtin:"`
- `isBuiltinAsset(rel: string): boolean`（仅前缀判定）

`collectFaceAssets` / `collectCardAssets` / `collectPackAssets` 跳过内置路径：内置素材随应用
携带，不进卡包资产清单，也不会被缺图检测、孤儿清理、模板/卡包打包（bundle）当成本地文件读写。

### 2.2 渲染端解析

`packages/card-renderer/src/v1/builtin-assets/`：

- `svg.ts`：SVG 文档包装与通用渐变 / 工具函数。
- `frames.ts` / `patterns.ts` / `masks.ts`：纯函数生成 SVG 字符串（同一输入恒得同一字符串）。
- `registry.ts`：`BUILTIN_ASSETS` 注册表（稳定 id、i18n 键、分类、SVG）。分类：
  `frame`（边框，image）、`pattern`（花纹，image）、`mask`（蒙版，mask）。
- `index.ts` 经 `@prismwright/renderer/v1` 导出 `BUILTIN_ASSETS`、`findBuiltinAsset`、
  `builtinAssetPath`、`builtinAssetSvg`、`isBuiltinAsset`、类型。
- 尺寸统一 640×896（卡面 5:7 比例，与默认卡面一致），`image` 类透明底，`mask` 类不透明白底黑饰。
- id 一经发布不改名（落盘跨会话引用）。

桌面端 `createResolveAsset`：遇到内置路径先从注册表取 SVG，做成 `Blob("image/svg+xml")` 的
object URL 交给 `TextureLoader`（与读文件路径同一段解码与 object URL 回收逻辑），不走
`packFs.readAssetBytes`；未知内置 id 走 `onMissing` + 抛错，由纹理缓存兜底。预览、缩略图、
PNG/GIF/WebM 导出与模板/卡包渲染共用同一 `resolveAsset`，无需各处特判。

### 2.3 编辑器界面

- 效果注册表 `FieldDescriptor` 增加 `builtinPresets?: "image" | "mask"`：
  - `image.path` → `"image"`；
  - `imageMask.path` → `"mask"`；
  - `image.normalPath` 不设（不显示入口）。
- `EffectStack` 的 `image` 字段行新增「素材预设」图标按钮（与上传/替换、清除并列），打开
  Radix Popover：按分类分组、三列缩略图网格（用素材 SVG 的 data URL 直接预览）、选中即写入
  `builtin:<id>` 路径并关闭弹层。当前路径为内置素材时，行内文件名显示素材名称。
- 文案走 `effect` 命名空间：`builtinAssets.*`（素材名、分类名、弹层标题 / 提示）。中英文键集合一致。

## 3. 非目标

- 不自带用户上传素材库 / 在线素材商店。
- 不做素材换色参数（现有混合模式、全息、渐变叠色等可在图层上继续调）。
- 不做法线贴图预设、不给蒙版擦除加预设。
- 不改变已上传图片的读取方式与既有卡包画面。

## 4. 测试与验收

- schema：`isBuiltinAsset` 前缀判定；`collectFaceAssets` 跳过 `builtin:` 路径（图片 / 蒙版 /
  法线 / 擦除）；普通路径收集不变。
- renderer：每个素材 id 唯一、以 `builtin:` 路径可查到、SVG 是合法以 `<svg` 开头并带
  `viewBox="0 0 500 700"` / width / height；image 类透明底、mask 类白底黑饰；`findBuiltinAsset`
  对未知 id 返回 null；SVG 长度合理。
- desktop：`resolveAsset` 内置路径不调用 `packFs.readAssetBytes`、加载 SVG blob、未知内置
  id 上报并抛出；i18n 中英键一致；typecheck / build 通过。
- 用户验收：图片效果 / 图像蒙版里打开预设弹层能看到分组缩略图；选择后卡面立即出现素材，可继续
  调混合 / 透明度 / 全息 / 视差；导出缩略图与 PNG/GIF/WebM 一致；旧卡包无变化。

## 5. 已知取舍

- 内置素材以虚拟路径落盘，老版本应用无法识别（会按缺图处理）；这是内置素材随应用版本走的
  自然结果，卡包本身不携带素材文件。
- SVG 经 `<img>`/TextureLoader 栅格化到 640×896，细节足够卡面预览与导出；若后续需要更大分辨率
  可在注册表统一调尺寸。
- 蒙版素材为白底黑饰，配合默认 `line` 模式（暗部出图）即只保留饰纹；用户仍可切 `fill` /
  `invert` 得到反相效果。

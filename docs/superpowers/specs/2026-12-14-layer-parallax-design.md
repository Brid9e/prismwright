# 图层视差与距离感 — 设计

日期：2026-12-14
分支：`feat/layer-parallax`（基于 `feat/holo-presets`）
视觉参考：`tools/layer-parallax-preview.html`（本地 demo，未入库）

## 1. 背景

用户在图层层面想要「晃动时一层层错开」的层次感/视差感，并希望可设置「距离感」来做背景的空间感。
「阻尼」不是准确叫法（那是弹簧的衰减/回弹）；这里做的是：

- **视差**：卡片倾斜/摆动时，图层内容相对卡面平移，逐层不同幅度/方向；
- **距离感**：近大远小（层内容缩放），与视差配合形成前后景。

先做了 demo（`tools/layer-parallax-preview.html`）确认手感，再按本设计接入编辑器。

## 2. 目标

1. `Layer` 新增两个 additive 字段（默认 0 = 现状，旧卡逐像素不变，不升 schemaVersion）：
   - `parallax: number`（−1～1）：倾斜时的位移方向与幅度；
   - `distance: number`（−1～1）：近大远小（静态缩放，正 = 更近/放大，负 = 更远/缩小）。
2. 驱动来自已有的 `tilt`：交互视图的拖动 / 空闲摆动、离屏帧渲染的 `exportSway`（GIF / WebM）。
   平放 / 静帧（tilt = 0）时视差位移为 0；距离缩放是静态的（与 demo 一致）。
3. 倾斜时各层内容在卡面轮廓内平移/缩放，不溢出卡边；卡面圆角轮廓与各类蒙版/擦除保持固定在
   卡面空间（内容在固定的窗口里动）。
4. UI：右下图层面板选中层属性区增加「视差」「距离感」两个滑块（与混合模式 / 透明度同组）；
   无选中 / 调整层 / 锁定层时禁用，与现有控件一致。
5. 模板 / 预览哈希自动覆盖（字段在 `Layer` 上）；无额外资源、无新效果种类。

## 3. 非目标

- 不做真实的 3D z 深度 / 透视相机（不移动网格、不改 `LAYER_Z_STEP`）；用层内 UV 变换模拟。
- 不做弹簧阻尼 / 惯性延迟（跟随现有 tilt 的既有弹簧/平滑）。
- 不做蒙版 / 擦除的随动视差（它们固定在卡面空间）；不做祖先组的视差继承（字段只作用于本层自身内容）。
- 不改平放缩略图 / 静态 PNG 的既有画面（无 tilt 时视差为 0；distance 默认 0）。
- 不把这两个值写进图层预设配方（可后续扩展）。

## 4. 行为与数值（对齐 demo）

- 归一化倾斜：`nx = sin(clamp(tiltY, ±TILT_MAX)) / sin(TILT_MAX)`、`ny` 同理（`TILT_MAX` = 50°，
  即卡面可倾斜上限）。整个倾斜范围内随角度单调增长，不在 14° 处提前封顶；只有达到最大倾角才封顶。
  位移幅度仍对齐 demo：最大倾角时水平 28/480、垂直 18/672。
- 位移（UV，卡宽/卡高比例）：
  `offset = vec2(nx * parallax * 28/480, -ny * parallax * 18/672)`。
  demo 里指针/卡片倾斜方向与 app 的 tilt 符号对上：app 拖右 → `tilt.y` 正 → 内容向右；
  app 拖下 → `tilt.x` 正 → 内容向下。负 `parallax` 反向。
- 缩放：`scale = 1 + distance * 0.12`（distance −1..1 → 0.88..1.12）。与 demo 一致（demo 背景另有
  出血基础缩放，app 里不内置；背景层设负距离可能露下层，可由用户调整图片 scale 或只调视差）。
- 内容采样坐标：`pUv = (vUv - 0.5) / max(scale, 0.1) + 0.5 - offset`；**只**用于内容与效果：
  - 图片采样 / 文字采样 / 全息相位 / 渐变 / 网格 / 摩尔纹 / 光泽 / bump 法线 / 调色板取内容
    （tint / shadow 对背景图的采样）；
  - 卡面圆角遮罩 `card`、本层 / 祖先的蒙版、擦除、`imageMask` / `presetMask` 仍用原始 `vUv`
    （固定在卡面空间）。
- 卡背 / 翻面：`tilt.y` 是翻面角；视差用「相对当前朝外面的静止角」的偏差：
  背面 `tilt.y − π`，正面 `tilt.y − landed`（`landed` 是 0 或 2π），避免翻面后偏移爆炸。
- 离屏帧渲染：`renderPng(time, tilt)` 每帧按传入 tilt 设置各层 uniform；无 tilt 时偏移 0。

## 5. 实现位置

| 文件 | 改动 |
|---|---|
| `packages/card-schema/src/types.ts` / `schema.ts` | `Layer.parallax` / `Layer.distance`（−1..1，默认 0） |
| `packages/card-renderer/src/v1/parallax.ts`（新） | 纯函数：倾斜归一化、UV 位移、缩放；常量与 demo 对齐 |
| `packages/card-renderer/src/v1/shaders/layer.ts` | 声明 `uParallax` / `uParallaxScale`；main 里算 `pUv`；内容/效果采样改用 `pUv`；蒙版/轮廓保持 `vUv` |
| `packages/card-renderer/src/v1/materials/layer-material.ts` | 新 uniform 默认值（0,0 / 1） |
| `packages/card-renderer/src/v1/card-view.ts` | 保存每层 parallax / distance；每帧按当前可见面 tilt 更新该面各层材质 uniform |
| `packages/card-renderer/src/v1/frame-renderer.ts` | 保存每层 parallax / distance；`renderPng` 按 tilt 设置 uniform |
| `apps/desktop/src/features/layers/LayerDetail.tsx` | 效果栈下方加「视差与距离」分组：视差 / 距离感两个滑块（同现有禁用条件） |
| `apps/desktop/src/i18n/locales/{zh-CN,en}/layer.json` | `field.parallax` / `field.distance` |

## 6. 测试与验收

- schema：`LayerSchema.parse({id})` 默认 `parallax=0`、`distance=0`；范围 −1..1 拒绝越界；旧系列解析不变。
- renderer：`parallax.ts` 纯函数（±1 饱和、符号、位移/缩放数值）；layer 着色器含 `uParallax` / `pUv`
  且 card mask 仍用 vUv；材质默认 uniform；既有测试全绿。
- desktop：LayerList 控件禁用/更新（SSR 冒烟可选）；i18n keys；既有测试全绿。
- 手工验收（用户）：选中某层调「视差」后倾斜/摆动力度不同；调「距离感」层内容变大/变小；不同层
  数值不同 → 晃动有层次与空间感；蒙版/卡边不溢出；预览 / 缩略图 / PNG / GIF / WebM 一致；
  `parallax=distance=0` 或旧系列与改前画面一致。

## 7. 已知取舍

- 视差是 2D 位移 + 缩放（非真 3D）；与 demo 一致，稳定且不引入穿插/裁剪问题。
- 蒙版固定在卡面、不随内容移动——视觉上是「内容在固定的蒙版窗口里浮动」；需要蒙版跟随的用户
  可暂时不用该层蒙版（后续可加开关）。
- 背景图负距离缩小时可能露出下层/卡底；与 demo 相同，由用户自行搭配。
- 组 / 父层的视差不传给子层（字段只作用本层），后续如需要可做祖先累加。

# 图层视差与距离感 — 实现计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** 每个图层可设「视差」与「距离感」：卡片倾斜/摆动时图层内容按各自数值平移/缩放，形成分层视差与背景空间感；默认 0 不改旧画面。

**Architecture:** `Layer` 加两个 additive 字段；层材质加 `uParallax` / `uParallaxScale`，片元里把内容/效果的采样坐标换成 `pUv`（卡面轮廓与蒙版仍用 `vUv`）；交互视图与帧渲染器按 tilt 每帧/每帧写 uniform（数值常量对齐 `tools/layer-parallax-preview.html`）。

**Tech Stack:** TypeScript、Zod、three.js/GLSL、React、zustand、vitest。

**Spec:** `docs/superpowers/specs/2026-12-14-layer-parallax-design.md`

## Global Constraints

- `Layer.parallax` / `Layer.distance` 范围 −1..1，默认 0（additive default；不升 `CURRENT_SCHEMA_VERSION`，仍 10）。
- 默认 0 / 无 tilt 时旧画面逐像素不变；distance 是静态缩放（tilt=0 仍生效），parallax 只在 tilt 时位移。
- 只改内容与效果采样 UV；卡面圆角遮罩、蒙版、擦除保持在卡面空间 (vUv)。
- 数值常量与 demo 一致：`TILT_NORM = 0.25`、位移系数 `28/480` × / `18/672`、缩放系数 `0.12`。
- 蒙版/组继承不做；只作用本层自身内容。
- 每任务在本分支单独提交；不 push；不跑 dev；验证跑相关 vitest / typecheck / `pnpm build`；界面用户自验。

## Review Focus

- **默认 0 不变**：`parallax=0, distance=0` 时 `pUv ≡ vUv`，`scale = 1`，`offset = 0`，既有测试与画面不变。
- **蒙版/卡边固定**：`card` 圆角遮罩与全部 mask/erase 仍用 `vUv`；内容在卡面轮廓内移动，不溢出。
- **翻面/卡背**：视差用相对当前面的静止角的偏差（背面 `tilt.y − π`、正面 `tilt.y − landed`），翻面后不爆炸。
- **导出/预览一致**：`card-view` 与 `frame-renderer` 用同一套纯函数计算 offset / scale；GIF/WebM 摆动帧也带视差。
- **性能**：仅每帧写 uniform，无重建 / 额外 pass。

---

### Task 1: Schema — 图层视差 / 距离字段

**Files:**
- Modify: `packages/card-schema/src/types.ts`
- Modify: `packages/card-schema/src/schema.ts`
- Test: `packages/card-schema/src/__tests__/layer-parallax.test.ts`

**Interfaces:**
```ts
export interface Layer {
  // ...
  /** 视差：倾斜时本层内容相对卡面的位移（−1..1，正/负定方向）。默认 0。 */
  parallax: number
  /** 距离感：近大远小（−1..1；正更近放大、负更远缩小）。默认 0。 */
  distance: number
}
```
- `LayerSchema` 增加 `parallax: z.number().min(-1).max(1).default(0)`、`distance: ...`（additive default，不升版本）。
- 文档注释写清与 `tools/layer-parallax-preview.html` 的同名参数。

- [ ] Step 1 写失败测试：`LayerSchema.parse({id:"l"})` 默认 `parallax=0, distance=0`；±1 接受；1.1 / -1.1 拒绝；`CURRENT_SCHEMA_VERSION === 10`。
- [ ] Step 2 跑失败：`pnpm -F @prismwright/schema test -- layer-parallax`
- [ ] Step 3 实现；修既有断言 Layer 默认字段集/对象的测试（如 schema.test 等按报错处理）。
- [ ] Step 4 跑 `pnpm -F @prismwright/schema test && pnpm -F @prismwright/schema typecheck` 通过。
- [ ] Step 5 提交 `feat(schema): 图层视差与距离字段`

---

### Task 2: Renderer — 视差数学、着色器与材质

**Files:**
- Create: `packages/card-renderer/src/v1/parallax.ts`
- Modify: `packages/card-renderer/src/v1/shaders/layer.ts`
- Modify: `packages/card-renderer/src/v1/materials/layer-material.ts`
- Test: `packages/card-renderer/src/v1/__tests__/layer-parallax.test.ts`

**Interfaces（`parallax.ts`，纯函数）：**
```ts
export const PARALLAX_TILT_NORM = 0.25
export const PARALLAX_SHIFT_X = 28 / 480
export const PARALLAX_SHIFT_Y = 18 / 672
export const PARALLAX_SCALE = 0.12
export function parallaxOffset(tilt: { x: number; y: number }, parallax: number): [number, number]
  // nx = clamp(tilt.y / NORM, -1, 1); ny = clamp(tilt.x / NORM, -1, 1)
  // → [nx * parallax * SHIFT_X, -ny * parallax * SHIFT_Y]
export function parallaxScale(distance: number): number
  // 1 + clamp(distance, -1, 1) * SCALE
```
- 着色器：在 `LAYER_FRAGMENT` 声明 `uniform vec2 uParallax; uniform float uParallaxScale;`；
  `void main()` 开头（`bUv` 之前）：
  `vec2 pUv = (vUv - 0.5) / max(uParallaxScale, 0.1) + 0.5 - uParallax;`
  - 内容/效果采样改 `pUv`：`bUv = pUv`、bump 采样 `normalMapUv(pUv)` / `bumpHeightAt(pUv ± dv)`、图片块
    `vec2 p = (pUv - 0.5) * ...`、文字 `texture2D(uTextMap, pUv)`、`faceFrontSample(pUv)`、`baseFrontLum(pUv)`。
  - 保持 `vUv`：`card = roundedRectMask(vUv, ...)`、本层 `imageMask` / `presetMaskWeight` / `uLayerEraseMap`、
    祖先 mask/erase/gloss mask 的生成代码（它们本来就是固定卡面空间）。
- 材质：uniforms 增加 `uParallax: { value: new Vector2(0, 0) }`、`uParallaxScale: { value: 1 }`。

- [ ] Step 1 写失败测试：
  - `parallaxOffset({x:0,y:0}, 1)` = `[0,0]`；`parallaxOffset({x:0.25,y:0.25},1)` ≈ `[SHIFT_X, -SHIFT_Y]`（注意 y 符号：tilt.y 水平 → uOffset.x 正；tilt.x 竖向 → uOffset.y 负）；clamp 饱和；
  - `parallaxScale(0)=1`、`parallaxScale(1)=1.12`、`parallaxScale(-1)=0.88`；
  - 着色器包含 `uParallax` / `uParallaxScale` / `pUv`，并断言 `roundedRectMask(vUv` 仍用 vUv；
  - 材质默认 uniform 为 `(0,0)` 与 `1`。
- [ ] Step 2 跑失败：`pnpm -F @prismwright/renderer test -- layer-parallax`
- [ ] Step 3 实现；修既有 layer-shader 测试若断言确切文本（逐条核对）。
- [ ] Step 4 跑相关测试 + typecheck；用无头 WebGL 再编译一次 layer 片段（可选）。
- [ ] Step 5 提交 `feat(renderer): 图层视差着色器与材质 uniform`

---

### Task 3: Renderer — 交互视图 / 帧渲染器按 tilt 写入

**Files:**
- Modify: `packages/card-renderer/src/v1/card-view.ts`
- Modify: `packages/card-renderer/src/v1/frame-renderer.ts`
- Test: `packages/card-renderer/src/v1/__tests__/layer-parallax.test.ts`（补纯函数/辅助，如 `faceTiltDeviation`）

**改动：**
- `card-view.ts`：
  - `FaceParts` / `FaceStack` 增加 `parallax: number[]`、`distances: number[]`（与 `layers` 同序；`buildFace` 里收集 `layer.parallax` / `layer.distance`，`swapFace` 复制）。
  - 每帧 `loop` 在 `applyTilt()` 之后：算 `backNow` 与 `restY = backNow ? Math.PI : landed`；`devY = tilt.y - restY`；
    对当前可见 stack 的 `layerMats`，按 `parallaxOffset({ x: tilt.x, y: devY }, p)` 写 `uParallax`（Vector2）与
    `parallaxScale(dist)` 写 `uParallaxScale`。
  - 注意 `backNow` 与 backdrop-blend 路径里的可见面判定一致；只写可见 stack（另一面不画，不写也行）。
- `frame-renderer.ts`：
  - 循环里收集 `layerParallax: number[]`、`layerDistances: number[]`；
  - `renderPng` 里（设置完网格旋转之后、render 之前）对每个 `layerMats[i]` 写 `uParallax` / `uParallaxScale`
    （`tilt` 用传入的 `t`；`t.x`/`t.y` 直接作为 `{x,y}`）；无 tilt 时 offset 为 0，distance 仍生效。
- 不改无 tilt / 无 backdrop 的既有路径；不要让层材质重建。

- [ ] Step 1 写测试：可在 `parallax.ts` 加 `parallaxOffsetForFace(tilt, back, landed, p)` 纯函数并单测（背面用 π、正面用 landed）；或对 `card-view`/`frame-renderer` 源码断言 uniform 写入点。至少钉住纯函数。
- [ ] Step 2 跑失败
- [ ] Step 3 实现
- [ ] Step 4 跑 renderer 测试 + typecheck
- [ ] Step 5 提交 `feat(renderer): 视差跟随交互与导出倾斜`

---

### Task 4: Desktop — 图层面板滑块 + i18n

**Files:**
- Modify: `apps/desktop/src/features/layers/LayerList.tsx`
- Modify: `apps/desktop/src/i18n/locales/zh-CN/layer.json`、`en/layer.json`
- Test: `apps/desktop/src/features/layers/__tests__/`（SSR 冒烟可选；i18n keys 测试自动覆盖）

**改动：**
- `LayerList` 现有选中层属性区（blend + opacity 的 `grid grid-cols-2 gap-2 px-3 pb-2`）下再加一行同款
  `grid grid-cols-2 gap-2 px-3 pb-2`：
  - 左：`视差`（`t("field.parallax")`）+ `Slider` value `selectedLayer?.parallax ?? 0`，min -1 max 1 step 0.01，
    `ariaLabel={t("field.parallax")}`，`onChange` → `updateLayer(faceRef, id, { parallax })`；
  - 右：`距离感`（`t("field.distance")`）+ 同上 `distance`；
  - 禁用条件与 blend/opacity 一致：`!selectedLayer || selectedLayer.kind === "adjustment" || selectedLayer.locked`。
- i18n：`layer.json` `field` 增加 `parallax`: 视差 / Parallax、`distance`: 距离感 / Distance。
- 无选中层 / 调整层 / 锁定层时控件保留但禁用，面板高度不跳。

- [ ] Step 1 写测试（如 LayerList SSR / 现有测试读取文案；i18n keys 测试先跑失败）
- [ ] Step 2 实现
- [ ] Step 3 跑 desktop test + typecheck + `pnpm build`（含 `styleScale.test.ts`）
- [ ] Step 4 提交 `feat(editor): 图层视差与距离感滑块`

---

### Task 5: 全量验证

- [ ] `pnpm test`（schema + renderer + desktop 全绿）
- [ ] `pnpm -F @prismwright/desktop typecheck`、`pnpm build`
- [ ] 手工验收（用户）：选层调视差/距离感 → 倾斜/摆动有分层视差；不同层不同值有空间感；背景远、前景近；
      蒙版/卡边不溢出；预览/缩略图/PNG/GIF/WebM 一致；旧系列与默认 0 画面不变。
- [ ] 收尾：必要时记录常量调参点（`parallax.ts`）。

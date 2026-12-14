# 图层全息预设（Holo Presets on Layers）— 实现计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 在「渐变」效果面板里加 9 个图层级预设；选预设 = 把**当前图层**的现有效果栈（渐变 / 网格 / 摩尔纹 / 光泽 + 图层混合模式）设成配方，之后可微调；缺的能力补进现有功能（图层混合模式 6 项、光泽闪点 3 项），不另起一套全息膜。

**Architecture:** 预设 = 渲染器里的一张配方表（只写现有 + 补充后的现有参数）；`applyLayerPreset` 一次 commit 重写该层的 gradient / holoGrid / moire / gloss 并按配方改 `layer.blend` / `opacity`。混合模式补充用「画布快照 → 图层材质 backdrop 变体」只在需要时拆段渲染；光泽闪点补进 gloss 的 uniform / 着色器 / 滑杆。无卡面级字段、无 schemaVersion 变化。

**Tech Stack:** TypeScript、Zod、three.js GLSL（ES 1.00 → three GLSL3 转换）、React、zustand、vitest。

**Spec:** `docs/superpowers/specs/2026-12-14-layer-holo-presets-design.md`

## Global Constraints

- 不新增卡面级 `holoFilm` 字段 / 面板 / 独立渲染 pass；预设只作用于目标图层（`FaceRef` + `layerId`）。
- 预设只写现有参数与本计划补充到现有功能里的参数；**不存 preset id**，用参数匹配识别。
- `BlendMode` 新值 / `GlossParams.sparkle*` 都是 additive default：旧系列解析后画面逐像素不变；
  **不升 schemaVersion**（仍 10）。
- 现有 `add / normal / screen / multiply / shadow` 与 `sparkle = 0` 的路径 / 画面不变。
- 每个任务在 `feat/holo-presets` 分支单独提交；不 push；不跑 dev；验证跑相关 vitest / typecheck /
  `pnpm build`；界面由用户自验。
- 视觉参考 `tools/gloss-film-preview.html` 仅作观感对照；预设数值以现有特效能达到的观感为准。

## Review Focus

- **预设只动当前层**：`applyLayerPreset` 不得改其它图层 / 卡面；被配方覆盖的只有
  gradient / holoGrid / moire / gloss（其余 kind 与子层保留）；单次撤销。
- **旧画面不变**：`gloss.sparkle` 默认 0 时着色器走零贡献；新增 BlendMode 不参与旧卡路径；
  `CURRENT_SCHEMA_VERSION` 仍为 10。
- **底图快照混合**：无特殊混合图层必须仍是单次 `renderer.render`；有的话拆段顺序 / 快照时机 /
  可见性与 `autoClear` 恢复正确；画布 sRGB / 预乘 alpha / 透明底 / 圆角边缘与 color space 处理
  一致；卡背 / 翻面 / 玻璃 / 侧壁不丢。
- **GLSL ES 1.00 / three GLSL3**：循环 / 数组下标常量；不在 `common.ts` 引入未在 base/layer 两处
  声明的 uniform；新增定义须同步 base 与 layer 两个材质的 uniform 绑定。
- **预设匹配**：`matchLayerPreset` 逐项比较（浮点精确相等，值同源）；共享调色板的预设按完整
  参数区分；「已调整」不得误报。
- **界面守卫**：`styleScale.test.ts`、i18n keys 测试、既有组件/渲染器测试全绿。

---

### Task 1: Schema — BlendMode 6 个新值 + Gloss 闪点字段

**Files:**
- Modify: `packages/card-schema/src/types.ts`
- Modify: `packages/card-schema/src/schema.ts`
- Test: `packages/card-schema/src/__tests__/holo-layer-presets.test.ts`（或并入现有测试）

**Interfaces:**
```ts
export type BlendMode =
  | "add" | "normal" | "screen" | "multiply" | "shadow"
  | "overlay" | "color-dodge" | "hard-light" | "soft-light" | "exclusion" | "lighten"

export interface GlossParams {
  // ...现有字段...
  /** 闪点强度 0–1。默认 0（旧画面不变）。 */
  sparkle: number
  /** 闪点密度 0–1。默认 0.5。 */
  sparkleDensity: number
  /** 闪点大小倍率 0.5–2。默认 1。 */
  sparkleSize: number
}
```

- `BlendModeSchema` 增 6 个枚举值；`GlossParamsSchema` 增 3 个字段（`sparkle` 默认 0；
  `sparkleDensity` 0–1 默认 0.5；`sparkleSize` 0.5–2 默认 1）。
- `GlossParams` 类型 + `types.ts` 顶部「BlendMode 五个字面量联合」注释同步。

- [ ] **Step 1: 写失败测试**

- `BlendModeSchema.parse` 接受每个新值、拒绝未知；
- `GlossParamsSchema.parse({})` 含 `sparkle: 0, sparkleDensity: 0.5, sparkleSize: 1`，旧字段默认不变；
- 越界（sparkle 2 / density -1 / size 3）被拒；
- `CURRENT_SCHEMA_VERSION === 10`。

- [ ] **Step 2: 跑测试确认失败**：`pnpm -F @prismwright/schema test -- holo-layer-presets`

- [ ] **Step 3: 实现** 按上面改 types / schema；修正既有断言默认值对象 / 字段集合的测试。

- [ ] **Step 4: 跑测试确认通过**：schema test + typecheck。

- [ ] **Step 5: 提交** `feat(schema): 图层混合模式与光泽闪点字段`

---

### Task 2: 渲染器 — 光泽闪点（滑杆 / uniform / 着色器）

**Files:**
- Modify: `packages/card-renderer/src/v1/effects/registry.ts`
- Modify: `packages/card-renderer/src/v1/effects/uniforms.ts`
- Modify: `packages/card-renderer/src/v1/shaders/common.ts`
- Modify: `packages/card-renderer/src/v1/shaders/layer.ts`（若需要声明/调用点）
- Test: `packages/card-renderer/src/v1/__tests__/gloss-sparkle.test.ts`、现有 effects-uniforms / effects-registry / layer-shader 测试

**Interfaces:**
- `gloss.fields` 追加（注册表驱动 UI 自动出现）：
  - `sparkle` 0–1 step 0.01 precision 2，labelKey `gloss.sparkle`；
  - `sparkleDensity` 0–1 step 0.01 precision 2，labelKey `gloss.sparkleDensity`；
  - `sparkleSize` 0.5–2 step 0.01 precision 2，labelKey `gloss.sparkleSize`。
- `gloss.packUniforms` 追加 `sparkle` / `sparkleDensity` / `sparkleSize`。
- `EffectUniformArrays` 追加 `uGlossSparkle: number[]`、`uGlossSparkleDensity: number[]`、
  `uGlossSparkleSize: number[]`；`toEffectUniforms` 用 `fill(GLOSS_MAX, pack(glossItems, ...))`。
- `shaders/common.ts` 的 `GLSL_COMMON` 声明同名 uniform 数组；`glossBands` 内按槽位叠加闪点：
  - 哈希网格（卡面等比坐标 `uv*vec2(uAspect,1)`，与图层一致）；随机点位置 / 大小 / 亮度；
  - 亮度随 `viewX`（掠射）变化；`uGlossAsMask` 条目跳过；
  - 颜色用 `uGlossColor[g]`，贡献乘 `uGlossSparkle[g] * uGlossAlpha[g] * intensity`（强度 0 时
    完全零贡献）。
  - 不新建函数参数签名破坏既有 `glossBands(baseColor, uv, moireSum, viewX)`；需要的 `uAspect`
    在 base / layer 两处都已声明。
- 仅层材质调用 `glossBands`；不涉及 base 材质的新代码路径，但 uniform 数组由
  `toEffectUniformObjects` 自动绑定到两个材质。

- [ ] **Step 1: 写失败测试**
  - registry：`gloss` 的字段键含 3 项、`packUniforms` 输出 3 个新键；
  - uniforms：`toEffectUniforms` 在两条 gloss 下正确填数组（未占用槽位 0）；
  - shader：`GLSL_COMMON` 含 `uGlossSparkle` / sparkle 哈希网格与 `viewX` 项；`sparkle = 0` 时
    有早退 / 零贡献可断言（例如函数内 `if (float(g) < uGlossCount && uGlossAsMask[g] < 0.5)` 下
    `uGlossSparkle[g]` 乘法）；
  - 既有测试（effects-registry 字段白名单、layer-shader、gloss-color 等）按新增字段更新。

- [ ] **Step 2: 跑测试确认失败**：`pnpm -F @prismwright/renderer test -- gloss`

- [ ] **Step 3: 实现** 按上面；i18n 键 `effect.json` 的 gloss 新文案在 Task 6 一起补（本任务先让
  registry labelKey 就位，测试不校验 i18n）。

- [ ] **Step 4: 跑测试确认通过**：`pnpm -F @prismwright/renderer test -- gloss effects-registry effects-uniforms layer-shader`
  和 `pnpm -F @prismwright/renderer typecheck`。

- [ ] **Step 5: 提交** `feat(renderer): 光泽补充闪点参数`

---

### Task 3: 渲染器 — 图层混合模式（backdrop 快照混合）

**Files:**
- Modify: `packages/card-renderer/src/v1/three-bridge.ts`
- Modify: `packages/card-renderer/src/v1/mapping.ts`（如需 BlendName 相关）
- Create: `packages/card-renderer/src/v1/backdrop-blend.ts`（快照 + 分段编排 + blend code）
- Modify: `packages/card-renderer/src/v1/shaders/layer.ts`
- Modify: `packages/card-renderer/src/v1/materials/layer-material.ts`
- Modify: `packages/card-renderer/src/v1/card-view.ts`
- Modify: `packages/card-renderer/src/v1/frame-renderer.ts`
- Test: `packages/card-renderer/src/v1/__tests__/backdrop-blend.test.ts`、`layer-material` / `layer-shader` 测试

**Interfaces:**
```ts
// backdrop-blend.ts
export const BACKDROP_BLEND_MODES: readonly BlendMode[] // 6 个新值
export function isBackdropBlend(mode: BlendMode): boolean
export function backdropBlendCode(mode: BlendMode): number // 0..5（与 GLSL 分支一致）
export interface BackdropSnapshot { texture: Texture; resolution: Vector2 }
export function createBackdropSnapshot(): BackdropSnapshot
export function renderWithBackdropBlends(
  renderer: WebGLRenderer,
  scene: Scene,
  camera: Camera,
  items: ReadonlyArray<{ object: Object3D; blend: BlendMode }>, // 已按绘制序
  snapshot: BackdropSnapshot,
): void
```
- `three-bridge.ts`：`resolveBlending` 对新模式返回 `{ blending: NoBlending }`（由快照 pass 手动出
  最终颜色）；保留现有分支。
- `layer-material.ts`：`LayerMaterialParams` 增加可选 `backdrop?: { snapshot: BackdropSnapshot; mode: BlendMode }`；
  传入时：
  - `defines: { BACKDROP_BLEND: 1 }`、`blending: NoBlending`、`depthTest` 保持默认 true（或 false，
    实现时按段渲染无遮挡校验选中一种；计划取 `depthTest: false`，因为只画该层）；
  - uniforms `uBackdrop`（snapshot.texture）、`uResolution`（snapshot.resolution）、
    `uBackdropBlend`（code）；
  - 未传入时行为 / uniform / defines 与现在一致（老材质单测需覆盖）。
- `shaders/layer.ts`：`#ifdef BACKDROP_BLEND` 分支：
  - 声明上述 uniform；
  - 在最终 `outC`（线性）/ `outA` 之后：`bd = texture2D(uBackdrop, gl_FragCoord.xy / uResolution)`；
    canvas 快照是 sRGB 预乘（见 Review Focus）→ 按 alpha 还原底图 sRGB；`outC` 线性 → sRGB；
    按 `uBackdropBlend` 做 CSS 混合；按 `outA` 把结果与底图混合；结果 sRGB → 线性；alpha 用
    底图/本层 source-over；`gl_FragColor` 走 colorspace chunk 后按最终 alpha 预乘（或把颜色换算
    到「经 chunk 后为预乘 sRGB」的线性值——实现时二选一并单测钉住公式）。
  - 非 backdrop 路径逐字不变（`#else` 原 `gl_FragColor` 与原 include）。
- `backdrop-blend.ts` 编排：
  - 保存场景中所有对象的 `.visible` 与 `renderer.autoClear` / 当前 renderTarget；
  - `renderer.setRenderTarget(null)`、`autoClear = false`、手动 `clear()` 一次；
  - 遍历 items：连续普通项成段 → 设置可见性（仅该段、且快照时可见）→ `renderer.render(scene, camera)`；
  - 特殊项：更新 snapshot 尺寸到 drawing buffer（必要时重建 texture 并更新材质 uniform —
    快照纹理在材质创建时传入，尺寸变化用 `texture.image.width/height` + needsUpdate 或重建后
    重新绑定；实现时以“每帧 getDrawingBufferSize，尺寸变化时同步 snapshot 并更新 uniforms”为准）；
    `renderer.copyFramebufferToTexture(snapshot.texture)`；仅该对象可见 → `renderer.render(scene, camera)`；
  - 结束恢复可见性 / autoClear / renderTarget。
  - 无特殊项时调用方不调用本函数（保持原单次 render）。
- `frame-renderer.ts` / `card-view.ts` 集成：
  - 记录每层 blend（`FaceParts` / frame 循环里随 mesh 一起存 `blends: BlendMode[]`）；
  - 构建层材质时若 `isBackdropBlend(layer.blend)` 传入 `{ snapshot, mode }`；
  - 渲染时若有可见特殊层：按 renderOrder 组装 items（slab → base → layers → glass，只取当前
    可见面 / 可见项）调用 `renderWithBackdropBlends`；否则维持原 `renderer.render`。
  - `card-view`：正 / 背面各自 items（用当前可见 stack）；翻面 / 未揭晓 / slab 可见性沿用现有
    判定；`autoClear` 的默认值恢复由 helper 负责。

- [ ] **Step 1: 写失败测试**
  - `isBackdropBlend` / `backdropBlendCode`；
  - 材质：backdrop 变体有 `BACKDROP_BLEND` define、`NoBlending`、三个 uniform、shader 含
    blend 分支；普通材质无 define / 无额外 uniform 行为；
  - shader 含 6 个混合函数与快照采样 `uBackdrop` / `gl_FragCoord`；
  - `renderWithBackdropBlends` 用 fake renderer（复制 `holo-film-pass.test` 的方式）：
    普通项段渲染、特殊项前调用 `copyFramebufferToTexture`、特殊项单独渲染、autoClear /
    renderTarget / visible 恢复；
  - 卡背 / 翻面 / glass 组装 items 的判定（可抽纯函数 `buildBackdropItems` 单测）。
- [ ] **Step 2: 跑测试确认失败**
- [ ] **Step 3: 实现** 按上面；同步修既有 layer-material / layer-shader 测试。
- [ ] **Step 4: 跑测试确认通过**：renderer 相关测试 + typecheck。
- [ ] **Step 5: 提交** `feat(renderer): 图层混合模式支持底图快照混合`

---

### Task 4: 预设表（渲染器单一来源）

**Files:**
- Create: `packages/card-renderer/src/v1/effects/layer-presets.ts`
- Modify: `packages/card-renderer/src/v1/index.ts`
- Test: `packages/card-renderer/src/v1/__tests__/layer-presets.test.ts`

**Interfaces:**
```ts
export type LayerPresetId =
  | "holo" | "rainbow" | "gold" | "silver" | "npr"
  | "cosmos" | "laser" | "glitter" | "prism"
export interface LayerPresetDef {
  id: LayerPresetId
  colors: readonly ColorStop[]
  gradient: Omit<Partial<GradientParams>, "colors">
  holoGrid: Partial<HoloGridParams> | null
  moire: Partial<MoireParams> | null
  gloss: ReadonlyArray<Partial<GlossParams>>
  blend: BlendMode
  opacity: number
}
export const LAYER_PRESET_IDS: readonly LayerPresetId[]
export const LAYER_PRESETS: Record<LayerPresetId, LayerPresetDef>
export function layerPresetPatch(preset: LayerPresetId): {
  gradient: GradientParams
  holoGrid: HoloGridParams | null
  moire: MoireParams | null
  gloss: GlossParams[]
  blend: BlendMode
  opacity: number
} // 用 EFFECT_REGISTRY[kind].defaultParams() 补全并 + colors 过 schema 校验
export function matchLayerPreset(layer: Layer): LayerPresetId | null
```
- 9 个配方的色标来自预览 hsl 调色板（换算 hex）；gradient / holoGrid / moire / gloss 数值用现有
  schema 范围；gloss 用新 sparkle 字段表达闪点。
- `matchLayerPreset`：按 kind 抽取该层 gradient（首条）/ holoGrid（首条）/ moire（全部）/ gloss
  （全部）以及 `blend` / `opacity`，与每个 `layerPresetPatch` 的对应结果逐项 `===` 比较；
  全部一致返回 id；不一致或无匹配返回 null。
- 导出的 `layerPresetPatch` 会给出完整参数对象（不是 patch），方便 store 与匹配共用。

- [ ] **Step 1: 写失败测试**
  - 9 个 id 完整且与导出映射一致；
  - 每个配方参数过 schema（`GradientParamsSchema` / `HoloGridParamsSchema` / `MoireParamsSchema` /
    `GlossParamsSchema` 解析后与输入相等）；
  - 色标数 ≤ 8、都在 0..1；blend 是合法 BlendMode；
  - `matchLayerPreset`：把层设成 `layerPresetPatch(id)` 对应效果后匹配到 id；改任一参数 → null；
    多一个无关效果（imageMask）≠ 影响匹配（按设计只比较配方覆盖的 kind，需在实现里明确：
    额外 gloss/moire/holoGrid 条目是否影响匹配——按「配方覆盖的 kind 全部列表相等」判定；无关
    kind 不计）。
- [ ] **Step 2: 跑测试确认失败**
- [ ] **Step 3: 实现配方与匹配**（recipe 数值对齐预览；先给出一版，后续可调）。
- [ ] **Step 4: 跑测试 + typecheck**
- [ ] **Step 5: 提交** `feat(renderer): 图层全息预设配方表`

---

### Task 5: Store — `applyLayerPreset`

**Files:**
- Modify: `apps/desktop/src/store/packStore.ts`
- Test: `apps/desktop/src/store/__tests__/applyLayerPreset.test.ts`

**Interfaces:**
```ts
applyLayerPreset: (ref: FaceRef, layerId: string, preset: LayerPresetId) => void
```
- 在 `commit` 内：找到目标层（不存在 / 锁定 → 不提交、不写历史，沿用现有守卫口径）；
  - `layer.effects` 中移除所有 `gradient` / `holoGrid` / `moire` / `gloss` 条目；
  - 追加新的：`gradient`（`layerPresetPatch(preset).gradient` + 新 `id` + `enabled: true`）、
    按需 `holoGrid` / `moire` / `gloss*`（同上）；其它 kind 条目的对象 / 顺序保持原样（实现时
    过滤 + 追加，保留其它项相对顺序）；
  - `layer.blend = patch.blend`；`layer.opacity = patch.opacity`；`layer.holoAlpha = 1`。
- 单次 `commit`，无 mergeKey（一次一步撤销）。
- 不改 pack 其它字段、不改其它图层 / 卡面。

- [ ] **Step 1: 写失败测试**（沿用 updateFace/replaceFace 的 mock 方式）
  - 新图层（无效果）→ 应用后含 gradient + 配方其它效果、blend / opacity 正确；再 undo 回到原样；
  - 已有 image / imageMask / maskErase / 文字 et al：被保留、相对顺序不变；旧的 gradient /
    moire / gloss 被替换成配方；
  - 只改目标层：另一层不受影响；卡面底色 / finish 不变；
  - 锁定层：无变化、不增历史；
  - 不存在的 layerId：无变化。
- [ ] **Step 2: 跑测试确认失败**
- [ ] **Step 3: 实现**；import `layerPresetPatch` / `newId`。
- [ ] **Step 4: 跑测试 + typecheck**
- [ ] **Step 5: 提交** `feat(editor): 图层预设应用动作`

---

### Task 6: UI — 渐变面板预设行 + 图层面板混合模式 + i18n

**Files:**
- Modify: `apps/desktop/src/features/effects/EffectStack.tsx`（`EffectFields` / `EffectStack` 增加可选
  preset 回调与信息）
- Modify: `apps/desktop/src/features/layers/LayerDetail.tsx`（把 layer / ref 与 `applyLayerPreset`
  传下去；按现有结构）
- Modify: `apps/desktop/src/features/layers/LayerList.tsx`（`BLEND_MODES` 增 6 项）
- Modify: `apps/desktop/src/i18n/locales/zh-CN/effect.json`、`en/effect.json`
- Modify: `apps/desktop/src/i18n/locales/zh-CN/layer.json`、`en/layer.json`
- Test: 纯函数 / i18n keys 测试；组件 SSR 冒烟按现有写法（若有）

**UI 行为：**
- `EffectFields`（`kind === "gradient"` 且提供了 `preset` 信息时）在字段上方渲染预设行：
  `LAYER_PRESET_IDS` 的 chip（色条来自 `LAYER_PRESETS[id].colors` + 名称 `t(\`preset.${id}\`)`）；
  `matchLayerPreset(layer)` 命中时高亮；若命中为空但 `gradient.colors` 与某预设色标一致，显示
  「已调整」（再点该预设恢复）；点击 → `onApplyLayerPreset(id)`。
- `LayerDetail`：持有 `layer` / `ref`，传入 `onApplyLayerPreset = (id) => applyLayerPreset(ref, layer.id, id)`；
  渐变/网格/光泽面板继续走原有 `onUpdate`。
- `LayerList`：`BLEND_MODES` 加 `overlay / color-dodge / hard-light / soft-light / exclusion / lighten`；
  `layer.json` 补 6 个文案；`add` 中文文案由「叠加」改「相加」（避免与 overlay 重名，键不变）。
- i18n：
  - `effect.json`（zh/en）：`preset.{9 ids}` 名称；`gloss.sparkle / sparkleDensity / sparkleSize`；
  - `layer.json`（zh/en）：`blend.*` 6 项 + `add` 文案调整。
- 样式沿用现有 token（不要任意值尺寸 / 圆角 / 字号）；色条用内联 style 放颜色渐变。

- [ ] **Step 1: 写失败测试**
  - 组件测试若可用：把 `EffectFields` 喂一条 gradient + 假 layer/预设回调，断言预设 chip 存在；
    更稳妥的是把预设匹配 / 「已调整」判定抽纯函数测试（`matchLayerPreset` 已在 Task 4 测）。
  - i18n `keys.test.ts` 自动检查；缺键会红。
- [ ] **Step 2: 实现**
- [ ] **Step 3: 跑 desktop test / typecheck / `pnpm build`**（`styleScale.test.ts` 必须绿）
- [ ] **Step 4: 提交** `feat(editor): 渐变预设与图层混合模式界面`

---

### Task 7: 全量验证与手工验收

- [ ] **Step 1: 全量验证**
  - `pnpm test`（schema + renderer + desktop 全绿）
  - `pnpm -F @prismwright/desktop typecheck`、`pnpm build`
- [ ] **Step 2: 手工验收清单（交给用户）**
  1. 图层加渐变 → 预设行出现 9 个；逐个点击只改当前层；撤销一步恢复。
  2. 预设后：渐变/网格/摩尔纹/光泽/混合模式都可改；改过显示「已调整」；再点预设恢复。
  3. 图层混合模式下拉 6 个新模式生效，且按下方内容逐像素混合（含文字图层在下时的验证）。
  4. 光泽闪点滑块生效、倾斜变亮；sparkle=0 时旧卡画面不变。
  5. 9 个预设可辨认；卡背 / 翻面 / 玻璃 / 透明底 / 缩略图 / PNG / GIF / WebM 一致。
  6. 旧系列打开无 schemaVersion 变化、画面不变。
- [ ] **Step 3: 收尾** 记录实现中与预览的观感差异与调参点（配方表 / shader 常量）；提交。

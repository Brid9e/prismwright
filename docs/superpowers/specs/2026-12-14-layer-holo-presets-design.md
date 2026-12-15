# 图层全息预设（Holo Presets on Layers）— 设计

日期：2026-12-14
状态：待评审
分支：`feat/holo-presets`（基于 `feat/card-templates`）
范围仓：`D:\Code\cardbara-editor`
视觉参考：`tools/gloss-film-preview.html`（本地预览，未入库）

## 1. 背景与方向修正

先前的「卡面级全息膜」方案（`CardFace.holoFilm` + 独立参数表 + 独立的膜着色器 / 离屏 pass / 面板）
已废弃并撤除：它绕开了项目已有的图层效果栈（渐变 / 网格 / 摩尔纹 / 光泽 / 蒙版 / 图层混合），
相当于另起一套，用户已经实现的效果参数就失去了意义。

本设计改为**完全长在现有图层功能上**：

- **预设只是「渐变」效果里的一个快捷选项**；选预设 = 把**当前图层**的一套现有参数（渐变 +
  同一层上的网格 / 摩尔纹 / 光泽 + 图层混合模式 / 不透明度）设成这条预设的配方。预设跟随
  图层，不作用于其它图层，没有卡面级默认值。
- 选完预预设后，所有结果仍由普通的效果滑块 / 混合下拉承载，用户可以逐项继续微调。
- 现有效果做不到的地方，把能力**补进现有功能**（滑杆 / 选项 / 着色器），而不是另造一套参数
  或另一个独立效果系统。

## 2. 目标

1. 删除 / 不保留卡面级 `holoFilm`（本分支已不含它）；不新增「全息膜」独立效果种类与参数表。
2. 新增「图层全息预设」：在**渐变**效果面板里给出预设选项（9 个），点击后把当前图层的
   现有效果栈设成对应配方（一次撤销）。配方只使用 / 只写现有参数以及本设计补充到现有功能里
   的参数。
3. 预设跟随图层：只改选中图层；同一张卡的不同图层可以各选不同预设；不影响其它图层、卡面
   底色 / 表面 / 其它卡的设置。
4. 预设之后可自由微调：渐变、网格、摩尔纹、光泽、图层混合模式 / 不透明度都还是原来的滑杆；
   修改后能识别「已调整」，可再次点预设恢复。
5. 把预览里需要、现有功能没有的两类能力补进现有功能：
   - **图层混合模式**：补齐 `overlay / color-dodge / hard-light / soft-light / exclusion / lighten`
     （现有 `add / normal / screen / multiply / shadow` 保留），语义为与**其下方全部已绘制
     内容**逐像素混合（PS 语义），并保留透明 / 蒙版行为。
   - **光泽（gloss）的「闪点 / 星点」参数组**：把预览里的星点闪光做成光泽的补充字段
     （强度 / 密度 / 大小），随倾斜变亮；不新增效果种类。
6. 数据只用 additive default：新增的枚举值 / 参数默认不改变旧系列画面；**不升 schemaVersion**。

## 3. 非目标

- 不做卡面级全息膜字段 / 面板 / 独立渲染 pass / 独立参数表（废案不再回来）。
- 不新增「全息膜 / 膜」效果种类；不新增只服务于预设的隐藏参数（不存 `preset` 字段：
  预设身份由当前图层参数匹配配方得出）。
- 不做预设的自定义 / 保存 / 导入导出（内置配方；用户微调结果随图层保存）。
- 不做每张卡的蚀刻贴图或额外纹理资源（细纹 / 蚀刻用现有的 `holoGrid` / `moire` / 光泽）。
- 不改模板 / 预览哈希：预设落在图层参数（`Layer`）里，本来就被模板与 `cardRenderHash` 覆盖。
- 不重做现有混合模式（`add/normal/screen/multiply/shadow`）的语义与画面。

## 4. 预设 = 图层配方

### 4.1 配方表（渲染器单一来源）

新增 `packages/card-renderer/src/v1/effects/layer-presets.ts`（与 `EFFECT_REGISTRY` 同层，供 UI /
store / 渲染器 / 测试共用）：

```ts
export interface LayerPresetDef {
  id: LayerPresetId                     // 9 个，见下
  /** 渐变调色板（写进 gradient.colors；用户仍可用色标编辑器改）。 */
  colors: readonly ColorStop[]
  /** 渐变上的斜坡 / 相位参数（写进 gradient 的现有字段）。 */
  gradient: Partial<Omit<GradientParams, "colors">>
  /** 同层要加的网格 / 摩尔纹 / 光泽条目（null = 不用该项目）。 */
  holoGrid: Partial<HoloGridParams> | null
  moire: Partial<MoireParams> | null
  gloss: ReadonlyArray<Partial<GlossParams>> // 0–2 条（GLOSS_MAX=2）
  /** 图层混合模式与不透明度（写进 Layer.blend / Layer.opacity / holoAlpha）。 */
  blend: BlendMode
  opacity: number
}
export const LAYER_PRESET_IDS: readonly LayerPresetId[]
export const LAYER_PRESETS: Record<LayerPresetId, LayerPresetDef>
/** 当前图层是否匹配某个预设（用于面板高亮 / 已调整）。 */
export function matchLayerPreset(layer: Layer): LayerPresetId | null
```

9 个 id 与中文名（沿用预览的 9 个，全部用现有参数表达）：

| id | 中文 | 配方思路（现有能力） |
|---|---|---|
| `holo` | 全息 | 淡彩渐变斜坡 + 轻网格 + 轻摩尔纹 + 光泽（高光 + 闪点） + `color-dodge` |
| `rainbow` | 彩虹 | 暗彩虹渐变（高密度色带）+ 轻纹理 + `color-dodge` |
| `gold` | 金色蚀刻 | 金色渐变 + 重摩尔纹（刻线浮雕） + 光泽高光 + `hard-light` |
| `silver` | 银色蚀刻 | 银蓝渐变 + 重摩尔纹 + 光泽高光 + `hard-light` |
| `npr` | 平行膜 | 淡彩渐变 + 密 `holoGrid` 平行线（细纹） + 轻摩尔纹 + 轻闪点 + `color-dodge` |
| `cosmos` | 星河 | 深蓝紫渐变 + 强闪点 + 轻网格 + `color-dodge` |
| `laser` | 镭射 | 亮青蓝紫渐变 + 网格线 + 摩尔纹 + 闪点 + `color-dodge` |
| `glitter` | 闪点 | 暖白金色渐变 + 强闪点 + 轻摩尔纹 + `color-dodge` |
| `prism` | 虹彩蚀刻 | 暗彩虹渐变 + 重摩尔纹 + 网格 + `hard-light` |

- 具体数值（色标、渐变 mode/count/angle/twist/distortion/tiltGain/straight、网格/摩尔纹/光泽
  各字段、blend、opacity）在实现时给出，可对照预览微调；渲染公式与现有 `gradient` /
  `holoGrid` / `moire` / `gloss` 完全一致，不引入任何新渲染概念。
- 色标来自预览的 hsl 调色板（换算成 hex，换算方式同预览文件）；新增 cosmos / laser / glitter
  三套调色板。`prism` 与 `rainbow` 共用暗彩虹。

### 4.2 应用规则（`applyLayerPreset`）

在 `packStore` 新增动作 `applyLayerPreset(ref: FaceRef, layerId: string, presetId: LayerPresetId)`：

- 只操作目标图层（`ref` 的 face 上的 `layerId`），单次 `commit`（一步撤销，不走合并窗口）。
- 对目标图层内**被配方覆盖的 kind**：`gradient`（更新第一条；若不存在则新建）、`holoGrid`、
  `moire`、`gloss` 全部按配方重建（移除该层现有的这些 kind，追加配方给出的条目，带新 id）。
  其它 kind（`image` / `imageMask` / `maskPreset` / `maskErase` / 文字、子图层）原样保留，
  不移动、不修改。
- 写 `layer.blend = preset.blend`、`layer.opacity = preset.opacity`、`layer.holoAlpha = 1`；
  `holoMix` 保持默认 / 不改（纯膜层没有 image/text 时它不参与画面）。
- 预设只改这一层；不写卡面字段、不写其它图层、不改系列设置。
- 图层被锁定 / 目标是调整层等不可写情形沿用 store 现有守卫（静默拒绝或按现有动作口径）。
- 撤销一步恢复应用前（含混合模式、被替换的旧效果条目）。

### 4.3 识别「已调整 / 恢复预设」

- 不存 `preset` 字段。`matchLayerPreset(layer)` 把该层的 `gradient` 参数（含 colors）、
  `holoGrid` / `moire` / `gloss` 列表、`blend` / `opacity` 与每个配方逐项比较；完全一致才返回
  该 id（多个配方颜色相同时按完整参数区分）。
- 渐变面板的预设行高亮当前匹配的预设；若「颜色匹配某个预设但其它参数不同」显示「已调整」
  （恢复方式：再点一次该预设）；其它情况不高亮。**没有任何确认弹窗**（预设应用可撤销）。
- 实现上只做纯函数比较；不新增持久化状态。

## 5. 补充一：图层混合模式

### 5.1 枚举与 UI

- `BlendMode` / `BlendModeSchema` 增加：`"overlay" | "color-dodge" | "hard-light" | "soft-light" | "exclusion" | "lighten"`。
- `LayerList` 的 `BLEND_MODES` 增加这 6 项；`layer.json`（zh-CN / en）补 `blend.*` 文案：
  - overlay 叠加、color-dodge 颜色减淡、hard-light 强光、soft-light 柔光、exclusion 排除、
    lighten 变亮；
  - 现有 `add` 的中文「叠加」与 overlay 重名 → 只改展示文案为「相加」（键名 / 语义不变）。
- 语义：CSS / W3C 混合公式，作用于**已经绘制在下方的内容**（更下面的图层、卡面底色等）；
  图层自身的覆盖（alpha / 蒙版 / 擦除 / 不透明度）按 `结果 = mix(底图, blend(底图, 本层), 本层覆盖)`；
  混合在 **sRGB** 空间做（与参考预览的 CSS 混合一致）。
- 现有 `add / normal / screen / multiply / shadow` 的渲染路径与画面不变。

### 5.2 渲染实现：底图快照（backdrop snapshot）

overlay / hard-light / soft-light / color-dodge / exclusion / lighten 依赖底图像素值，WebGL 的
固定混合因子表达不了。为此新增一个**只在这些模式出现时启用**的渲染路径：

- 按图层原有绘制顺序（renderOrder）把渲染拆成段：
  1. 先把该特殊混合图层之前的对象正常画到目标（canvas）；
  2. `renderer.copyFramebufferToTexture` 把当前画布（sRGB，屏幕空间）拷进一张快照纹理；
  3. **只**画这个特殊图层，用图层材质的「backdrop 变体」：在片元里按
     `gl_FragCoord.xy / uResolution` 采样快照得到底图；本层颜色从线性转 sRGB，按混合公式算出
     结果，按本层 alpha 与底图覆盖混合，直接输出最终 sRGB（预乘 alpha）——该变体不接
     `colorspace_fragment`、材质用 `NoBlending`、`depthTest=false`；
  4. 继续正常绘制之后的图层 / 玻璃反射等（正常混合叠在结果上）。
- 因为采样是屏幕空间，位置对倾斜、透视、翻面天然成立；`card-view` 与 `frame-renderer` 共用
  一个小的编排助手（负责拆段 / 切可见性 / 快照 / 恢复 `autoClear` 与可见性）。
- 没有特殊混合图层时：仍是一次 `renderer.render(scene, camera)`，行为 / 成本与现在完全一致。
- 多个特殊混合图层：每个前面快照一次；同一张快照纹理复用（下一次快照覆盖上一次）。
- 图层材质的特殊变体：由 `createLayerMaterial` 增加可选参数（backdrop 模式 / 纹理 / 分辨率）
  生成；着色器尾部按宏分支输出（特殊变体不经 colorspace 转换）。混合函数与渲染器里现有
  GLSL 风格一致，sRGB 公式与 CSS 对齐。
- 边界：透明底 / 圆角 / 半透明图层的预乘与 alpha 语义按「底图 alpha 为 0 时结果退化为本层」
  处理；特殊图层 alpha ≈ 0 时 `discard`，不覆盖底图。详见 Review Focus。

## 6. 补充二：光泽的闪点 / 星点

- `GlossParams` 增加 additive 字段（默认不改变旧画面）：
  - `sparkle: number` — 强度 0–1，默认 **0**（0 = 没有闪点，旧系列逐像素不变）；
  - `sparkleDensity: number` — 密度 0–1，默认 0.5；
  - `sparkleSize: number` — 大小倍率 0.5–2，默认 1。
- 效果注册表 `gloss.fields` 追加三项（`效果面板自动出滑块`）；`packUniforms` / `EffectUniformArrays`
  / `uniform-binding` 增加 `uGlossSparkle*` 定长数组（`GLOSS_MAX` 槽位）与声明。
- 着色器：在光泽的「加光」里加入程序化星点 —— 以卡面 UV（等比空间）做哈希网格，随机位置 /
  大小 / 亮度；亮度随视角（`viewX` / 倾斜）变化，叠加到光带颜色上；`asMask` 条目跳过；
  跟随图层蒙版 / 不透明度 / 祖先裁剪（与光带同一路径）。
- 现有光泽条目的 `sparkle` 默认 0 → 光带数学完全不变。
- i18n：`effect.json` gloss 新增 `sparkle / sparkleDensity / sparkleSize` 文案（zh-CN / en）。
- 预设里的「闪点」由 `gloss` 条目的这三个参数 + 标签预设表达，不新建效果。

## 7. UI

- **渐变效果面板**（`EffectFields` 内 `kind === "gradient"` 时）顶部新增「预设」行：
  9 个带调色板色条的 chip（沿用预览风格的换行布局）；点击 → 父级调用
  `applyLayerPreset(faceRef, layerId, presetId)`；当前层匹配某预设时高亮；有调色板匹配但参数
  不同时显示「已调整」，再点一次预设即恢复。
  - `EffectStack` / `EffectFields` 新增可选回调（如 `onApplyLayerPreset`）与当前层信息（layer / ref）；
    不改变现有受控结构；卡面级效果栈（`scope = "face"`，当前 UI 主要用在图层）无 layer 时
    不显示预设行或按现有 scope 行为处理（现有渐变仍可挂卡面？实现时以 `layerId` 可得才显示）。
- **图层面板**：混合模式下拉增加 6 项（见 §5.1）。
- **光泽效果面板**：自动出现「闪点 / 闪点密度 / 闪点大小」三项（注册表驱动）。
- i18n：预设名称放 `effect` 或 `layer` 命名空间（与渐变/图层同源）；混合模式名在 `layer.json`；
  光泽字段在 `effect.json`；中英各一份。

## 8. 测试与验收

### 8.1 单元测试

- **schema**：`BlendModeSchema` 接受 6 个新值；`GlossParamsSchema` 新字段默认值（sparkle 0 等）；
  旧系列解析后默认值不改变既有字段。
- **渲染器**：
  - 混合公式 / code 映射 / layer 材质 backdrop 变体的 defines、uniforms、`NoBlending`；
  - 分段编排助手（无特殊混合时走单次渲染；有特殊混合时顺序为 正常段 → 快照 → 特殊层 →
    后续段；`autoClear` / 可见性恢复；背面 / 翻面 / 玻璃不丢）；
  - gloss 新 uniform 打包 / 绑定 / 着色器包含 sparkle 且 `sparkle=0` 时退出分支；
  - 预设表：9 个 id 完整、参数在 schema 范围内；
- **桌面端**：`applyLayerPreset` 单次撤销、只改目标层、其它 kind 保留、混合 / opacity 写入、
  锁定守卫；`matchLayerPreset` 命中 / 已调整；i18n keys 完整；既有测试全绿。
- **验证命令**：`pnpm -r test`、`pnpm -F @prismwright/desktop typecheck`、`pnpm build`。

### 8.2 手工验收清单（交给用户）

1. 选中图层 → 添加「渐变」→ 面板顶部出现 9 个预设；逐个点击：只有当前层变化，其它层不动；一次撤销可退。
2. 预设应用后，渐变 / 网格 / 摩尔纹 / 光泽滑块都能继续调；改过显示「已调整」；再点预设恢复。
3. 图层混合下拉出现 6 个新模式；把混合模式分别设为 overlay / color-dodge / hard-light 等时，
   该层确实按下方内容逐像素混合（把带文字的图层放在下面验证文字是否被正确混合）。
4. 光泽的闪点滑块生效、随倾斜变亮；强度为 0 时画面与改前一致。
5. 预设的 9 个观感（全息 / 彩虹 / 金色 / 银色 / 平行膜 / 星河 / 镭射 / 闪点 / 虹彩）可辨认。
6. 缩略图 / 预览 / PNG / GIF / WebM 与交互预览一致；卡背 / 翻面正常。
7. 旧系列（无新字段）打开画面逐像素不变；保存后无 schemaVersion 变化。

## 9. 已知取舍与风险

- **底图快照混合**是本设计风险最高的一块：需要处理 canvas 的 sRGB / 预乘 alpha、透明底、
  圆角边缘、多个特殊层的快照时机、卡背 / 翻面 / 玻璃的绘制顺序；且 `copyFramebufferToTexture`
  在 WebView2 / WKWebView 的可用性需实测（WebGL2 标准能力）。只有在使用新混合模式时才走该
  路径，普通卡零影响。
- **预设是现有效果的近似配方**：最终观感取决于 gap 补齐后的现有特效（渐变 / 网格 / 摩尔纹 /
  光泽 / 新混合模式），可能与 CSS 预览逐像素不同；实现时对照预览调配方数值。
- **预设会替换该层的 gradient / holoGrid / moire / gloss**（其它效果与子层保留），重复点预设
  会覆盖这四类的手工调整；可撤销，文档 / 提示文案要说明。
- **不存 `preset` id**：「已调整」按匹配判断；若用户把参数调成与另一个预设完全相同会被识别为
  后者（可接受）。共享调色板的预设（rainbow / prism）靠完整参数区分。
- **sparkle 是加光**：预览里的闪点是 color-dodge 压卡，这里是光泽加光（再由图层混合模式压到
  底图上）；观感近似，必要时在实现阶段往 gloss 里补光强 / 柔度参数，不另起效果。
- 本分支基于 `feat/card-templates`（模板功能尚未并 main）；两层最终一起合入时注意保留顺序。

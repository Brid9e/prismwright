# 卡面模板 — 实现计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 把一张卡的卡面视觉存成本地模板（应用数据目录），支持「从模板新建」与「套用到已有卡」，套用后继续编辑，素材自包含、按内容去重、可撤销。

**Architecture:** 模板 = `<appData>/templates/<id>/` 下的 `template.json`（元数据 + `CardFace`）+ `assets/` + 可选 `thumb.png`。素材拷贝与路径安全从 `.card` 单卡导入抽出共享函数；新建复用 `packStore.importCard`，套用走新的 `packStore.replaceCardFace`。Rust 只新增两个小命令（列目录 / 删目录）。

**Tech Stack:** TypeScript、Zod（`@prismwright/schema`）、React、zustand、Tauri 2（Rust 命令）、vitest、Rust 单元测试。

**Spec:** `docs/superpowers/specs/2026-12-14-card-templates-design.md`

## Global Constraints

- 模板只存 `CardFace`（`baseColor` / `finish` / `glassStrength` / `glassRoughness` / `glassTint` / `cornerRadius` / `layers`）与素材；**不存** `name` / `notes` / `rarity` / `num` / `id`。不改 `Card` / `CardFace` 字段，不升 `CURRENT_SCHEMA_VERSION`。
- 模板目录固定 `<appData>/templates/<id>/`；`id` 为 uuid 且同时是目录名，读写前校验 `[A-Za-z0-9-]{1,64}`。
- 素材路径安全复用 `assertSafeAssetPath`；套用先整体预检（路径合法、模板素材齐全），失败不写系列；拷贝中途失败把已写文件 `moveToTrash` 回滚。
- 新建卡与套用卡都必须经 `commit`（可撤销）；套用保留卡的身份字段。
- 每个任务在 `feat/card-templates` 分支单独提交；不 push；不启动 dev；验证跑相关 vitest / typecheck / `pnpm build`，Rust 改动用 `cargo check`；界面由用户自验。
- 模板弹窗状态集中在 `uiStore.templateDialog`；弹窗组件挂在 `App.tsx`（与 `BundleExportDialog` 同级）。

## Review Focus

- **路径安全**：模板目录来自应用数据目录，但 `template.json` 内容是可手改的；所有素材 `rel` 都过 `assertSafeAssetPath`，`id` 过字符集校验。
- **回滚**：套用素材失败不能留下改了一半的卡片或孤儿文件；系列内存数据不能动。
- **撤销**：从模板新建、套用到已有卡都必须一次 `Ctrl+Z` 恢复。
- **去重**：同一张模板反复套用，素材不重复堆积（同内容复用）；不同内容同名素材改存 `assets/imported/`。
- **隐藏款**：在「隐藏款」分组下从模板新建，卡进 `hiddenCards`；在「卡背」页签下落回普通列表。
- **容错**：单个坏模板跳过；没有模板目录 / 无 Tauri 时按空列表，不阻塞启动。
- **旧数据**：模板里的 face 走 `migrateCardFace` + `CardFaceSchema`；旧 schema 模板能读。
- **缩略图**：存模板时尽力复制 `.previews/<cardId>.png`；缺失不报错。

---

### Task 1: Rust 模板目录命令 + 前端桥

**Files:**
- Modify: `apps/desktop/src-tauri/src/commands.rs`
- Modify: `apps/desktop/src-tauri/src/lib.rs`
- Create: `apps/desktop/src/tauri/template-fs.ts`

**Interfaces:**
- Produces（前端）：`templateFs.listIds(): Promise<string[]>`、`templateFs.remove(id): Promise<void>`。
- Produces（Rust）：`list_template_ids`、`delete_template` 两个 `#[tauri::command]`；`valid_template_id(id) -> Result<(), String>`；`read_template_ids(dir: &Path) -> Vec<String>`。

- [ ] **Step 1: 写 Rust 失败测试**

在 `commands.rs` 的 `mod tests` 末尾加：

```rust
#[test]
fn template_id_accepts_uuid_and_rejects_traversal() {
    assert!(valid_template_id("3f1c0f0e-3b8c-4d1f-9d0a-2b7f5e6c8a11").is_ok());
    assert!(valid_template_id("../evil").is_err());
    assert!(valid_template_id("a/b").is_err());
    assert!(valid_template_id("").is_err());
    assert!(valid_template_id(&"a".repeat(65)).is_err());
}

#[test]
fn read_template_ids_keeps_valid_dirs_only() {
    let dir = unique_temp_dir("templates");
    fs::create_dir_all(dir.join("abc-123")).unwrap();
    fs::create_dir_all(dir.join(".hidden")).unwrap();
    fs::write(dir.join("file.txt"), "x").unwrap();
    fs::create_dir_all(dir.join("bad name")).unwrap();
    let mut ids = read_template_ids(&dir);
    ids.sort();
    assert_eq!(ids, vec!["abc-123".to_string()]);
    let _ = fs::remove_dir_all(&dir);
}
```

- [ ] **Step 2: 跑测试确认失败**

Run: `cd apps/desktop/src-tauri && cargo test template`
Expected: 编译失败（`valid_template_id` / `read_template_ids` 不存在）。

- [ ] **Step 3: 实现**

- `fn templates_dir(app: &AppHandle) -> Result<PathBuf, String>`：`app.path().app_data_dir()` + `join("templates")`（不创建；写盘路径由前端 `ensureDir` 建）。
- `fn valid_template_id(id: &str) -> Result<(), String>`：非空、长度 ≤ 64、全部为 ASCII 字母数字或 `-`。
- `fn read_template_ids(dir: &Path) -> Vec<String>`：目录不存在返回空；`read_dir` 只收目录，跳过以 `.` 开头的名字，`valid_template_id` 通过的收集后排序。
- `#[tauri::command] pub fn list_template_ids(app: AppHandle) -> Result<Vec<String>, String>`。
- `#[tauri::command] pub fn delete_template(app: AppHandle, id: String) -> Result<(), String>`：校验 id → `templates_dir` → `dir.join(id)` 不存在则 `Ok(())`，存在则 `fs::remove_dir_all`。
- `lib.rs` 的 `generate_handler!` 里注册两个命令（放在 `install_theme` 附近）。

- [ ] **Step 4: 写前端桥**

`apps/desktop/src/tauri/template-fs.ts`，参照 `theme-fs.ts`：

```ts
import { invoke } from "@tauri-apps/api/core"

/** 应用数据目录下的模板。与 `theme-fs.ts` 同构：只碰 `<appData>/templates`。 */
export const templateFs = {
  /** `templates/` 下的模板目录名（已校验字符集、排序）。 */
  listIds: (): Promise<string[]> => invoke("list_template_ids"),
  /** 删除一个模板目录。 */
  remove: (id: string): Promise<void> => invoke("delete_template", { id }),
}
```

- [ ] **Step 5: 验证**

Run: `cd apps/desktop/src-tauri && cargo test template && cargo check`
Run: `pnpm -F @prismwright/desktop typecheck`
Expected: 全绿。

- [ ] **Step 6: 提交**

```bash
git add apps/desktop/src-tauri/src/commands.rs apps/desktop/src-tauri/src/lib.rs apps/desktop/src/tauri/template-fs.ts
git commit -m "feat(templates): 新增模板目录命令与前端桥"
```

---

### Task 2: 抽出共享素材拷贝（`.card` 导入与模板共用）

**Files:**
- Create: `apps/desktop/src/features/bundle/copy-assets.ts`
- Modify: `apps/desktop/src/features/bundle/importCard.ts`
- Test: `apps/desktop/src/features/bundle/__tests__/copy-assets.test.ts`
- Test: 既有 `apps/desktop/src/features/bundle/__tests__/importCard.test.ts` / `apps/desktop/src/store/__tests__/importCard.test.ts` 保持通过

**Interfaces:**
- Produces：`assertSafeAssetPath(rel: string): void`；`copyCardAssetsIntoPack(sourceRoot: string, face: CardFace, packRoot: string): Promise<Map<string, string>>`。
  - 预检：`collectCardAssets(face)` 的每个 `rel` 过 `assertSafeAssetPath`，且 `pathExists(join(sourceRoot, rel))`，缺一个就抛错、不写任何文件。
  - 拷贝：目标 `join(packRoot, rel)` 不存在 → `copyAsset(join(sourceRoot, rel), packRoot, rel)`；存在且逐字节相同 → 复用；存在且不同 → `assets/imported/<uuid>-<basename(rel)>`。
  - 返回 `rel → 目标 rel` 映射（未改存的映射到自身）。
  - 失败：把本次新写入的相对路径逐个 `moveToTrash(packRoot, rel)` 后重新抛出。

- [ ] **Step 1: 写失败测试**

`copy-assets.test.ts`（沿用 `importCard.test.ts` 的 `packFs` mock 方式）覆盖：
- 目标无同名 → 按原路径复制，映射为恒等；
- 目标同名且字节相同 → 不再复制，映射恒等；
- 目标同名且字节不同 → 写入 `assets/imported/<uuid>-name` 并映射；
- 模板缺素材 → 抛错且 `copyAsset` 调用次数为 0；
- 路径含 `..` → 抛错；
- 中途 `copyAsset` 抛错 → 已写文件各调用一次 `moveToTrash`。

- [ ] **Step 2: 跑测试确认失败**

Run: `pnpm -F @prismwright/desktop test -- copy-assets`
Expected: FAIL（模块不存在）。

- [ ] **Step 3: 实现并改造 `importCard.ts`**

- 把 `assertSafeAssetPath`、`sameBytes`、拷贝 / 去重 / 回滚循环移入 `copy-assets.ts`。
- `importCard.ts` 的 `importCardBundle` 改为：
  ```ts
  const rootDir = await ensurePack(manifest)
  const mapping = await copyCardAssetsIntoPack(extracted.dir, card, rootDir)
  const hidden = manifest.card?.list === "hiddenCards"
  usePackStore.getState().importCard(remapAssetPaths(card, mapping), hidden)
  ```
  删除 `importCard.ts` 里原来的 `created` / `try…catch` 回滚代码（由共享函数负责）；`ensurePack`、`remapAssetPaths` 保留并导出不变。
- `sameBytes` / `assertSafeAssetPath` 若被别处引用，改为从 `copy-assets.ts` 导出。

- [ ] **Step 4: 跑测试确认通过**

Run: `pnpm -F @prismwright/desktop test -- copy-assets importCard`
Expected: 新旧测试全绿。

- [ ] **Step 5: 提交**

```bash
git add apps/desktop/src/features/bundle
git commit -m "refactor(bundle): 抽出共享的卡片素材拷贝"
```

---

### Task 3: `packStore.replaceCardFace`

**Files:**
- Modify: `apps/desktop/src/store/packStore.ts`（接口声明 + 实现）
- Test: `apps/desktop/src/store/__tests__/replaceFace.test.ts`

**Interfaces:**
- Produces：`replaceCardFace: (cardId: string, face: CardFace) => void`
  - 找不到卡：无操作、不入历史；
  - 保留 `id` / `num` / `name` / `notes` / `rarity`；
  - 写入 `face` 的七个视觉字段；`layers` 用 `cloneLayerDeep` 整棵重编 ID（沿用现有私有 helper）；
  - 一次 `commit`；若当前 `selectedLayerIds` / `selectedLayerId` 指向的层已不在新 face 中，清空/改选；
  - 不改 `selectedCardId`。

- [ ] **Step 1: 写失败测试**

`replaceFace.test.ts`：准备 `usePackStore` 的 pack（两张卡），记录旧图层 ID → 调 `replaceCardFace` → 断言身份字段不变、视觉字段等于传入 face、新图层 ID 与旧不同且层级保留；`undo()` 后恢复旧 face；对不存在的 `cardId` 调用不改变 `past` 长度；选中的旧层被清空。

- [ ] **Step 2: 跑测试确认失败**

Run: `pnpm -F @prismwright/desktop test -- replaceFace`
Expected: FAIL。

- [ ] **Step 3: 实现**

在 `PackState` 接口里 `importCard` 附近加声明与文档注释；实现：

```ts
replaceCardFace: (cardId, face) => {
  const { pack } = get()
  if (!pack) return
  const card = findCard(pack, cardId)
  if (!card) return
  const layers = face.layers.map((layer) => cloneLayerDeep(layer, layer.name))
  get().commit((d) => {
    const target = [...d.cards, ...d.hiddenCards].find((c) => c.id === cardId)
    if (!target) return
    target.baseColor = face.baseColor
    target.finish = face.finish
    target.glassStrength = face.glassStrength
    target.glassRoughness = face.glassRoughness
    target.glassTint = face.glassTint
    target.cornerRadius = face.cornerRadius
    target.layers = layers as typeof target.layers
  })
  const { selectedLayerIds, selectedLayerId } = get()
  const kept = selectedLayerIds.filter((id) => findLayerById(layers, id) !== null)
  if (kept.length !== selectedLayerIds.length || (selectedLayerId && !kept.includes(selectedLayerId))) {
    set({ selectedLayerIds: kept, selectedLayerId: kept[kept.length - 1] ?? null })
  }
}
```

（注意 `findCard` / `findLayerById` 的现有签名；`layers` 由 `cloneLayerDeep` 处理普通对象即可。）

- [ ] **Step 4: 跑测试确认通过**

Run: `pnpm -F @prismwright/desktop test -- replaceFace importCard`
Expected: 全绿。

- [ ] **Step 5: 提交**

```bash
git add apps/desktop/src/store/packStore.ts apps/desktop/src/store/__tests__/replaceFace.test.ts
git commit -m "feat(store): 支持用模板替换卡面"
```

---

### Task 4: 模板纯逻辑与存储 / 应用层

**Files:**
- Create: `apps/desktop/src/features/templates/template.ts`
- Create: `apps/desktop/src/features/templates/templates.ts`
- Test: `apps/desktop/src/features/templates/__tests__/template.test.ts`
- Test: `apps/desktop/src/features/templates/__tests__/templates.test.ts`

**Interfaces:**
- Produces（`template.ts`，纯）：
  ```ts
  export const TEMPLATE_FORMAT = "prismwright-template"
  export const TEMPLATE_VERSION = 1
  export const TEMPLATE_FILE = "template.json"
  export const TEMPLATE_THUMB = "thumb.png"
  export const TEMPLATE_DIR = "templates"

  export interface TemplateMeta { id: string; name: string; createdAt: string; schemaVersion: number }
  export interface CardTemplate { meta: TemplateMeta; face: CardFace }

  export function isTemplateId(id: string): boolean            // [A-Za-z0-9-]{1,64}
  export function faceFromCard(card: Card): CardFace            // 只留 7 个视觉字段，深拷贝
  export function buildTemplateJson(meta: TemplateMeta, face: CardFace): unknown
  export function parseTemplate(raw: unknown): CardTemplate | null   // 校验 + migrateCardFace + CardFaceSchema，坏数据返回 null
  export function cardFromTemplate(tpl: CardTemplate): Card     // id=newId(), num=0, name=tpl.meta.name, notes="", rarity="common"
  export function remapFaceAssets(face: CardFace, mapping: Map<string, string>): CardFace  // 复用 remapAssetPaths
  ```
- Produces（`templates.ts`，IO）：
  ```ts
  export async function templatesRoot(): Promise<string | null>
  export async function listTemplates(): Promise<CardTemplate[]>
  export async function saveTemplateFromCard(card: Card, name: string): Promise<CardTemplate>
  export async function renameTemplate(id: string, name: string): Promise<void>
  export async function deleteTemplate(id: string): Promise<void>
  export async function applyTemplateAsNewCard(tpl: CardTemplate, hidden: boolean): Promise<string | null>
  export async function applyTemplateToCard(tpl: CardTemplate, cardId: string): Promise<void>
  ```
- Consumes：`packFs`、`templateFs`、`appDataDir`、`usePackStore`（`rootDir`、`importCard`、`replaceCardFace`）、Task 2 的 `copyCardAssetsIntoPack`、Task 3 的 `replaceCardFace`。

- [ ] **Step 1: 写失败测试（纯逻辑）**

`template.test.ts`：
- `faceFromCard(card)` 的结果不含 `id` / `num` / `name` / `notes` / `rarity`，只含七个视觉字段，且修改结果不影响原卡（深拷贝）；
- `parseTemplate(buildTemplateJson(meta, face))` 回读相等；`format` 错 / `version` 非 1 / `face` 缺 `layers` / 非对象 → `null`；
- `parseTemplate` 能迁移一个带旧 `palette` 效果的 face（复用 schema 迁移测试里的样例）；
- `cardFromTemplate` 身份字段符合约定，`num` 为 0；
- `remapFaceAssets` 把图层 / 效果 / 图片路径替换掉。

- [ ] **Step 2: 写失败测试（IO）**

`templates.test.ts` mock `@tauri-apps/api/path` 的 `appDataDir`（返回 `/data`）、`packFs`、`templateFs`。参考 `store/__tests__/importCard.test.ts` 的 mock 方式。覆盖：
- `listTemplates`：`templateFs.listIds` 返回 `["a","b"]`，`readText` 给出一个合法、一个坏 JSON → 只返回合法的，按 `createdAt` 降序；
- `saveTemplateFromCard`：`ensureDir` 建模板目录、`copyAsset` 按 `collectCardAssets` 拷贝、`collectCardAssets` 为空时不调用；素材源缺失时跳过（`pathExists` 返回 false）；`.previews/<id>.png` 存在时拷成 `thumb.png`；最后 `writeTextAtomic` 写 `template.json`（解析后 face 等于 `faceFromCard`）；
- `renameTemplate`：重写 `template.json` 时只改 `name`；空名 / 超 60 抛错；
- `deleteTemplate`：调用 `templateFs.remove(id)`；非法 id 直接抛错不调用；
- `applyTemplateAsNewCard`：`copyCardAssetsIntoPack` 后 `importCard` 收到重映射后的卡（名称 = 模板名、稀有度 common、备注空）且 `hidden` 透传；素材缺失时抛错且不调用 `importCard`；
- `applyTemplateToCard`：`copyCardAssetsIntoPack` 后调用 `replaceCardFace(cardId, remappedFace)`；缺失素材时抛错且不调用 `replaceCardFace`；
- 无 Tauri（`appDataDir` 拒绝）：`templatesRoot()` 为 `null`，`listTemplates()` 返回 `[]`，保存抛明确错误。

- [ ] **Step 3: 跑测试确认失败**

Run: `pnpm -F @prismwright/desktop test -- template`
Expected: FAIL。

- [ ] **Step 4: 实现 `template.ts`**

- `faceFromCard`：`{ baseColor, finish, glassStrength, glassRoughness, glassTint, cornerRadius, layers: structuredClone(card.layers) }`，过 `CardFaceSchema.parse`。
- `parseTemplate`：检查 `format === TEMPLATE_FORMAT`、`version === TEMPLATE_VERSION`、`isTemplateId(id)`、`name` 为非空字符串、`face` 为对象；`CardFaceSchema.parse(migrateCardFace(face))`；任何异常返回 `null`。
- `buildTemplateJson`：`{ format, version, ...meta, face }`。
- `cardFromTemplate`：`{ ...structuredClone(tpl.face), id: newId(), num: 0, name: tpl.meta.name, notes: "", rarity: "common" }`，过 `CardSchema.parse`。

- [ ] **Step 5: 实现 `templates.ts`**

- `templatesRoot()`：`join(await appDataDir(), TEMPLATE_DIR)`，异常返回 `null`。
- `listTemplates()`：`templateFs.listIds()` → 每个 `readText(join(root, id, TEMPLATE_FILE))` → `JSON.parse` → `parseTemplate`；逐条 `try/catch`，坏的跳过；按 `meta.createdAt` 降序。
- `saveTemplateFromCard(card, name)`：
  1. `name = name.trim()`；空或 > 60 抛错；
  2. `root = await templatesRoot()`，为 null 抛「无法访问应用数据目录」；
  3. `packRoot = usePackStore.getState().rootDir`，为 null 抛错；
  4. `id = crypto.randomUUID()`，`dir = join(root, id)`；`ensureDir(dir)`；
  5. for `rel` of `collectCardAssets(card)`：源 `join(packRoot, rel)` 存在才 `copyAsset(源, dir, rel)`；
  6. 若 `pathExists(join(packRoot, previewPngRel(card.id)))` → `copyAsset(…, dir, TEMPLATE_THUMB)`（失败忽略）；
  7. `writeTextAtomic(join(dir, TEMPLATE_FILE), JSON.stringify(buildTemplateJson(meta, faceFromCard(card)), null, 2))`；
  8. 任一步在写 JSON 前失败：尽力 `templateFs.remove(id)` 后抛出。
- `renameTemplate`：校验名字；读 → 改 `name` → 写回（用 `parseTemplate` 验证后再写，保留原 `createdAt`）。
- `deleteTemplate`：校验 `isTemplateId` 后调 `templateFs.remove(id)`。
- `applyTemplateAsNewCard(tpl, hidden)`：取 `packRoot`；`mapping = await copyCardAssetsIntoPack(join(root, tpl.meta.id), tpl.face, packRoot)`；`card = cardFromTemplate({ meta: tpl.meta, face: remapFaceAssets(tpl.face, mapping) })`；`return usePackStore.getState().importCard(card, hidden)`。
- `applyTemplateToCard(tpl, cardId)`：同上拷贝 + remap 后 `usePackStore.getState().replaceCardFace(cardId, remappedFace)`。

- [ ] **Step 6: 跑测试确认通过**

Run: `pnpm -F @prismwright/desktop test -- template`
Expected: 全绿。

- [ ] **Step 7: 提交**

```bash
git add apps/desktop/src/features/templates
git commit -m "feat(templates): 模板的读写、列表与套用逻辑"
```

---

### Task 5: UI 入口与模板弹窗

**Files:**
- Modify: `apps/desktop/src/store/uiStore.ts`
- Modify: `apps/desktop/src/app/App.tsx`
- Modify: `apps/desktop/src/features/cards/HierarchyPanel.tsx`
- Modify: `apps/desktop/src/features/cards/CardTree.tsx`
- Modify: `apps/desktop/src/ui/contextMenuModel.ts` + `apps/desktop/src/ui/__tests__/contextMenuModel.test.ts`
- Create: `apps/desktop/src/features/templates/TemplatePickerDialog.tsx`
- Create: `apps/desktop/src/features/templates/SaveTemplateDialog.tsx`
- Create: `apps/desktop/src/features/templates/useTemplateThumb.ts`
- Create: `apps/desktop/src/i18n/locales/zh-CN/templates.json`
- Create: `apps/desktop/src/i18n/locales/en/templates.json`
- Modify: `apps/desktop/src/i18n/init.ts`
- Modify: `apps/desktop/src/i18n/locales/zh-CN/editor.json`、`en/editor.json`

**Interfaces:**
- `uiStore`：
  ```ts
  export type TemplateDialogRequest =
    | { kind: "picker"; mode: "new"; hidden: boolean }
    | { kind: "picker"; mode: "apply"; cardId: string }
    | { kind: "save"; cardId: string }
  templateDialog: TemplateDialogRequest | null
  openTemplateDialog: (req: TemplateDialogRequest) => void
  closeTemplateDialog: () => void
  ```
- `contextMenuModel.cardContextItems` 增加 `saveAsTemplate: (cardId: string) => void`、`applyTemplate: (cardId: string) => void`，在「导出卡片」与「复制」之后插入两项（分组用 separator 隔开，删除保持在最后）。
- `TemplatePickerDialog`：无 props，读 `uiStore.templateDialog`；`kind === "picker"` 时渲染。打开时 `listTemplates()`。内部状态：`templates` / `loading` / `pendingDelete` / `pendingApply` / `renameTarget`。
  - 「新建」模式：点一行 → `applyTemplateAsNewCard(tpl, hidden)` → 关闭 + Toast；失败 Toast 错误。`importCard` 已选中新卡。
  - 「套用」模式：点一行 → 确认弹框（说明会替换当前卡面全部内容、可撤销）→ `applyTemplateToCard(tpl, cardId)` → 关闭 + Toast；保持当前卡与选择（若选中层消失由 store 清空）。
  - 删除：确认框 → `deleteTemplate(id)` → 重载列表。
  - 重命名：小弹框（输入框 + 确认/取消）→ `renameTemplate(id, name)` → 重载列表。
  - 行内缩略图用 `useTemplateThumb(templateRoot)`：`readFileBytes(join(root, id, "thumb.png"))` → `URL.createObjectURL`，卸载时 revoke；无图则底色块。
- `SaveTemplateDialog`：`kind === "save"` 时渲染；输入默认卡名（`displayCardName` 或 `card.name`），上限 60；确认 → `saveTemplateFromCard(card, name)` → Toast + 关闭；保存中禁用按钮。
- `App.tsx`：在 `BundleImportDialog` 旁挂 `<TemplatePickerDialog />`、`<SaveTemplateDialog />`。
- `HierarchyPanel.tsx`：底部新建区改为 `flex gap-1`：主按钮保持「新建卡片」；右侧 24px 图标按钮（`LayoutTemplate`，`aria-label` / Tooltip 用 `editor:library.fromTemplate`）→ `openTemplateDialog({ kind: "picker", mode: "new", hidden: section === "hidden" })`；新建成功后如处于 `back` 分组则切到 `all`、清空搜索。
- `CardTree.tsx`：`handleContextMenu` 的 `cardContextItems` 调用加两个回调 → `openTemplateDialog({ kind: "save", cardId })` / `openTemplateDialog({ kind: "picker", mode: "apply", cardId })`。
- i18n：`templates.json` 键：`picker.titleNew`、`picker.titleApply`、`picker.empty`、`picker.apply`、`picker.rename`、`picker.delete`、`picker.deleteTitle`、`picker.deleteBody`、`picker.renameTitle`、`picker.nameLabel`、`picker.confirm`、`picker.cancel`、`save.title`、`save.nameLabel`、`save.confirm`、`save.cancel`、`apply.title`、`apply.body`、`apply.confirm`、`apply.cancel`、`toast.saved`、`toast.applied`、`toast.failed`、`toast.deleteFailed`；`editor:library.fromTemplate`（zh：从模板新建 / en：New from template）。在 `init.ts` 的 `NAMESPACES` 与 `resources`（中英）里注册。

- [ ] **Step 1: 写失败测试**

`contextMenuModel.test.ts` 补：`cardContextItems` 含新条目、回调收到 `cardId`；顺序里删除仍在最后。`uiStore` 测试补 `openTemplateDialog/closeTemplateDialog`。

- [ ] **Step 2: 跑测试确认失败**

Run: `pnpm -F @prismwright/desktop test -- contextMenuModel`
Expected: FAIL（缺参数 / 缺条目）。

- [ ] **Step 3: 实现**

按上面 Interfaces 实现；注意：
- 弹窗统一用 `DialogShell`（现有对话框外壳）；确认框用 `ui/ConfirmDialog`；Toast 用 `ui/Toast` 的 `toast()`；i18n 用 `useTranslation("templates")`。
- 图标按钮与主按钮同高（`h-control`）；弹窗挂载在 `App.tsx`，与卡片库同层。
- 套用 / 新建期间 `busy` 本地 state 禁用重复点击；`listTemplates` 返回空时显示空态。

- [ ] **Step 4: 跑测试 / typecheck / build**

Run: `pnpm -F @prismwright/desktop test -- contextMenuModel template`
Run: `pnpm -F @prismwright/desktop typecheck`
Run: `pnpm build`
Expected: 全绿。

- [ ] **Step 5: 提交**

```bash
git add apps/desktop/src
git commit -m "feat(templates): 模板入口、选择框与存为模板弹窗"
```

---

### Task 6: 全量验证与收尾

- [ ] **Step 1: 跑相关包测试与构建**

Run: `pnpm -F @prismwright/desktop test`
Run: `pnpm -F @prismwright/desktop typecheck`
Run: `pnpm build`
Run: `cd apps/desktop/src-tauri && cargo check`
Expected: 全绿。

- [ ] **Step 2: 手工验收清单（交给用户）**

1. 卡片右键 →「存为模板…」→ 命名 → 保存；
2. 重启应用后，模板列表里还在；
3. 「从模板新建」→ 新卡出现、素材正常显示、选中新卡，可直接编辑；
4. 空白卡右键 →「套用模板…」→ 确认 → 卡面替换、卡名/稀有度保留；`Ctrl+Z` 撤销恢复；
5. 在「隐藏款」分组从模板新建 → 进隐藏款；
6. 同一模板套两次 → 新卡内容一致、素材不重复（检查 `assets/`）；
7. 模板重命名 / 删除；删除需确认；
8. 模板里含图片的，换一个系列套用 → 图片正常显示。

- [ ] **Step 3: 提交**

```bash
git add -A
git commit -m "docs(templates): 验收清单与计划收尾"
```

（若无需文档变更则跳过。）

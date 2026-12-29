# 内置图案素材预设 实现计划

分支：`feat/builtin-patterns`（本地提交，不 push）。每个 Task 先写失败测试再实现，提交后进入下一个。

### Task 1: schema 内置路径判定与资产收集跳过

- [ ] Step 1 写失败测试（`packages/card-schema/src/__tests__/assets.test.ts`）：
  - `BUILTIN_ASSET_PREFIX === "builtin:"`，`isBuiltinAsset("builtin:x")` 为 true、普通路径与空串为 false；
  - `collectFaceAssets` 跳过 image / imageMask / normalPath / maskErase 中的 `builtin:` 路径，普通路径仍收集。
- [ ] Step 2 实现：`assets.ts` 导出前缀常量与 `isBuiltinAsset`，`collectFaceAssets` 过滤内置路径；`index.ts` 导出。
- [ ] Step 3 跑 `pnpm -F @prismwright/schema test && pnpm -F @prismwright/schema typecheck`。
- [ ] Step 4 提交 `feat(schema): 内置素材路径判定与收集跳过`。

### Task 2: renderer 内置素材注册表与 SVG 生成

- [ ] Step 1 写失败测试（`packages/card-renderer/src/v1/__tests__/builtin-assets.test.ts`）：
  - 注册表非空、id 唯一、路径 `builtin:<id>`；分类 frame/pattern/mask；
  - 每个素材 SVG 以 `<svg` 开头、含 `viewBox="0 0 500 700"`、`width="640"`、`height="896"`；
  - image 类无整幅底色矩形（透明底），mask 类含白色背景矩形与黑色饰纹；
  - `findBuiltinAsset` / `builtinAssetSvg` 对未知 id 返回 null；`builtinAssetPath` 拼接前缀；
  - 每类至少若干款（frame ≥ 5、pattern ≥ 8、mask ≥ 5）。
- [ ] Step 2 实现 `builtin-assets/{svg,frames,patterns,masks,registry}.ts`，经 `v1/index.ts` 导出。
- [ ] Step 3 跑 `pnpm -F @prismwright/renderer test && pnpm -F @prismwright/renderer typecheck && pnpm -F @prismwright/renderer build`。
- [ ] Step 4 提交 `feat(renderer): 内置图案素材注册表与 SVG 生成`。

### Task 3: 桌面端解析内置素材 + 图片字段选择器

- [ ] Step 1 写失败测试：
  - `resolve-asset.test.ts`：`builtin:...` 不调用 `packFs.readAssetBytes`，返回纹理并回收 object URL；
    未知内置 id 调 `onMissing` 并抛错。
  - i18n 键一致性测试随新增文案覆盖。
- [ ] Step 2 实现：
  - `resolve-asset.ts`：`isBuiltinAsset` 分支 → `builtinAssetSvg` → Blob object URL → TextureLoader；
  - `effects/registry.ts`：`FieldDescriptor.builtinPresets`，`image.path` = "image"，`imageMask.path` = "mask"；
  - `BuiltinAssetPicker.tsx`（Radix Popover + 分组三列缩略图网格），`EffectStack.tsx` image 字段行接入，
    内置路径显示素材名；`effect.json` zh/en 加 `builtinAssets.*` 文案。
- [ ] Step 3 跑 `pnpm -F @prismwright/desktop typecheck && pnpm -F @prismwright/desktop test`。
- [ ] Step 4 提交 `feat(editor): 图片字段内置素材预设选择器`。

### Task 4: 预览图册与全量验证

- [ ] 生成 `tools/builtin-patterns-preview.html`（内嵌注册表 SVG，模拟卡面展示），无头浏览器截图检查观感并按需调 SVG。
- [ ] `pnpm typecheck`、`pnpm test`、`pnpm build` 全绿。
- [ ] 提交文档修正（如有）；向用户汇报，用户手工验收 UI。

import { describe, it, expect } from "vitest"
import {
  AdditiveBlending,
  DataTexture,
  NoBlending,
  RGBAFormat,
  Vector2,
  type Object3D,
  type Scene,
  type Camera,
  type WebGLRenderer,
} from "three"
import { LayerSchema } from "@prismwright/schema"
import {
  BACKDROP_BLEND_MODES,
  backdropBlendCode,
  createBackdropSnapshot,
  isBackdropBlend,
  renderWithBackdropBlends,
  syncBackdropSnapshot,
  type BackdropRenderItem,
} from "../backdrop-blend"
import { resolveBlending } from "../three-bridge"
import { createLayerMaterial } from "../materials/layer-material"
import { LAYER_FRAGMENT } from "../shaders/layer"

describe("底图快照混合模式表", () => {
  it("6 个新模式需要快照，既有模式不需要", () => {
    for (const m of BACKDROP_BLEND_MODES) expect(isBackdropBlend(m)).toBe(true)
    for (const m of ["add", "normal", "screen", "multiply", "shadow"] as const) {
      expect(isBackdropBlend(m)).toBe(false)
    }
  })

  it("code 唯一覆盖 0..5；resolveBlending 对新模式返回 NoBlending", () => {
    const codes = BACKDROP_BLEND_MODES.map(backdropBlendCode)
    expect([...codes].sort((a, b) => a - b)).toEqual([0, 1, 2, 3, 4, 5])
    for (const m of BACKDROP_BLEND_MODES) {
      expect(resolveBlending(m).blending).toBe(NoBlending)
    }
    expect(resolveBlending("normal").blending).not.toBe(NoBlending)
  })
})

describe("BackdropSnapshot", () => {
  it("syncBackdropSnapshot 按绘制缓冲尺寸更新分辨率与纹理尺寸", () => {
    const snapshot = createBackdropSnapshot()
    expect(snapshot.texture.image.width).toBe(1)
    const fake = {
      getDrawingBufferSize(target: Vector2) {
        return target.set(64, 48)
      },
    } as unknown as WebGLRenderer
    syncBackdropSnapshot(fake, snapshot)
    expect(snapshot.resolution.x).toBe(64)
    expect(snapshot.resolution.y).toBe(48)
    expect(snapshot.texture.image.width).toBe(64)
    expect(snapshot.texture.image.height).toBe(48)
  })
})

function fakeRenderer(): { renderer: WebGLRenderer; calls: string[] } {
  const calls: string[] = []
  const renderer = {
    autoClear: true,
    getDrawingBufferSize(target: Vector2) {
      return target.set(32, 32)
    },
    getRenderTarget: () => null,
    setRenderTarget: (t: unknown) => void calls.push(t === null ? "target:null" : "target:rt"),
    clear: () => void calls.push("clear"),
    render: () => {
      calls.push("render")
    },
    copyFramebufferToTexture: () => void calls.push("copy"),
  } as unknown as WebGLRenderer
  return { renderer, calls }
}

function makeObj(visible = true): Object3D {
  return { visible } as unknown as Object3D
}

describe("renderWithBackdropBlends", () => {
  it("普通段 → 快照 → 特殊层 → 后续段，并恢复可见性 / autoClear", () => {
    const { renderer, calls } = fakeRenderer()
    const base = makeObj()
    const normal1 = makeObj()
    const special = makeObj()
    const normal2 = makeObj()
    const items: BackdropRenderItem[] = [
      { object: base, blend: "normal" },
      { object: normal1, blend: "normal" },
      { object: special, blend: "overlay" },
      { object: normal2, blend: "screen" },
    ]
    const snapshot = createBackdropSnapshot()
    const scene = {} as Scene
    const camera = {} as Camera

    // 记录每次 render 时各对象的可见性
    const seq: string[] = []
    renderer.render = () => {
      calls.push("render")
      seq.push(
        [base, normal1, special, normal2].map((o) => (o.visible ? "1" : "0")).join(""),
      )
    }

    renderWithBackdropBlends(renderer, scene, camera, items, snapshot)

    expect(seq).toEqual([
      "1100", // 普通段：base + normal1
      "0010", // 特殊层单独画
      "0001", // 后续普通段
    ])
    expect(calls).toEqual([
      "target:null",
      "clear",
      "render",
      "copy",
      "render",
      "render",
      "target:null",
    ])
    // 恢复
    expect([base.visible, normal1.visible, special.visible, normal2.visible]).toEqual([
      true,
      true,
      true,
      true,
    ])
    expect(renderer.autoClear).toBe(true)
    expect(calls[calls.length - 1]).toBe("target:null")
  })

  it("隐藏的特殊层不触发快照", () => {
    const { renderer, calls } = fakeRenderer()
    const base = makeObj()
    const special = makeObj(false)
    renderWithBackdropBlends(
      renderer,
      {} as Scene,
      {} as Camera,
      [
        { object: base, blend: "normal" },
        { object: special, blend: "color-dodge" },
      ],
      createBackdropSnapshot(),
    )
    expect(calls).not.toContain("copy")
    expect(special.visible).toBe(false)
  })
})

describe("图层材质 backdrop 变体", () => {
  const placeholder = new DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1, RGBAFormat)
  const layer = LayerSchema.parse({ id: "l1" })
  const make = (backdrop?: Parameters<typeof createLayerMaterial>[0]["backdrop"]) =>
    createLayerMaterial({
      layer,
      mask: null,
      ancestors: [],
      maskPlaceholder: placeholder,
      effects: [],
      inheritedMoire: [],
      aspect: 1,
      cornerRadius: 0.05,
      ...(backdrop ? { backdrop } : {}),
    })

  it("传入 backdrop 时：BACKDROP_BLEND define、NoBlending、无深度测试、三组 uniform", () => {
    const snapshot = createBackdropSnapshot()
    const mat = make({ snapshot, mode: "overlay" })
    expect(mat.defines.BACKDROP_BLEND).toBe(1)
    expect(mat.blending).toBe(NoBlending)
    expect(mat.depthTest).toBe(false)
    expect(mat.uniforms.uBackdrop.value).toBe(snapshot.texture)
    expect(mat.uniforms.uResolution.value).toBe(snapshot.resolution)
    expect(mat.uniforms.uBackdropBlend.value).toBe(backdropBlendCode("overlay"))
  })

  it("不传 backdrop 时保持原材质（无 define、无额外 uniform）", () => {
    const mat = make()
    expect(mat.defines.BACKDROP_BLEND).toBeUndefined()
    expect(mat.uniforms.uBackdrop).toBeUndefined()
    expect(mat.blending).toBe(AdditiveBlending)
  })

  it("着色器包含 6 个混合公式与快照采样", () => {
    expect(LAYER_FRAGMENT).toContain("BACKDROP_BLEND")
    for (const fn of [
      "backdropOverlay",
      "backdropHardLight",
      "backdropSoftLight",
      "backdropColorDodge",
      "backdropExclusion",
      "backdropLighten",
      "backdropBlendByCode",
    ]) {
      expect(LAYER_FRAGMENT).toContain(fn)
    }
    expect(LAYER_FRAGMENT).toContain("texture2D(uBackdrop, bdUv)")
    expect(LAYER_FRAGMENT).toContain("gl_FragCoord.xy / uResolution")
  })
})


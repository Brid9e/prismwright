import { readFileSync } from "node:fs"
import { fileURLToPath } from "node:url"
import { describe, it, expect } from "vitest"
import { DataTexture, RGBAFormat } from "three"
import { LayerSchema } from "@prismwright/schema"
import {
  PARALLAX_SCALE,
  PARALLAX_SHIFT_X,
  PARALLAX_SHIFT_Y,
  PARALLAX_TILT_NORM,
  faceParallaxTilt,
  parallaxOffset,
  parallaxScale,
} from "../parallax"
import { LAYER_FRAGMENT } from "../shaders/layer"
import { createLayerMaterial } from "../materials/layer-material"

describe("视差纯数学", () => {
  it("常量与 demo 对齐：最大倾角 = 卡面可倾斜上限（50°），满幅位移对齐 demo", () => {
    expect(PARALLAX_TILT_NORM).toBeCloseTo((50 * Math.PI) / 180, 8)
    expect(PARALLAX_SHIFT_X).toBeCloseTo(28 / 480, 8)
    expect(PARALLAX_SHIFT_Y).toBeCloseTo(18 / 672, 8)
    expect(PARALLAX_SCALE).toBeCloseTo(0.12, 8)
  })

  it("无倾斜时位移为 0；满幅 tilt 按 parallax 线性位移", () => {
    const zero = parallaxOffset({ x: 0, y: 0 }, 1)
    expect(zero[0]).toBeCloseTo(0, 8)
    expect(zero[1]).toBeCloseTo(0, 8)
    const [dx, dy] = parallaxOffset({ x: PARALLAX_TILT_NORM, y: PARALLAX_TILT_NORM }, 1)
    expect(dx).toBeCloseTo(PARALLAX_SHIFT_X, 6)
    expect(dy).toBeCloseTo(-PARALLAX_SHIFT_Y, 6)
    expect(parallaxOffset({ x: 0.5, y: 0 }, 0.5)[0]).toBe(0)
  })

  it("整个倾斜范围内持续推进（超过 14° 仍在动）；仅到最大倾角封顶", () => {
    const y = (t: number) => parallaxOffset({ x: 0, y: t }, 1)[0]
    // 旧版在 0.25 rad 就停了；现在 0.25 → 0.5 → 0.8 逐步增大。
    expect(y(0.25)).toBeGreaterThan(0)
    expect(y(0.5)).toBeGreaterThan(y(0.25) * 1.5)
    expect(y(0.8)).toBeGreaterThan(y(0.5))
    // 超过 TILT_MAX 才封顶（交互视图本身把 tilt 夹在 ±TILT_MAX）。
    expect(y(1.2)).toBeCloseTo(PARALLAX_SHIFT_X, 6)
    expect(y(10)).toBeCloseTo(PARALLAX_SHIFT_X, 6)
    expect(parallaxOffset({ x: 0, y: 1 }, 1)[0]).toBeCloseTo(parallaxOffset({ x: 0, y: 10 }, 1)[0], 8)
  })

  it("负视差反向；0 视差恒为 0", () => {
    expect(parallaxOffset({ x: 0, y: 1 }, -1)[0]).toBeCloseTo(
      -parallaxOffset({ x: 0, y: 1 }, 1)[0],
      8,
    )
    const none = parallaxOffset({ x: 0.4, y: 0.4 }, 0)
    expect(none[0]).toBeCloseTo(0, 8)
    expect(none[1]).toBeCloseTo(0, 8)
  })

  it("距离缩放：1 + distance * 0.12，并夹到 [-1, 1]", () => {
    expect(parallaxScale(0)).toBe(1)
    expect(parallaxScale(1)).toBeCloseTo(1.12, 8)
    expect(parallaxScale(-1)).toBeCloseTo(0.88, 8)
    expect(parallaxScale(5)).toBeCloseTo(1.12, 8)
  })

  it("翻面：正面减 landed、背面减 π（相对静止角的偏差）", () => {
    const front = faceParallaxTilt({ x: 0.1, y: 2 * Math.PI + 0.1 }, false, 2 * Math.PI)
    expect(front.x).toBeCloseTo(0.1, 6)
    expect(front.y).toBeCloseTo(0.1, 6)
    const back = faceParallaxTilt({ x: 0.1, y: Math.PI + 0.1 }, true, 0)
    expect(back.x).toBeCloseTo(0.1, 6)
    expect(back.y).toBeCloseTo(0.1, 6)
  })
})

describe("图层材质与着色器", () => {
  const placeholder = new DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1, RGBAFormat)

  it("着色器：声明 uParallax / uParallaxScale，内容用 pUv，卡面轮廓仍用 vUv", () => {
    expect(LAYER_FRAGMENT).toContain("uniform vec2 uParallax;")
    expect(LAYER_FRAGMENT).toContain("uniform float uParallaxScale;")
    expect(LAYER_FRAGMENT).toContain("vec2 pUv = (vUv - 0.5) / max(uParallaxScale, 0.1) + 0.5 - uParallax;")
    expect(LAYER_FRAGMENT).toContain("roundedRectMask(vUv, uAspect, uCornerRadius)")
    expect(LAYER_FRAGMENT).toContain("vec2 bUv = pUv;")
    expect(LAYER_FRAGMENT).toContain("texture2D(uTextMap, pUv)")
  })

  it("材质默认 uniform：uParallax (0,0)、uParallaxScale 1（静止画面不变）", () => {
    const mat = createLayerMaterial({
      layer: LayerSchema.parse({ id: "l1" }),
      mask: null,
      ancestors: [],
      maskPlaceholder: placeholder,
      effects: [],
      inheritedMoire: [],
      aspect: 1,
      cornerRadius: 0.05,
    })
    expect(mat.uniforms.uParallax.value.x).toBe(0)
    expect(mat.uniforms.uParallax.value.y).toBe(0)
    expect(mat.uniforms.uParallaxScale.value).toBe(1)
  })
})

describe("交互与导出逐帧写入视差 uniform", () => {
  const src = (name: string) =>
    readFileSync(fileURLToPath(new URL(`../${name}`, import.meta.url)), "utf8")

  it("card-view：按当前朝向的相对静止角写 uParallax / uParallaxScale", () => {
    const s = src("card-view.ts")
    expect(s).toContain("faceParallaxTilt(tilt, backNow, landed)")
    expect(s).toContain("parallaxOffset(parTilt, motion.parallax)")
    expect(s).toContain("uParallaxScale.value = parallaxScale(motion.distance)")
    expect(s).toContain("nextMotion.push({ parallax: layer.parallax, distance: layer.distance })")
  })

  it("frame-renderer：按导出倾角写 uParallax / uParallaxScale", () => {
    const s = src("frame-renderer.ts")
    expect(s).toContain("parallaxOffset(t, motion.parallax)")
    expect(s).toContain("uParallaxScale.value = parallaxScale(motion.distance)")
    expect(s).toContain("layerMotion.push({ parallax: layer.parallax, distance: layer.distance })")
  })
})

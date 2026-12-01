import { Container, FillGradient, Graphics, Sprite } from 'pixi.js'
import type { GameTextures } from './textures'
import { BIOME_PALETTES, getWallWidth, type BiomeId, type Metrics } from './types'

type ParallaxCloud = {
  view: Graphics
  x: number
  y: number
  speedX: number
  parallaxY: number
  width: number
}

type TwinkleStar = {
  view: Graphics
  phase: number
  speed: number
  baseAlpha: number
}

type CliffStrataSegment = {
  view: Graphics
  y: number
}

export class BackdropRenderer {
  public readonly view = new Container()

  private readonly skyG = new Graphics()
  private readonly celestialGlow: Sprite
  private readonly celestialDisc = new Graphics()
  private readonly starsLayer = new Container()
  private readonly farRidgeG = new Graphics()
  private readonly midRidgeG = new Graphics()
  private readonly cloudsLayer = new Container()
  private readonly cliffBgLayer = new Container()
  private readonly transitionFlash = new Graphics()

  private skyGradient: FillGradient | null = null
  private clouds: ParallaxCloud[] = []
  private stars: TwinkleStar[] = []
  private cliffSegments: CliffStrataSegment[] = []

  private currentBiome: BiomeId = 'mallorca'
  private metrics: Metrics
  private farScrollOffset = 0
  private midScrollOffset = 0
  private flashAlpha = 0

  constructor(textures: GameTextures, metrics: Metrics) {
    this.metrics = metrics
    this.celestialGlow = new Sprite(textures.softGlow)
    this.celestialGlow.anchor.set(0.5)
    this.celestialGlow.blendMode = 'add'

    this.view.addChild(
      this.skyG,
      this.starsLayer,
      this.celestialGlow,
      this.celestialDisc,
      this.farRidgeG,
      this.midRidgeG,
      this.cloudsLayer,
      this.cliffBgLayer,
      this.transitionFlash,
    )

    this.initClouds()
    this.initStars()
  }

  private initClouds(): void {
    const configs = [
      { xFrac: 0.14, yFrac: 0.18, w: 96, speedX: 7, parallaxY: 0.1 },
      { xFrac: 0.48, yFrac: 0.27, w: 104, speedX: 8.5, parallaxY: 0.12 },
      { xFrac: 0.78, yFrac: 0.36, w: 118, speedX: 11, parallaxY: 0.16 },
      { xFrac: 0.28, yFrac: 0.52, w: 84, speedX: 5.5, parallaxY: 0.08 },
      { xFrac: 0.64, yFrac: 0.64, w: 92, speedX: 6.5, parallaxY: 0.14 },
      { xFrac: 0.88, yFrac: 0.74, w: 108, speedX: 9, parallaxY: 0.2 },
    ]
    for (const cfg of configs) {
      const g = new Graphics()
      this.cloudsLayer.addChild(g)
      this.clouds.push({
        view: g,
        x: cfg.xFrac * this.metrics.width,
        y: cfg.yFrac * this.metrics.height,
        speedX: cfg.speedX,
        parallaxY: cfg.parallaxY,
        width: cfg.w,
      })
    }
  }

  private initStars(): void {
    for (let i = 0; i < 28; i += 1) {
      const g = new Graphics()
      const r = i % 5 === 0 ? 2.1 : i % 2 === 0 ? 1.4 : 0.95
      g.circle(0, 0, r).fill(i % 4 === 0 ? 0xfde68a : 0xf8fafc)
      if (i % 7 === 0) {
        g.moveTo(-r * 2.4, 0)
          .lineTo(r * 2.4, 0)
          .moveTo(0, -r * 2.4)
          .lineTo(0, r * 2.4)
          .stroke({ width: 0.9, color: 0xfef3c7, alpha: 0.85 })
      }
      this.starsLayer.addChild(g)
      this.stars.push({
        view: g,
        phase: i * 1.37,
        speed: 1.6 + (i % 5) * 0.45,
        baseAlpha: 0.38 + (i % 4) * 0.16,
      })
    }
  }

  private drawClouds(biome: BiomeId): void {
    const u = this.metrics.unit
    const color = biome === 'summit' ? 0x4b556b : 0xffffff
    const alpha = biome === 'summit' ? 0.24 : biome === 'alpine' ? 0.56 : 0.72
    const highlightAlpha = biome === 'summit' ? 0.08 : 0.35

    this.clouds.forEach((cloud, idx) => {
      const g = cloud.view
      g.clear()
      const w = cloud.width * u
      const h = (18 + (idx % 2) * 5) * u

      // Fluffy multi-lobe cloud silhouette
      g.roundRect(-w * 0.5, -h * 0.3, w, h * 0.68, h * 0.34).fill({ color, alpha })
      g.circle(-w * 0.22, -h * 0.26, h * 0.44).fill({ color, alpha })
      g.circle(w * 0.06, -h * 0.36, h * 0.54).fill({ color, alpha })
      g.circle(w * 0.28, -h * 0.2, h * 0.36).fill({ color, alpha })

      // Soft top rim highlight
      g.circle(w * 0.06, -h * 0.44, h * 0.34).fill({ color: 0xffffff, alpha: highlightAlpha })
    })
  }

  private rebuildCliffBg(biome: BiomeId): void {
    const m = this.metrics
    const pal = BIOME_PALETTES[biome]
    const segH = Math.max(150, Math.round(170 * m.yScale))
    const needed = Math.ceil(m.height / segH) + 2

    while (this.cliffSegments.length < needed) {
      const g = new Graphics()
      this.cliffBgLayer.addChild(g)
      this.cliffSegments.push({ view: g, y: 0 })
    }

    const wallW = getWallWidth(m)
    const innerW = Math.max(40, m.width - wallW * 2)

    this.cliffSegments.forEach((seg, idx) => {
      seg.view.visible = idx < needed
      if (idx >= needed) return

      seg.y = (idx - 1) * segH
      seg.view.position.set(0, seg.y)

      const g = seg.view
      g.clear()

      // Very subtle recessed vertical cliff face shadow strips near both sides
      // Keeps center airy for readability while grounding the climb on real rock
      const sideStripW = Math.min(54 * m.xScale, innerW * 0.24)
      g.rect(wallW - 4, 0, sideStripW, segH + 2).fill({ color: pal.cliffTint, alpha: 0.16 })
      g.rect(m.width - wallW - sideStripW + 4, 0, sideStripW, segH + 2).fill({ color: pal.cliffTint, alpha: 0.16 })

      // Faint rock strata & natural climbing holds across the face
      const seed = idx % 3
      const y1 = segH * (0.22 + seed * 0.08)
      const y2 = segH * (0.64 - seed * 0.06)

      g.moveTo(wallW + 6 * m.xScale, y1)
        .quadraticCurveTo(m.width * 0.32, y1 + 10 * m.yScale, m.width * 0.45, y1 - 4 * m.yScale)
        .stroke({ width: 1.4, color: pal.cliffCrack, alpha: 0.13 })

      g.moveTo(m.width - wallW - 6 * m.xScale, y2)
        .quadraticCurveTo(m.width * 0.68, y2 - 8 * m.yScale, m.width * 0.52, y2 + 5 * m.yScale)
        .stroke({ width: 1.4, color: pal.cliffCrack, alpha: 0.13 })

      // Small faint climbing holds scattered symmetrically/organically
      const holdX1 = wallW + sideStripW * (0.35 + seed * 0.25)
      const holdX2 = m.width - wallW - sideStripW * (0.4 + ((seed + 1) % 3) * 0.2)
      g.roundRect(holdX1, segH * 0.44, 10 * m.xScale, 4 * m.yScale, 2)
        .fill({ color: pal.cliffCrack, alpha: 0.16 })
      g.roundRect(holdX2, segH * 0.78, 12 * m.xScale, 4.5 * m.yScale, 2.2)
        .fill({ color: pal.cliffCrack, alpha: 0.16 })
    })
  }

  public apply(biome: BiomeId, metrics: Metrics, withTransitionFlash = false): void {
    const biomeChanged = biome !== this.currentBiome
    this.currentBiome = biome
    this.metrics = metrics
    const { width, height, unit } = metrics
    const pal = BIOME_PALETTES[biome]
    const pad = 28

    // 1. Sky FillGradient
    this.skyGradient?.destroy()
    this.skyGradient = new FillGradient({
      type: 'linear',
      start: { x: 0, y: 0 },
      end: { x: 0, y: 1 },
      colorStops: [
        { offset: 0, color: pal.skyTop },
        { offset: 0.58, color: pal.skyMid },
        { offset: 1, color: pal.skyHorizon },
      ],
    })
    this.skyG.clear().rect(-pad, -pad, width + pad * 2, height + pad * 2).fill(this.skyGradient)

    // 2. Celestial body (Sun in Mallorca, frosty sun in Alpine, warm dusk moon/aurora in Summit)
    this.celestialDisc.clear()
    if (biome === 'mallorca') {
      const sx = width * 0.77
      const sy = height * 0.18
      this.celestialGlow.position.set(sx, sy)
      this.celestialGlow.scale.set(2.4 * unit)
      this.celestialGlow.tint = 0xfde68a
      this.celestialGlow.alpha = 0.65
      this.celestialGlow.visible = true

      this.celestialDisc
        .circle(sx, sy, 23 * unit)
        .fill({ color: 0xfef3c7, alpha: 0.94 })
        .circle(sx, sy, 16 * unit)
        .fill({ color: 0xffffff, alpha: 0.55 })
    } else if (biome === 'alpine') {
      const sx = width * 0.24
      const sy = height * 0.16
      this.celestialGlow.position.set(sx, sy)
      this.celestialGlow.scale.set(2.1 * unit)
      this.celestialGlow.tint = 0xe0f2fe
      this.celestialGlow.alpha = 0.52
      this.celestialGlow.visible = true

      this.celestialDisc
        .circle(sx, sy, 17 * unit)
        .fill({ color: 0xffffff, alpha: 0.72 })
    } else {
      // Summit crescent moon + warm horizon sunset glow
      const mx = width * 0.76
      const my = height * 0.16
      this.celestialGlow.position.set(width * 0.5, height * 0.84)
      this.celestialGlow.scale.set(3.8 * unit, 2.1 * unit)
      this.celestialGlow.tint = 0xf59e0b
      this.celestialGlow.alpha = 0.36
      this.celestialGlow.visible = true

      this.celestialDisc
        .circle(mx, my, 15 * unit)
        .fill({ color: 0xfef3c7, alpha: 0.92 })
        .circle(mx + 5.5 * unit, my - 2.5 * unit, 13 * unit)
        .fill(pal.skyTop)
    }

    // 3. Stars (Twilight Summit only)
    this.starsLayer.visible = biome === 'summit'
    if (biome === 'summit') {
      this.stars.forEach((star, i) => {
        const sx = ((i * 73 + 29) % 100) * 0.01 * width
        const sy = ((i * 41 + 13) % 62) * 0.01 * height
        star.view.position.set(sx, sy)
      })
    }

    // 4. Far & Mid Parallax Ridges
    this.farRidgeG.clear()
    this.midRidgeG.clear()

    if (biome === 'mallorca') {
      // Distant Balearic headland silhouette on the horizon
      this.farRidgeG
        .poly([
          -pad, height + pad,
          -pad, height * 0.72,
          width * 0.22, height * 0.65,
          width * 0.44, height * 0.7,
          width * 0.74, height * 0.62,
          width + pad, height * 0.68,
          width + pad, height + pad,
        ], true)
        .fill({ color: pal.farRidge, alpha: 0.36 })

      this.midRidgeG
        .poly([
          -pad, height + pad,
          -pad, height * 0.78,
          width * 0.3, height * 0.73,
          width * 0.62, height * 0.77,
          width + pad, height * 0.72,
          width + pad, height + pad,
        ], true)
        .fill({ color: pal.midRidge, alpha: 0.26 })
    } else if (biome === 'alpine') {
      this.farRidgeG
        .poly([
          -pad, height + pad,
          -pad, height * 0.62,
          width * 0.16, height * 0.44,
          width * 0.38, height * 0.56,
          width * 0.64, height * 0.39,
          width * 0.86, height * 0.52,
          width + pad, height * 0.46,
          width + pad, height + pad,
        ], true)
        .fill({ color: pal.farRidge, alpha: 0.45 })

      this.midRidgeG
        .poly([
          -pad, height + pad,
          -pad, height * 0.74,
          width * 0.24, height * 0.58,
          width * 0.5, height * 0.7,
          width * 0.78, height * 0.55,
          width + pad, height * 0.69,
          width + pad, height + pad,
        ], true)
        .fill({ color: pal.midRidge, alpha: 0.36 })

      // Snow caps on mid ridge peaks
      this.midRidgeG
        .poly([
          width * 0.24, height * 0.58,
          width * 0.17, height * 0.635,
          width * 0.23, height * 0.62,
          width * 0.3, height * 0.635,
        ], true)
        .fill({ color: 0xffffff, alpha: 0.45 })
        .poly([
          width * 0.78, height * 0.55,
          width * 0.7, height * 0.615,
          width * 0.77, height * 0.6,
          width * 0.85, height * 0.615,
        ], true)
        .fill({ color: 0xffffff, alpha: 0.45 })
    } else {
      // Summit twilight ridges
      this.farRidgeG
        .poly([
          -pad, height + pad,
          -pad, height * 0.64,
          width * 0.28, height * 0.49,
          width * 0.54, height * 0.6,
          width * 0.82, height * 0.46,
          width + pad, height * 0.58,
          width + pad, height + pad,
        ], true)
        .fill({ color: pal.farRidge, alpha: 0.65 })

      this.midRidgeG
        .poly([
          -pad, height + pad,
          -pad, height * 0.76,
          width * 0.2, height * 0.65,
          width * 0.48, height * 0.74,
          width * 0.74, height * 0.62,
          width + pad, height * 0.74,
          width + pad, height + pad,
        ], true)
        .fill({ color: pal.midRidge, alpha: 0.78 })
    }

    this.drawClouds(biome)
    this.rebuildCliffBg(biome)

    if (withTransitionFlash && biomeChanged) {
      this.flashAlpha = 0.55
      this.transitionFlash
        .clear()
        .rect(-pad, -pad, width + pad * 2, height + pad * 2)
        .fill(biome === 'summit' ? 0xfde68a : 0xffffff)
      this.transitionFlash.alpha = this.flashAlpha
      this.transitionFlash.visible = true
    } else {
      this.transitionFlash.visible = false
    }
  }

  public update(deltaMs: number, scrollSpeedY: number, visualTime: number, windX = 0): void {
    const seconds = deltaMs / 1000
    const { width, height, xScale, yScale } = this.metrics

    // 1. Parallax vertical wrap for ridges (subtle drift that resets seamlessly)
    this.farScrollOffset = (this.farScrollOffset + scrollSpeedY * 0.03 * seconds) % (28 * yScale)
    this.midScrollOffset = (this.midScrollOffset + scrollSpeedY * 0.06 * seconds) % (36 * yScale)
    this.farRidgeG.y = this.farScrollOffset
    this.midRidgeG.y = this.midScrollOffset

    // 2. Parallax clouds (horizontal wind drift + vertical climb parallax)
    const windBoost = windX * 0.22
    for (const cloud of this.clouds) {
      cloud.x += (cloud.speedX * xScale + windBoost) * seconds
      cloud.y += scrollSpeedY * cloud.parallaxY * seconds

      const halfW = cloud.width * this.metrics.unit * 0.65
      if (cloud.x > width + halfW) cloud.x = -halfW
      else if (cloud.x < -halfW) cloud.x = width + halfW

      if (cloud.y > height + 40) cloud.y = -40
      else if (cloud.y < -45) cloud.y = height + 36

      cloud.view.position.set(cloud.x, cloud.y)
    }

    // 3. Cliff background strata scroll
    const segH = Math.max(150, Math.round(170 * yScale))
    const activeSegs = this.cliffSegments.filter((s) => s.view.visible)
    const totalSpan = activeSegs.length * segH
    for (const seg of activeSegs) {
      seg.y += scrollSpeedY * seconds
      if (seg.y > height + segH * 0.4) seg.y -= totalSpan
      else if (seg.y < -segH * 1.4) seg.y += totalSpan
      seg.view.y = seg.y
    }

    // 4. Twinkling night stars
    if (this.starsLayer.visible) {
      const t = visualTime * 0.001
      for (const star of this.stars) {
        star.view.alpha = star.baseAlpha + Math.sin(t * star.speed + star.phase) * 0.25
      }
    }

    // 5. Biome transition flash fade
    if (this.flashAlpha > 0) {
      this.flashAlpha = Math.max(0, this.flashAlpha - seconds * 1.1)
      this.transitionFlash.alpha = this.flashAlpha
      if (this.flashAlpha === 0) this.transitionFlash.visible = false
    }
  }

  public destroy(): void {
    this.skyGradient?.destroy()
    this.skyGradient = null
    this.view.destroy({ children: true, context: true })
  }
}

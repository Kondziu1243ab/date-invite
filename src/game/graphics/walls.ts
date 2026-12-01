import { Container, Graphics, GraphicsContext } from 'pixi.js'
import { BIOME_PALETTES, getWallWidth, type BiomeId, type Metrics } from './types'

type WallSegment = {
  view: Graphics
  y: number
  variant: number
}

const VARIANT_COUNT = 4

export class WallRenderer {
  public readonly view = new Container()

  private segments: WallSegment[] = []
  private contexts: GraphicsContext[] = []
  private metrics: Metrics
  private currentBiome: BiomeId = 'mallorca'

  constructor(metrics: Metrics) {
    this.metrics = metrics
  }

  private buildVariantContext(
    biome: BiomeId,
    metrics: Metrics,
    stepHeight: number,
    variant: number,
  ): GraphicsContext {
    const ctx = new GraphicsContext()
    const pal = BIOME_PALETTES[biome]
    const xs = metrics.unit
    const ys = metrics.yScale
    const wallW = getWallWidth(metrics)

    // Variation offsets per variant index
    const lOut1 = (3 + ((variant * 2) % 5)) * xs
    const lIn1 = (-2 + (variant % 3)) * xs
    const lOut2 = (1 + ((variant + 2) % 4)) * xs

    const rOut1 = (3 + (((variant + 1) * 2) % 5)) * xs
    const rIn1 = (-2 + ((variant + 1) % 3)) * xs
    const rOut2 = (2 + (variant % 4)) * xs

    // Left cliff main body
    ctx
      .poly(
        [
          -12, 0,
          wallW, 0,
          wallW + lOut1, stepHeight * 0.28,
          wallW + lIn1, stepHeight * 0.58,
          wallW + lOut2, stepHeight * 0.82,
          wallW, stepHeight,
          -12, stepHeight,
        ],
        true,
      )
      .fill(pal.rockMain)
      .stroke({ width: 1.6, color: pal.rockEdge })

    // Left cliff inner bevel highlight (sun/moon light from right-top)
    ctx
      .poly(
        [
          wallW - 5 * xs, 0,
          wallW, 0,
          wallW + lOut1, stepHeight * 0.28,
          wallW + lIn1, stepHeight * 0.58,
          wallW + lOut2, stepHeight * 0.82,
          wallW, stepHeight,
          wallW - 4 * xs, stepHeight,
        ],
        true,
      )
      .fill({ color: pal.rockLight, alpha: 0.42 })

    // Right cliff main body
    ctx
      .poly(
        [
          metrics.width + 12, 0,
          metrics.width - wallW, 0,
          metrics.width - wallW - rOut1, stepHeight * 0.34,
          metrics.width - wallW - rIn1, stepHeight * 0.64,
          metrics.width - wallW - rOut2, stepHeight * 0.86,
          metrics.width - wallW, stepHeight,
          metrics.width + 12, stepHeight,
        ],
        true,
      )
      .fill(pal.rockMain)
      .stroke({ width: 1.6, color: pal.rockEdge })

    // Right cliff shadow strip
    ctx
      .poly(
        [
          metrics.width - wallW, 0,
          metrics.width - wallW + 5 * xs, 0,
          metrics.width - wallW + 4 * xs, stepHeight,
          metrics.width - wallW, stepHeight,
          metrics.width - wallW - rOut2, stepHeight * 0.86,
          metrics.width - wallW - rIn1, stepHeight * 0.64,
          metrics.width - wallW - rOut1, stepHeight * 0.34,
        ],
        true,
      )
      .fill({ color: pal.rockEdge, alpha: 0.25 })

    // Rock strata cracks
    ctx
      .moveTo(3 * xs, stepHeight * (0.24 + (variant % 2) * 0.18))
      .lineTo(wallW - 3 * xs, stepHeight * (0.31 + (variant % 2) * 0.18))
      .stroke({ width: 1.3, color: pal.rockEdge, alpha: 0.55 })

    ctx
      .moveTo(metrics.width - 3 * xs, stepHeight * (0.48 - (variant % 2) * 0.14))
      .lineTo(metrics.width - wallW + 3 * xs, stepHeight * (0.55 - (variant % 2) * 0.14))
      .stroke({ width: 1.3, color: pal.rockEdge, alpha: 0.55 })

    // Biome-specific cliff ornaments
    if (biome === 'mallorca') {
      // Mediterranean moss / coastal shrub tufts + occasional blossom
      const tuftY = stepHeight * (0.24 + (variant % 3) * 0.12)
      ctx
        .roundRect(wallW - 4 * xs, tuftY, 8 * xs, 5.5 * ys, 2.8)
        .fill(pal.rockAccent)
      if (variant % 2 === 0) {
        ctx.circle(wallW + 1.5 * xs, tuftY + 1.5 * ys, 1.8 * metrics.unit).fill(0xfef08a)
      }
      const rTuftY = stepHeight * (0.66 - (variant % 2) * 0.16)
      ctx
        .roundRect(metrics.width - wallW - 4 * xs, rTuftY, 8.5 * xs, 5.5 * ys, 2.8)
        .fill(pal.rockAccent)
      if (variant === 1 || variant === 3) {
        ctx.circle(metrics.width - wallW - 1.5 * xs, rTuftY + 2 * ys, 1.7 * metrics.unit).fill(0xfda4af)
      }
    } else if (biome === 'alpine') {
      // Snow caps on ledges + miniature hanging icicles
      const lY = stepHeight * 0.26
      ctx
        .roundRect(wallW - 3 * xs, lY, 9 * xs, 5 * ys, 2.5)
        .fill(pal.rockAccent)
      if (variant % 2 === 0) {
        ctx
          .poly(
            [
              wallW + 1 * xs, lY + 4 * ys,
              wallW + 4.5 * xs, lY + 4 * ys,
              wallW + 2.8 * xs, lY + 11 * ys,
            ],
            true,
          )
          .fill(0xc8e7f8)
      }
      const rY = stepHeight * 0.62
      ctx
        .roundRect(metrics.width - wallW - 6 * xs, rY, 9 * xs, 5 * ys, 2.5)
        .fill(pal.rockAccent)
      if (variant % 2 === 1) {
        ctx
          .poly(
            [
              metrics.width - wallW - 4.5 * xs, rY + 4 * ys,
              metrics.width - wallW - 1 * xs, rY + 4 * ys,
              metrics.width - wallW - 2.8 * xs, rY + 12 * ys,
            ],
            true,
          )
          .fill(0xc8e7f8)
      }
    } else {
      // Twilight Summit: amber cliff crystals / warm trail markers
      const lY = stepHeight * (0.28 + (variant % 2) * 0.16)
      ctx
        .roundRect(wallW - 3 * xs, lY, 6 * xs, 5 * ys, 2)
        .fill(pal.rockAccent)
      if (variant === 0 || variant === 2) {
        ctx.circle(wallW + 2 * xs, lY + 2.5 * ys, 4.5 * metrics.unit).fill({ color: 0xfbbf24, alpha: 0.22 })
      }
      const rY = stepHeight * (0.64 - (variant % 2) * 0.14)
      ctx
        .roundRect(metrics.width - wallW - 3 * xs, rY, 6 * xs, 5 * ys, 2)
        .fill(pal.rockAccent)
      if (variant === 1 || variant === 3) {
        ctx.circle(metrics.width - wallW - 2 * xs, rY + 2.5 * ys, 4.5 * metrics.unit).fill({ color: 0xfbbf24, alpha: 0.22 })
      }
    }

    return ctx
  }

  private clearContexts(): void {
    for (const ctx of this.contexts) {
      ctx.destroy()
    }
    this.contexts = []
  }

  public rebuild(biome: BiomeId, metrics: Metrics): void {
    this.currentBiome = biome
    this.metrics = metrics
    const stepH = Math.max(84, Math.round(96 * metrics.yScale))
    const needed = Math.ceil(metrics.height / stepH) + 2

    this.clearContexts()
    for (let v = 0; v < VARIANT_COUNT; v += 1) {
      this.contexts.push(this.buildVariantContext(biome, metrics, stepH, v))
    }

    while (this.segments.length < needed) {
      const g = new Graphics()
      this.view.addChild(g)
      this.segments.push({
        view: g,
        y: 0,
        variant: this.segments.length % VARIANT_COUNT,
      })
    }

    this.segments.forEach((seg, idx) => {
      seg.view.visible = idx < needed
      if (idx < needed) {
        seg.y = (idx - 1) * stepH
        seg.view.y = seg.y
        seg.view.context = this.contexts[seg.variant]
      }
    })
  }

  public scroll(scrollSpeedY: number, deltaMs: number): void {
    const seconds = deltaMs / 1000
    const stepH = Math.max(84, Math.round(96 * this.metrics.yScale))
    const activeSegs = this.segments.filter((s) => s.view.visible)
    const totalSpan = activeSegs.length * stepH

    for (const seg of activeSegs) {
      seg.y += scrollSpeedY * seconds
      if (seg.y > this.metrics.height + stepH * 0.4) {
        seg.y -= totalSpan
      } else if (seg.y < -stepH * 1.4) {
        seg.y += totalSpan
      }
      seg.view.y = seg.y
    }
  }

  public get biome(): BiomeId {
    return this.currentBiome
  }

  public destroy(): void {
    this.view.destroy({ children: true })
    this.clearContexts()
  }
}

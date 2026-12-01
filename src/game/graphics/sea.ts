import { Container, FillGradient, Graphics } from 'pixi.js'
import type { Metrics } from './types'

export class SeaRenderer {
  public readonly view = new Container()

  private readonly backWaveG = new Graphics()
  private readonly frontWaveG = new Graphics()
  private readonly shimmerG = new Graphics()

  private backGradient: FillGradient | null = null
  private frontGradient: FillGradient | null = null
  private metrics: Metrics

  constructor(metrics: Metrics) {
    this.metrics = metrics
    this.view.addChild(this.backWaveG, this.frontWaveG, this.shimmerG)
    this.rebuild(metrics)
  }

  public rebuild(metrics: Metrics): void {
    this.metrics = metrics
    const { width, height, unit } = metrics
    const waterH = height * 0.46
    const pad = 42

    this.backGradient?.destroy()
    this.frontGradient?.destroy()

    this.backGradient = new FillGradient({
      type: 'linear',
      start: { x: 0, y: 0 },
      end: { x: 0, y: 1 },
      colorStops: [
        { offset: 0, color: 0x45b5c4 },
        { offset: 0.45, color: 0x218696 },
        { offset: 1, color: 0x134e5e },
      ],
    })

    this.frontGradient = new FillGradient({
      type: 'linear',
      start: { x: 0, y: 0 },
      end: { x: 0, y: 1 },
      colorStops: [
        { offset: 0, color: 0x5ad0dd },
        { offset: 0.35, color: 0x1e7e8f },
        { offset: 1, color: 0x0f3f4c },
      ],
    })

    // Back wave crest
    const waves = Math.max(7, Math.round(width / 85))
    const segW = (width + pad * 2) / waves
    this.backWaveG.clear()
    this.backWaveG.moveTo(-pad, 10 * unit)
    for (let i = 0; i < waves; i += 1) {
      const sx = -pad + i * segW
      this.backWaveG.quadraticCurveTo(sx + segW * 0.25, -2 * unit, sx + segW * 0.5, 9 * unit)
      this.backWaveG.quadraticCurveTo(sx + segW * 0.75, 18 * unit, sx + segW, 9 * unit)
    }
    this.backWaveG
      .lineTo(width + pad, waterH)
      .lineTo(-pad, waterH)
      .closePath()
      .fill(this.backGradient)

    // Front wave crest + sunlit foam cap
    this.frontWaveG.clear()
    this.frontWaveG.moveTo(-pad, 17 * unit)
    for (let i = 0; i < waves; i += 1) {
      const sx = -pad + i * segW
      this.frontWaveG.quadraticCurveTo(sx + segW * 0.25, 7 * unit, sx + segW * 0.5, 16 * unit)
      this.frontWaveG.quadraticCurveTo(sx + segW * 0.75, 25 * unit, sx + segW, 16 * unit)
    }
    this.frontWaveG
      .lineTo(width + pad, waterH)
      .lineTo(-pad, waterH)
      .closePath()
      .fill(this.frontGradient)

    // Crisp foam ridge along the front wave crest
    this.frontWaveG.moveTo(-pad, 17 * unit)
    for (let i = 0; i < waves; i += 1) {
      const sx = -pad + i * segW
      this.frontWaveG.quadraticCurveTo(sx + segW * 0.25, 7 * unit, sx + segW * 0.5, 16 * unit)
      this.frontWaveG.quadraticCurveTo(sx + segW * 0.75, 25 * unit, sx + segW, 16 * unit)
    }
    this.frontWaveG.stroke({ width: 3 * unit, color: 0xe6f9fc, alpha: 0.78 })

    // Sunlit specular streaks
    this.shimmerG.clear()
    for (let i = 0; i < 9; i += 1) {
      const sx = ((i * 59 + 14) % Math.max(100, Math.round(width))) - 10
      const sy = (28 + (i % 4) * 14) * unit
      const sw = (22 + (i % 3) * 14) * unit
      this.shimmerG
        .roundRect(sx, sy, sw, 2.8 * unit, 1.4 * unit)
        .fill({ color: 0xe6f7fa, alpha: 0.42 - (i % 3) * 0.08 })
    }
  }

  public update(seaY: number, visualTime: number, visible: boolean): void {
    this.view.visible = visible
    if (!visible) return

    const { unit, xScale } = this.metrics
    const t = visualTime * 0.001

    this.view.position.set(0, seaY)
    this.backWaveG.position.set(Math.sin(t * 1.4) * 7 * xScale, Math.sin(t * 2.1) * 2.5 * unit)
    this.frontWaveG.position.set(Math.cos(t * 1.8) * 8 * xScale, Math.cos(t * 2.6) * 3 * unit)
    this.shimmerG.position.set(Math.sin(t * 1.1) * 10 * xScale, Math.cos(t * 2.4) * 2 * unit)
    this.shimmerG.alpha = 0.68 + Math.sin(t * 3.2) * 0.22
  }

  public destroy(): void {
    this.backGradient?.destroy()
    this.frontGradient?.destroy()
    this.backGradient = null
    this.frontGradient = null
    this.view.destroy({ children: true, context: true })
  }
}

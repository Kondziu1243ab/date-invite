import {
  BlurFilter,
  Container,
  defaultFilterVert,
  FillGradient,
  Filter,
  Graphics,
  Particle,
  ParticleContainer,
  Rectangle,
  Sprite,
  Text,
} from 'pixi.js'
import type { GameTextures } from './textures'
import { BIOME_PALETTES, type BiomeId, type Metrics } from './types'

type SpriteEffect = {
  view: Sprite
  x: number
  y: number
  vx: number
  vy: number
  gravity: number
  life: number
  maxLife: number
  startScale: number
  endScale: number
  startAlpha: number
  scrollFactor: number
}

type FloatingPopup = {
  view: Text
  x: number
  y: number
  vy: number
  life: number
  maxLife: number
  kind: 'star' | 'heart'
}

type AmbientData = {
  particle: Particle
  vx: number
  vy: number
  phase: number
  baseScale: number
  baseAlpha: number
  spin: number
}

type WindStreak = {
  view: Sprite
  x: number
  y: number
  speed: number
  active: boolean
}

const DIZZY_FRAGMENT = `
in vec2 vTextureCoord;
out vec4 finalColor;

uniform sampler2D uTexture;
uniform highp vec4 uInputSize;
uniform highp vec4 uOutputFrame;
uniform highp vec4 uInputClamp;
uniform float uTime;
uniform float uIntensity;

void main() {
  vec2 local = vTextureCoord * uInputSize.xy / uOutputFrame.zw;
  vec2 offset = vec2(
    sin(local.y * 14.0 + uTime * 4.6) * 5.2 * uIntensity,
    cos(local.x * 10.0 + uTime * 3.4) * 2.4 * uIntensity
  ) * uInputSize.zw;
  finalColor = texture(uTexture, clamp(vTextureCoord + offset, uInputClamp.xy, uInputClamp.zw));
}
`

const AMBIENT_COUNT = 84

export class VfxSystem {
  public readonly ambientLayer: ParticleContainer<Particle>
  public readonly fxLayer = new Container()
  public readonly overlayLayer = new Container()

  private readonly textures: GameTextures
  private readonly worldContainer: Container
  private metrics: Metrics
  private currentBiome: BiomeId = 'mallorca'

  private readonly ambientItems: AmbientData[] = []
  private readonly spriteEffects: SpriteEffect[] = []
  private readonly spritePool: Sprite[] = []
  private readonly popups: FloatingPopup[] = []
  private readonly starTextPool: Text[] = []
  private readonly heartTextPool: Text[] = []
  private readonly windStreaks: WindStreak[] = []

  private readonly vignetteG = new Graphics()
  private vignetteGrad: FillGradient | null = null

  private readonly blurFilter: BlurFilter
  private readonly dizzyFilter: Filter
  private dizzyBlend = 0
  private shakeStrength = 0

  constructor(textures: GameTextures, worldContainer: Container, metrics: Metrics) {
    this.textures = textures
    this.worldContainer = worldContainer
    this.metrics = metrics

    this.ambientLayer = new ParticleContainer<Particle>({
      texture: textures.particleAtlas,
      boundsArea: new Rectangle(0, 0, metrics.width, metrics.height),
      dynamicProperties: {
        position: true,
        rotation: true,
        vertex: true,
        color: true,
      },
    })

    for (let i = 0; i < AMBIENT_COUNT; i += 1) {
      const p = new Particle({
        texture: textures.particleFrames.softDot,
        x: ((i * 47 + 17) % 1000) * 0.001 * metrics.width,
        y: ((i * 83 + 31) % 1000) * 0.001 * metrics.height,
        anchorX: 0.5,
        anchorY: 0.5,
      })
      this.ambientLayer.addParticle(p)
      this.ambientItems.push({
        particle: p,
        vx: ((i % 5) - 2) * 8,
        vy: 16 + (i % 6) * 9,
        phase: i * 0.73,
        baseScale: 0.14 + (i % 4) * 0.06,
        baseAlpha: 0.25 + (i % 4) * 0.12,
        spin: ((i % 3) - 1) * 1.4,
      })
    }

    for (let i = 0; i < 10; i += 1) {
      const s = new Sprite(textures.particleFrames.streak)
      s.anchor.set(0.5)
      s.blendMode = 'add'
      s.visible = false
      this.overlayLayer.addChild(s)
      this.windStreaks.push({
        view: s,
        x: 0,
        y: 0,
        speed: 450 + (i % 3) * 110,
        active: false,
      })
    }

    this.overlayLayer.addChild(this.vignetteG)

    this.blurFilter = new BlurFilter({
      strength: 0,
      quality: 3,
      resolution: 'inherit',
    })
    this.blurFilter.repeatEdgePixels = true
    this.blurFilter.enabled = false

    this.dizzyFilter = Filter.from({
      gl: {
        vertex: defaultFilterVert,
        fragment: DIZZY_FRAGMENT,
      },
      resources: {
        dizzyUniforms: {
          uTime: { value: 0, type: 'f32' },
          uIntensity: { value: 0, type: 'f32' },
        },
      },
      resolution: 'inherit',
      padding: 0,
    })
    this.dizzyFilter.enabled = false

    this.worldContainer.filters = null
    this.resize(metrics)
    this.applyBiome('mallorca')
  }

  public resize(metrics: Metrics): void {
    this.metrics = metrics
    const area = new Rectangle(0, 0, metrics.width, metrics.height)
    this.ambientLayer.boundsArea = area
    this.worldContainer.filterArea = area
    this.rebuildVignette()
  }

  private rebuildVignette(): void {
    const { width, height } = this.metrics
    const pal = BIOME_PALETTES[this.currentBiome]
    this.vignetteGrad?.destroy()
    this.vignetteGrad = new FillGradient({
      type: 'radial',
      center: { x: 0.5, y: 0.5 },
      innerRadius: 0.28,
      outerCenter: { x: 0.5, y: 0.5 },
      outerRadius: 0.72,
      colorStops: [
        { offset: 0, color: 'rgba(0, 0, 0, 0)' },
        { offset: 1, color: pal.vignetteColor },
      ],
    })
    this.vignetteG
      .clear()
      .rect(-20, -20, width + 40, height + 40)
      .fill(this.vignetteGrad)
    this.vignetteG.alpha = pal.vignetteAlpha
  }

  public applyBiome(biome: BiomeId): void {
    this.currentBiome = biome
    const pal = BIOME_PALETTES[biome]

    for (let i = 0; i < this.ambientItems.length; i += 1) {
      const item = this.ambientItems[i]
      if (biome === 'alpine') {
        item.particle.texture = i % 3 === 0 ? this.textures.particleFrames.snowflake : this.textures.particleFrames.softDot
        item.particle.tint = pal.ambientParticleTint
        item.baseScale = i % 3 === 0 ? 0.28 + (i % 3) * 0.08 : 0.14 + (i % 4) * 0.05
        item.vy = 26 + (i % 6) * 11
      } else if (biome === 'summit') {
        item.particle.texture = i % 4 === 0 ? this.textures.particleFrames.spark : this.textures.particleFrames.softDot
        item.particle.tint = i % 2 === 0 ? 0xfde68a : 0xf4a261
        item.baseScale = i % 4 === 0 ? 0.24 + (i % 3) * 0.07 : 0.12 + (i % 3) * 0.05
        item.vy = -(10 + (i % 5) * 6) // fireflies drift upward in twilight
      } else {
        item.particle.texture = this.textures.particleFrames.softDot
        item.particle.tint = pal.ambientParticleTint
        item.baseScale = 0.14 + (i % 4) * 0.05
        item.vy = 14 + (i % 5) * 7
      }
      item.particle.scaleX = item.baseScale * this.metrics.unit
      item.particle.scaleY = item.baseScale * this.metrics.unit
      item.particle.alpha = item.baseAlpha
    }
    this.ambientLayer.update()
    this.rebuildVignette()
  }

  public addShake(strength: number): void {
    this.shakeStrength = Math.max(this.shakeStrength, strength)
  }

  private acquireSprite(texture: Sprite['texture'], addBlend = false): Sprite {
    let sprite = this.spritePool.pop()
    if (!sprite) {
      sprite = new Sprite(texture)
      sprite.anchor.set(0.5)
      this.fxLayer.addChild(sprite)
    } else {
      sprite.texture = texture
    }
    sprite.blendMode = addBlend ? 'add' : 'normal'
    sprite.visible = true
    sprite.rotation = 0
    return sprite
  }

  public spawnChalk(x: number, y: number, direction: -1 | 1): void {
    const u = this.metrics.unit
    for (let i = 0; i < 4; i += 1) {
      const sprite = this.acquireSprite(this.textures.chalkPuff, false)
      sprite.tint = 0xfcfbf8
      const startScale = (0.28 + Math.random() * 0.14) * u
      sprite.position.set(x + (Math.random() - 0.5) * 14 * u, y + 12 * u)
      sprite.scale.set(startScale)
      sprite.alpha = 0.78

      this.spriteEffects.push({
        view: sprite,
        x: sprite.x,
        y: sprite.y,
        vx: (-direction * 46 + (Math.random() - 0.5) * 38) * this.metrics.xScale,
        vy: (55 + Math.random() * 60) * this.metrics.yScale,
        gravity: 48 * this.metrics.yScale,
        life: 0,
        maxLife: 0.34 + Math.random() * 0.16,
        startScale,
        endScale: startScale * 1.8,
        startAlpha: 0.78,
        scrollFactor: 0.55,
      })
    }
  }

  public spawnSplash(x: number, y: number): void {
    const u = this.metrics.unit
    // Expanding water ripples
    for (let r = 0; r < 2; r += 1) {
      const ring = this.acquireSprite(this.textures.ring, false)
      ring.tint = r === 0 ? 0xffffff : 0x9be7f2
      const s0 = 0.25 * u
      ring.position.set(x, y + 4 * u)
      ring.scale.set(s0, s0 * 0.42)
      ring.alpha = 0.9
      this.spriteEffects.push({
        view: ring,
        x: ring.x,
        y: ring.y,
        vx: 0,
        vy: 0,
        gravity: 0,
        life: -r * 0.12,
        maxLife: 0.52,
        startScale: s0,
        endScale: 1.75 * u,
        startAlpha: 0.85,
        scrollFactor: 0,
      })
    }

    // Water droplets
    for (let i = 0; i < 20; i += 1) {
      const isFoam = i % 2 === 0
      const sprite = this.acquireSprite(this.textures.chalkPuff, false)
      sprite.tint = isFoam ? 0xffffff : 0x9be7f2
      const startScale = (0.24 + Math.random() * 0.16) * u
      sprite.position.set(x + (Math.random() - 0.5) * 20 * u, y - 4 * u)
      sprite.scale.set(startScale)
      sprite.alpha = 0.9

      this.spriteEffects.push({
        view: sprite,
        x: sprite.x,
        y: sprite.y,
        vx: (Math.random() - 0.5) * 220 * this.metrics.xScale,
        vy: (-185 - Math.random() * 140) * this.metrics.yScale,
        gravity: 420 * this.metrics.yScale,
        life: 0,
        maxLife: 0.48 + Math.random() * 0.25,
        startScale,
        endScale: startScale * 1.4,
        startAlpha: 0.9,
        scrollFactor: 0,
      })
    }
  }

  public spawnPickupBurst(x: number, y: number, kind: 'star' | 'heart'): void {
    const u = this.metrics.unit
    const color = kind === 'star' ? 0xfde68a : 0xfda4af
    const ringColor = kind === 'star' ? 0xfbbf24 : 0xf87171

    // Expanding glow ring
    const ring = this.acquireSprite(this.textures.ring, true)
    ring.tint = ringColor
    const rScale = 0.22 * u
    ring.position.set(x, y)
    ring.scale.set(rScale)
    ring.alpha = 0.9
    this.spriteEffects.push({
      view: ring,
      x,
      y,
      vx: 0,
      vy: 0,
      gravity: 0,
      life: 0,
      maxLife: 0.36,
      startScale: rScale,
      endScale: 1.15 * u,
      startAlpha: 0.9,
      scrollFactor: 0.2,
    })

    // Radial sparks
    for (let i = 0; i < 8; i += 1) {
      const angle = (i / 8) * Math.PI * 2 + Math.random() * 0.3
      const speed = (65 + Math.random() * 65) * u
      const spark = this.acquireSprite(this.textures.particleFrames.spark, true)
      spark.tint = color
      const s0 = (0.34 + Math.random() * 0.18) * u
      spark.position.set(x, y)
      spark.scale.set(s0)
      spark.rotation = angle
      spark.alpha = 1

      this.spriteEffects.push({
        view: spark,
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        gravity: 45 * this.metrics.yScale,
        life: 0,
        maxLife: 0.34 + Math.random() * 0.14,
        startScale: s0,
        endScale: 0.06 * u,
        startAlpha: 1,
        scrollFactor: 0.2,
      })
    }

    // Floating +1 popup text (static Text reused from pool = zero GPU re-upload)
    const textPool = kind === 'star' ? this.starTextPool : this.heartTextPool
    let label = textPool.pop()
    if (!label) {
      label = new Text({
        text: kind === 'star' ? '+1 ★' : '+1 ♥',
        style: {
          fontFamily: 'system-ui, -apple-system, sans-serif',
          fontSize: 15,
          fontWeight: '800',
          fill: kind === 'star' ? 0xfef08a : 0xfda4af,
          stroke: { color: 0x1e2426, width: 3 },
        },
      })
      label.anchor.set(0.5)
      this.fxLayer.addChild(label)
    }
    label.visible = true
    label.scale.set(u)
    label.alpha = 1
    label.position.set(x, y - 10 * u)
    this.popups.push({
      view: label,
      x: label.x,
      y: label.y,
      vy: -48 * this.metrics.yScale,
      life: 0,
      maxLife: 0.68,
      kind,
    })
  }

  public spawnTrailMote(x: number, y: number, tint: number): void {
    const u = this.metrics.unit
    const mote = this.acquireSprite(this.textures.particleFrames.softDot, true)
    mote.tint = tint
    const s0 = 0.24 * u
    mote.position.set(x + (Math.random() - 0.5) * 6 * u, y)
    mote.scale.set(s0)
    mote.alpha = 0.65

    this.spriteEffects.push({
      view: mote,
      x: mote.x,
      y: mote.y,
      vx: (Math.random() - 0.5) * 14 * u,
      vy: -20 * this.metrics.yScale,
      gravity: 0,
      life: 0,
      maxLife: 0.26,
      startScale: s0,
      endScale: 0.04 * u,
      startAlpha: 0.65,
      scrollFactor: 0.3,
    })
  }

  public update(
    deltaMs: number,
    scrollSpeedY: number,
    visualTime: number,
    windX: number,
    isDizzy: boolean,
  ): void {
    const seconds = deltaMs / 1000
    const { width, height, xScale, yScale, unit } = this.metrics
    const t = visualTime * 0.001

    // 1. Ambient ParticleContainer update (1 draw call)
    for (const item of this.ambientItems) {
      const p = item.particle
      p.x += (item.vx * xScale + windX * 0.9 + Math.sin(t * 1.6 + item.phase) * 12 * xScale) * seconds
      p.y += (scrollSpeedY * 0.32 + item.vy * yScale) * seconds
      p.rotation += item.spin * seconds
      p.alpha = item.baseAlpha * (0.75 + Math.sin(t * 2.4 + item.phase) * 0.25)

      if (p.y > height + 14) {
        p.y = -12
        p.x = Math.random() * width
      } else if (p.y < -14) {
        p.y = height + 12
        p.x = Math.random() * width
      }
      if (p.x > width + 14) p.x = -12
      else if (p.x < -14) p.x = width + 12
    }

    // 2. Wind streaks during active wind events
    const windActive = Math.abs(windX) > 25
    const windSign = windX >= 0 ? 1 : -1
    for (let i = 0; i < this.windStreaks.length; i += 1) {
      const ws = this.windStreaks[i]
      if (!ws.active && windActive && Math.random() < seconds * 4.5) {
        ws.active = true
        ws.x = windSign > 0 ? -40 : width + 40
        ws.y = (0.1 + Math.random() * 0.8) * height
        ws.view.visible = true
        ws.view.tint = this.currentBiome === 'summit' ? 0xfde68a : 0xe0f2fe
        ws.view.alpha = 0.28 + Math.random() * 0.16
        ws.view.scale.set((1.4 + Math.random() * 1.1) * unit, (0.35 + Math.random() * 0.2) * unit)
        ws.view.rotation = windSign * 0.12
      }
      if (ws.active) {
        ws.x += windSign * ws.speed * xScale * seconds
        ws.y += 42 * yScale * seconds
        ws.view.position.set(ws.x, ws.y)
        if ((windSign > 0 && ws.x > width + 60) || (windSign < 0 && ws.x < -60)) {
          ws.active = false
          ws.view.visible = false
        }
      }
    }

    // 3. Sprite effects (chalk, sparks, rings, splash)
    const scrollDeltaY = scrollSpeedY * seconds
    for (let i = this.spriteEffects.length - 1; i >= 0; i -= 1) {
      const fx = this.spriteEffects[i]
      fx.life += seconds
      if (fx.life < 0) {
        fx.view.visible = false
        continue
      }
      fx.view.visible = true
      if (fx.life >= fx.maxLife) {
        fx.view.visible = false
        this.spritePool.push(fx.view)
        this.spriteEffects.splice(i, 1)
        continue
      }
      const ratio = fx.life / fx.maxLife
      fx.vy += fx.gravity * seconds
      fx.x += fx.vx * seconds
      fx.y += fx.vy * seconds + scrollDeltaY * fx.scrollFactor
      fx.view.position.set(fx.x, fx.y)
      const s = fx.startScale + (fx.endScale - fx.startScale) * ratio
      if (fx.view.texture === this.textures.ring && fx.scrollFactor === 0) {
        fx.view.scale.set(s, s * 0.42)
      } else {
        fx.view.scale.set(s)
      }
      fx.view.alpha = fx.startAlpha * (1 - ratio)
    }

    // 4. Floating popups
    for (let i = this.popups.length - 1; i >= 0; i -= 1) {
      const pop = this.popups[i]
      pop.life += seconds
      if (pop.life >= pop.maxLife) {
        pop.view.visible = false
        if (pop.kind === 'star') this.starTextPool.push(pop.view)
        else this.heartTextPool.push(pop.view)
        this.popups.splice(i, 1)
        continue
      }
      const p = pop.life / pop.maxLife
      pop.y += pop.vy * seconds
      pop.view.position.set(pop.x, pop.y)
      pop.view.alpha = p < 0.25 ? p / 0.25 : 1 - (p - 0.25) / 0.75
    }

    // 5. GPU Dizzy Filter (replaces CSS .dizzy blur/rotate hack)
    const targetDizzy = isDizzy ? 1 : 0
    this.dizzyBlend += (targetDizzy - this.dizzyBlend) * Math.min(1, seconds * 6)
    if (this.dizzyBlend > 0.01) {
      if (!this.worldContainer.filters) {
        this.worldContainer.filters = [this.blurFilter, this.dizzyFilter]
      }
      this.blurFilter.enabled = true
      this.dizzyFilter.enabled = true
      this.blurFilter.strength = (1.6 + Math.sin(t * 3.8) * 0.7) * this.dizzyBlend
      const uniforms = this.dizzyFilter.resources.dizzyUniforms.uniforms
      uniforms.uTime = t
      uniforms.uIntensity = this.dizzyBlend
    } else {
      this.blurFilter.enabled = false
      this.dizzyFilter.enabled = false
      if (this.worldContainer.filters !== null) {
        this.worldContainer.filters = null
      }
      this.dizzyBlend = 0
    }

    // 6. Camera shake on worldContainer
    if (this.shakeStrength > 0.2) {
      this.worldContainer.position.set(
        (Math.random() - 0.5) * 2 * this.shakeStrength,
        (Math.random() - 0.5) * 2 * this.shakeStrength,
      )
      this.shakeStrength *= Math.pow(0.001, seconds)
    } else {
      this.shakeStrength = 0
      this.worldContainer.position.set(0, 0)
    }
  }

  public destroy(): void {
    this.vignetteGrad?.destroy()
    this.vignetteGrad = null
    this.worldContainer.filters = null
    this.blurFilter.destroy()
    this.dizzyFilter.destroy()
    this.ambientLayer.destroy({ children: true })
    this.fxLayer.destroy({ children: true })
    this.overlayLayer.destroy({ children: true })
  }
}

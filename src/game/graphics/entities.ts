import { Container, Graphics, GraphicsContext, Sprite } from 'pixi.js'
import type { GameTextures } from './textures'
import type { BiomeId, EntityKind, HazardVariant } from './types'

export type VisualEntity = {
  view: Container
  bodyG: Graphics
  glow: Sprite
  batRig: Container
  batLeftWing: Graphics
  batRightWing: Graphics
  kind: EntityKind
  hazardVariant?: HazardVariant
  x: number
  y: number
  vx: number
  vy: number
  radius: number
  spin: number
  ageMs: number
  active: boolean
}

type Telegraph = {
  view: Graphics
  life: number
  maxLife: number
  active: boolean
}

export class EntityVisuals {
  public readonly itemLayer = new Container()
  public readonly hazardLayer = new Container()
  public readonly telegraphLayer = new Container()

  private readonly textures: GameTextures
  private readonly contexts: {
    star: GraphicsContext
    heart: GraphicsContext
    boulder: GraphicsContext
    icicle: GraphicsContext
    meteor: GraphicsContext
    batBody: GraphicsContext
    batLeftWing: GraphicsContext
    batRightWing: GraphicsContext
  }

  private readonly pool: VisualEntity[] = []
  private readonly telegraphs: Telegraph[] = []
  private readonly telegraphPool: Telegraph[] = []

  constructor(textures: GameTextures) {
    this.textures = textures
    this.contexts = this.buildSharedContexts()
  }

  private buildSharedContexts() {
    // 1. Trail Star (r=11 in canonical unit=1 space)
    const star = new GraphicsContext()
      .star(0, 0, 4, 11.5, 5.2, 0)
      .fill(0xf3c669)
      .stroke({ width: 1.4, color: 0xb47926 })
      .star(0, 0, 4, 6.2, 2.8, Math.PI / 4)
      .fill(0xfef08a)
      .circle(0, 0, 2.8)
      .fill(0xffffff)

    // 2. Heart (r=14 in canonical unit=1 space)
    const hr = 14
    const heart = new GraphicsContext()
      .circle(-hr * 0.45, -hr * 0.2, hr * 0.56)
      .fill(0xd94f4b)
      .circle(hr * 0.45, -hr * 0.2, hr * 0.56)
      .fill(0xd94f4b)
      .poly([-hr * 0.99, 0, hr * 0.99, 0, 0, hr * 1.18], true)
      .fill(0xd94f4b)
      .circle(-hr * 0.36, -hr * 0.34, hr * 0.2)
      .fill({ color: 0xffffff, alpha: 0.78 })
      .circle(-hr * 0.16, -hr * 0.44, hr * 0.09)
      .fill({ color: 0xffffff, alpha: 0.65 })

    // 3. Mallorca Limestone Boulder (r=16)
    const br = 16
    const boulder = new GraphicsContext()
      .poly(
        [
          -br * 0.72, -br * 0.38,
          0, -br * 0.92,
          br * 0.82, -br * 0.32,
          br * 0.72, br * 0.62,
          -br * 0.22, br * 0.86,
          -br * 0.88, br * 0.34,
        ],
        true,
      )
      .fill(0xb59e7d)
      .stroke({ width: 1.5, color: 0x6f5b42 })
      .poly(
        [
          -br * 0.66, -br * 0.34,
          0, -br * 0.84,
          br * 0.72, -br * 0.3,
          br * 0.2, -br * 0.06,
          -br * 0.34, -br * 0.18,
        ],
        true,
      )
      .fill({ color: 0xd9c7ad, alpha: 0.58 })
      .moveTo(-br * 0.32, -br * 0.15)
      .lineTo(br * 0.28, br * 0.22)
      .stroke({ width: 1.4, color: 0x705d44, alpha: 0.75 })

    // 4. Alpine Faceted Icicle (r=18)
    const ir = 18
    const icicle = new GraphicsContext()
      .poly([-ir * 0.65, -ir * 0.82, ir * 0.65, -ir * 0.82, 0, ir * 1.08], true)
      .fill(0xaed9f0)
      .stroke({ width: 1.5, color: 0x4b7796 })
      .poly([0, -ir * 0.82, ir * 0.65, -ir * 0.82, 0, ir * 1.08], true)
      .fill({ color: 0x7eb6d9, alpha: 0.55 })
      .poly([-ir * 0.32, -ir * 0.68, 0, -ir * 0.68, -ir * 0.04, ir * 0.58], true)
      .fill(0xf0f9ff)

    // 5. Summit Meteor (r=14, tail points toward -Y)
    const meteor = new GraphicsContext()
      .moveTo(-9.5, -2)
      .quadraticCurveTo(-4, -27, 0, -42)
      .quadraticCurveTo(4, -27, 9.5, -2)
      .closePath()
      .fill({ color: 0xf4a261, alpha: 0.45 })
      .moveTo(-5.5, 0)
      .quadraticCurveTo(-2, -19, 0, -31)
      .quadraticCurveTo(2, -19, 5.5, 0)
      .closePath()
      .fill({ color: 0xfde68a, alpha: 0.78 })
      .poly([0, 12, 9.5, 3, 7, -7, -7, -7, -9.5, 3], true)
      .fill(0xe76f51)
      .stroke({ width: 1.4, color: 0xfef3c7 })
      .circle(-2, 1.5, 3.6)
      .fill(0xfef3c7)

    // 6. Articulated Bat parts (r=13)
    const batBody = new GraphicsContext()
      .poly([-4.5, -5, -6, -12, -1, -7], true)
      .fill(0x4b4463)
      .poly([4.5, -5, 6, -12, 1, -7], true)
      .fill(0x4b4463)
      .ellipse(0, 0, 6.5, 8.5)
      .fill(0x4b4463)
      .stroke({ width: 1.2, color: 0x1e1b29 })
      .circle(-2.3, -2, 1.6)
      .fill(0xfde68a)
      .circle(2.3, -2, 1.6)
      .fill(0xfde68a)

    const batLeftWing = new GraphicsContext()
      .moveTo(0, -1)
      .quadraticCurveTo(-9, -13, -19, -3)
      .quadraticCurveTo(-13, 6, -4, 3)
      .closePath()
      .fill(0x3a354d)
      .stroke({ width: 1.2, color: 0x1e1b29 })

    const batRightWing = new GraphicsContext()
      .moveTo(0, -1)
      .quadraticCurveTo(9, -13, 19, -3)
      .quadraticCurveTo(13, 6, 4, 3)
      .closePath()
      .fill(0x3a354d)
      .stroke({ width: 1.2, color: 0x1e1b29 })

    return {
      star,
      heart,
      boulder,
      icicle,
      meteor,
      batBody,
      batLeftWing,
      batRightWing,
    }
  }

  public acquire(kind: EntityKind, biome: BiomeId, hazardVariant: HazardVariant | undefined, unit: number): VisualEntity {
    let entity = this.pool.pop()
    if (!entity) {
      const view = new Container()
      const glow = new Sprite(this.textures.softGlow)
      glow.anchor.set(0.5)
      glow.blendMode = 'add'

      const bodyG = new Graphics()
      const batRig = new Container()
      const batBody = new Graphics(this.contexts.batBody)
      const batLeftWing = new Graphics(this.contexts.batLeftWing)
      const batRightWing = new Graphics(this.contexts.batRightWing)
      batLeftWing.position.set(-4, -1)
      batRightWing.position.set(4, -1)
      batRig.addChild(batLeftWing, batRightWing, batBody)

      view.addChild(glow, bodyG, batRig)

      entity = {
        view,
        bodyG,
        glow,
        batRig,
        batLeftWing,
        batRightWing,
        kind,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        radius: 14,
        spin: 0,
        ageMs: 0,
        active: false,
      }
    }

    entity.kind = kind
    entity.hazardVariant = hazardVariant
    entity.active = true
    entity.ageMs = 0
    entity.view.visible = true
    entity.view.rotation = 0
    entity.view.alpha = 1
    entity.view.scale.set(unit)

    const targetLayer = kind === 'hazard' ? this.hazardLayer : this.itemLayer
    if (entity.view.parent !== targetLayer) targetLayer.addChild(entity.view)

    this.configureEntityVisuals(entity, biome, unit)
    return entity
  }

  private configureEntityVisuals(entity: VisualEntity, biome: BiomeId, unit: number): void {
    entity.batRig.visible = false
    entity.bodyG.visible = true
    entity.glow.visible = false

    if (entity.kind === 'star') {
      entity.radius = 11 * unit
      entity.bodyG.context = this.contexts.star
      entity.glow.visible = true
      entity.glow.tint = 0xfbbf24
      entity.glow.alpha = 0.55
      entity.glow.scale.set(0.62)
      return
    }

    if (entity.kind === 'heart') {
      entity.radius = 14 * unit
      entity.bodyG.context = this.contexts.heart
      entity.glow.visible = true
      entity.glow.tint = 0xf87171
      entity.glow.alpha = 0.45
      entity.glow.scale.set(0.68)
      return
    }

    if (biome === 'summit') {
      if (entity.hazardVariant === 'bat') {
        entity.radius = 13 * unit
        entity.bodyG.visible = false
        entity.batRig.visible = true
        return
      }
      entity.radius = 14 * unit
      entity.bodyG.context = this.contexts.meteor
      entity.glow.visible = true
      entity.glow.tint = 0xf59e0b
      entity.glow.alpha = 0.48
      entity.glow.scale.set(0.72)
      return
    }

    if (biome === 'alpine') {
      entity.radius = 18 * unit
      entity.bodyG.context = this.contexts.icicle
      return
    }

    entity.radius = 16 * unit
    entity.bodyG.context = this.contexts.boulder
  }

  public updateVisual(entity: VisualEntity, deltaMs: number, visualTime: number, unit: number): void {
    entity.ageMs += deltaMs
    const t = visualTime * 0.001

    if (entity.kind === 'star') {
      const pulse = 1 + Math.sin(t * 6 + entity.x * 0.05) * 0.08
      entity.view.scale.set(unit * pulse)
      entity.glow.alpha = 0.45 + Math.sin(t * 7) * 0.18
      return
    }

    if (entity.kind === 'heart') {
      const beat = 1 + Math.pow(Math.max(0, Math.sin(t * 5.2)), 4) * 0.14
      entity.view.scale.set(unit * beat)
      entity.glow.alpha = 0.35 + Math.sin(t * 5.2) * 0.14
      return
    }

    if (entity.kind === 'hazard' && entity.hazardVariant === 'bat') {
      const flap = Math.sin(visualTime * 0.018 + entity.x * 0.04) * 0.55
      entity.batLeftWing.rotation = flap
      entity.batRightWing.rotation = -flap
      entity.view.rotation = Math.sin(visualTime * 0.006) * 0.07
      return
    }

    if (entity.kind === 'hazard' && entity.hazardVariant === 'meteor') {
      entity.glow.alpha = 0.42 + Math.sin(t * 14 + entity.y * 0.05) * 0.16
    }
  }

  public spawnTelegraph(x: number, unit: number, tint = 0xf59e0b): void {
    let tel = this.telegraphPool.pop()
    if (!tel) {
      const g = new Graphics()
        .poly([-7, -6, 7, -6, 0, 5], true)
        .fill(0xffffff)
        .stroke({ width: 1.2, color: 0x1e2426 })
      this.telegraphLayer.addChild(g)
      tel = { view: g, life: 0, maxLife: 0.42, active: false }
    }
    tel.active = true
    tel.life = 0
    tel.maxLife = 0.42
    tel.view.tint = tint
    tel.view.visible = true
    tel.view.scale.set(unit)
    tel.view.position.set(x, 14 * unit)
    tel.view.alpha = 0.9
    this.telegraphs.push(tel)
  }

  public updateTelegraphs(deltaMs: number): void {
    const seconds = deltaMs / 1000
    for (let i = this.telegraphs.length - 1; i >= 0; i -= 1) {
      const tel = this.telegraphs[i]
      tel.life += seconds
      if (tel.life >= tel.maxLife) {
        tel.active = false
        tel.view.visible = false
        this.telegraphPool.push(tel)
        this.telegraphs.splice(i, 1)
        continue
      }
      const p = tel.life / tel.maxLife
      tel.view.alpha = (1 - p) * (0.65 + Math.sin(tel.life * 28) * 0.35)
    }
  }

  public recycle(entity: VisualEntity): void {
    entity.active = false
    entity.view.visible = false
    this.pool.push(entity)
  }

  public destroy(): void {
    this.itemLayer.destroy({ children: true })
    this.hazardLayer.destroy({ children: true })
    this.telegraphLayer.destroy({ children: true })
    Object.values(this.contexts).forEach((ctx) => ctx.destroy())
  }
}

import { Container, FillGradient, Graphics, GraphicsContext, Sprite } from 'pixi.js'
import type { GameTextures } from './textures'
import type { BiomeId, EntityKind, HazardVariant } from './types'

export type VisualEntity = {
  view: Container
  bodyG: Graphics
  glow: Sprite
  flameAura: Graphics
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
  baseX: number
  baseY: number
  dirX: number
  active: boolean
}

export class EntityVisuals {
  public readonly itemLayer = new Container()
  public readonly hazardLayer = new Container()
  public readonly telegraphLayer = new Container()

  private readonly textures: GameTextures
  private meteorTailGrad: FillGradient | null = null
  private meteorInnerGrad: FillGradient | null = null
  private readonly contexts: {
    star: GraphicsContext
    heart: GraphicsContext
    boulder: GraphicsContext
    icicle: GraphicsContext
    meteor: GraphicsContext
    meteorAura: GraphicsContext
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

    // 5. Upgraded Fiery Twilight Meteor (r=14, tail points toward -Y)
    this.meteorTailGrad = new FillGradient({
      type: 'linear',
      start: { x: 0, y: 1 },
      end: { x: 0, y: 0 },
      colorStops: [
        { offset: 0, color: 'rgba(251, 146, 60, 0.92)' },
        { offset: 0.45, color: 'rgba(244, 63, 94, 0.48)' },
        { offset: 1, color: 'rgba(139, 92, 246, 0)' },
      ],
    })
    this.meteorInnerGrad = new FillGradient({
      type: 'linear',
      start: { x: 0, y: 1 },
      end: { x: 0, y: 0 },
      colorStops: [
        { offset: 0, color: 0xffffff },
        { offset: 0.35, color: 0xfef08a },
        { offset: 1, color: 'rgba(251, 146, 60, 0)' },
      ],
    })

    // Flickering outer plasma cone (animated in updateVisual)
    const meteorAura = new GraphicsContext()
      .moveTo(-13, 3)
      .quadraticCurveTo(-8, -28, 0, -52)
      .quadraticCurveTo(8, -28, 13, 3)
      .quadraticCurveTo(0, 16, -13, 3)
      .closePath()
      .fill(this.meteorTailGrad)
      .moveTo(-7, 2)
      .quadraticCurveTo(-3.5, -20, 0, -37)
      .quadraticCurveTo(3.5, -20, 7, 2)
      .closePath()
      .fill(this.meteorInnerGrad)

    // Scorched molten asteroid core with glowing lava cracks & shock rim
    const meteor = new GraphicsContext()
      // Leading-edge bow shock arc
      .arc(0, 3, 12.5, 0.22, Math.PI - 0.22)
      .stroke({ width: 2.4, color: 0xfef08a, alpha: 0.85, cap: 'round' })
      // Jagged asteroid silhouette
      .poly(
        [
          0, 12.5,
          8.5, 8,
          11, 0,
          7, -8.5,
          0, -10.5,
          -7.5, -8,
          -11, 1,
          -7.5, 8.5,
        ],
        true,
      )
      .fill(0x52251d)
      .stroke({ width: 1.5, color: 0xfdba74 })
      // Shaded side facet
      .poly([0, 12.5, 8.5, 8, 11, 0, 7, -8.5, 1, -2], true)
      .fill({ color: 0x2e130e, alpha: 0.72 })
      // Glowing molten fissures
      .moveTo(-6, -3)
      .lineTo(-1, 1)
      .lineTo(4, -4)
      .moveTo(-1, 1)
      .lineTo(1.5, 8)
      .stroke({ width: 1.8, color: 0xfde047, cap: 'round', join: 'round' })
      // Incandescent hot core
      .circle(-1.5, 2, 3.8)
      .fill(0xfb923c)
      .circle(-1.5, 2, 2.1)
      .fill(0xfffbeb)

    // 6. Upgraded Articulated Twilight Bat (r=13)
    const batBody = new GraphicsContext()
      // Left & right pointed ears with inner plum hollows
      .poly([-5.5, -5.5, -8.5, -15, -1.5, -8.5], true)
      .fill(0x3a3254)
      .stroke({ width: 1.2, color: 0x161224 })
      .poly([-5.3, -7, -7.2, -12.5, -2.8, -8.5], true)
      .fill(0xa86b8e)
      .poly([5.5, -5.5, 8.5, -15, 1.5, -8.5], true)
      .fill(0x3a3254)
      .stroke({ width: 1.2, color: 0x161224 })
      .poly([5.3, -7, 7.2, -12.5, 2.8, -8.5], true)
      .fill(0xa86b8e)
      // Plump torso + head fur silhouette
      .ellipse(0, 2, 6.2, 7.6)
      .fill(0x3c3457)
      .stroke({ width: 1.2, color: 0x161224 })
      .ellipse(0, 3.2, 3.6, 4.6)
      .fill({ color: 0x5c527f, alpha: 0.65 })
      // Cute furry head + cheek tufts
      .poly([-7.5, -3.5, -6, -7, 0, -8.5, 6, -7, 7.5, -3.5, 5.5, 0.5, -5.5, 0.5], true)
      .fill(0x4a4169)
      .stroke({ width: 1.2, color: 0x161224 })
      // Glowing amber eyes with dark pupils + white glint
      .ellipse(-2.8, -3.2, 2.1, 1.6)
      .fill(0xfde047)
      .ellipse(2.8, -3.2, 2.1, 1.6)
      .fill(0xfde047)
      .circle(-2.6, -3.2, 0.85)
      .fill(0x161224)
      .circle(2.6, -3.2, 0.85)
      .fill(0x161224)
      .circle(-3.2, -3.7, 0.5)
      .fill(0xffffff)
      .circle(2.0, -3.7, 0.5)
      .fill(0xffffff)
      // Tiny nose & fangs
      .poly([-1, -1.2, 1, -1.2, 0, -0.2], true)
      .fill(0xd48ca8)
      .poly([-2.1, 0.3, -1.4, 2.1, -0.7, 0.3], true)
      .fill(0xf8fafc)
      .poly([0.7, 0.3, 1.4, 2.1, 2.1, 0.3], true)
      .fill(0xf8fafc)

    // Scalloped bat wings with bone struts
    const batLeftWing = new GraphicsContext()
      .moveTo(0, -1)
      .quadraticCurveTo(-10, -14, -22, -6)
      .quadraticCurveTo(-17, 0, -18, 4.5)
      .quadraticCurveTo(-13, 1, -10.5, 5.5)
      .quadraticCurveTo(-6.5, 2, -2, 5)
      .closePath()
      .fill(0x312a47)
      .stroke({ width: 1.2, color: 0x161224 })
      // Wing leading bone & membrane ribs
      .moveTo(0, -1)
      .quadraticCurveTo(-10, -12.5, -21, -5.5)
      .stroke({ width: 1.5, color: 0x6b608f, cap: 'round' })
      .moveTo(-9, -6.5)
      .lineTo(-17.5, 3.8)
      .moveTo(-6, -4.5)
      .lineTo(-10.5, 5)
      .stroke({ width: 1, color: 0x564c78, cap: 'round' })
      // Tiny wing thumb claw
      .poly([-9.5, -8.5, -11, -12, -7.8, -8.8], true)
      .fill(0xcbd5e1)

    const batRightWing = new GraphicsContext()
      .moveTo(0, -1)
      .quadraticCurveTo(10, -14, 22, -6)
      .quadraticCurveTo(17, 0, 18, 4.5)
      .quadraticCurveTo(13, 1, 10.5, 5.5)
      .quadraticCurveTo(6.5, 2, 2, 5)
      .closePath()
      .fill(0x312a47)
      .stroke({ width: 1.2, color: 0x161224 })
      .moveTo(0, -1)
      .quadraticCurveTo(10, -12.5, 21, -5.5)
      .stroke({ width: 1.5, color: 0x6b608f, cap: 'round' })
      .moveTo(9, -6.5)
      .lineTo(17.5, 3.8)
      .moveTo(6, -4.5)
      .lineTo(10.5, 5)
      .stroke({ width: 1, color: 0x564c78, cap: 'round' })
      .poly([9.5, -8.5, 11, -12, 7.8, -8.8], true)
      .fill(0xcbd5e1)

    return {
      star,
      heart,
      boulder,
      icicle,
      meteor,
      meteorAura,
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

      const flameAura = new Graphics(this.contexts.meteorAura)
      flameAura.blendMode = 'add'
      flameAura.visible = false

      const bodyG = new Graphics()
      const batRig = new Container()
      const batBody = new Graphics(this.contexts.batBody)
      const batLeftWing = new Graphics(this.contexts.batLeftWing)
      const batRightWing = new Graphics(this.contexts.batRightWing)
      batLeftWing.position.set(-4.5, -1)
      batRightWing.position.set(4.5, -1)
      batRig.addChild(batLeftWing, batRightWing, batBody)

      view.addChild(glow, flameAura, bodyG, batRig)

      entity = {
        view,
        bodyG,
        glow,
        flameAura,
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
    entity.flameAura.visible = false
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
        entity.glow.visible = true
        entity.glow.tint = 0x8b5cf6
        entity.glow.alpha = 0.28
        entity.glow.scale.set(0.74)
        return
      }
      entity.radius = 14 * unit
      entity.bodyG.context = this.contexts.meteor
      entity.flameAura.visible = true
      entity.glow.visible = true
      entity.glow.tint = 0xf97316
      entity.glow.alpha = 0.58
      entity.glow.scale.set(0.84)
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
      const flap = Math.sin(visualTime * 0.017 + entity.x * 0.04) * 0.58
      entity.batLeftWing.rotation = flap
      entity.batRightWing.rotation = -flap
      entity.view.rotation = Math.sin(visualTime * 0.006) * 0.08
      entity.glow.alpha = 0.22 + Math.sin(t * 6) * 0.08
      return
    }

    if (entity.kind === 'hazard' && entity.hazardVariant === 'meteor') {
      const flicker = 0.94 + Math.sin(t * 22 + entity.y * 0.09) * 0.09
      entity.flameAura.scale.set(0.95 + Math.cos(t * 18) * 0.07, flicker)
      entity.glow.alpha = 0.48 + Math.sin(t * 16 + entity.y * 0.05) * 0.18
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
      tel = { view: g, life: 0, maxLife: 0.44, baseX: 0, baseY: 0, dirX: 0, active: false }
    }
    tel.active = true
    tel.life = 0
    tel.maxLife = 0.44
    tel.baseX = x
    tel.baseY = 14 * unit
    tel.dirX = 0
    tel.view.tint = tint
    tel.view.visible = true
    tel.view.rotation = 0
    tel.view.scale.set(unit)
    tel.view.position.set(tel.baseX, tel.baseY)
    tel.view.alpha = 0.9
    this.telegraphs.push(tel)
  }

  public spawnSideTelegraph(side: -1 | 1, edgeX: number, y: number, unit: number, tint = 0xc084fc): void {
    let tel = this.telegraphPool.pop()
    if (!tel) {
      const g = new Graphics()
        .poly([-7, -6, 7, -6, 0, 5], true)
        .fill(0xffffff)
        .stroke({ width: 1.2, color: 0x1e2426 })
      this.telegraphLayer.addChild(g)
      tel = { view: g, life: 0, maxLife: 0.55, baseX: 0, baseY: 0, dirX: 0, active: false }
    }
    tel.active = true
    tel.life = 0
    tel.maxLife = 0.55
    tel.baseX = edgeX
    tel.baseY = y
    tel.dirX = side
    tel.view.tint = tint
    tel.view.visible = true
    // Point arrow inward toward the playfield: left side (-1) points right (-PI/2), right side (+1) points left (+PI/2)
    tel.view.rotation = side === -1 ? -Math.PI / 2 : Math.PI / 2
    tel.view.scale.set(unit)
    tel.view.position.set(edgeX, y)
    tel.view.alpha = 0.95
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
    this.meteorTailGrad?.destroy()
    this.meteorInnerGrad?.destroy()
    this.meteorTailGrad = null
    this.meteorInnerGrad = null
    this.itemLayer.destroy({ children: true })
    this.hazardLayer.destroy({ children: true })
    this.telegraphLayer.destroy({ children: true })
    Object.values(this.contexts).forEach((ctx) => ctx.destroy())
  }
}

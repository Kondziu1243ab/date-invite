import { Container, Graphics, MeshRope, Point } from 'pixi.js'
import type { GameTextures } from './textures'
import type { BiomeId } from './types'

export type ClimberUpdateState = {
  x: number
  y: number
  vx: number
  vy: number
  armPose: -1 | 1
  isHopping: boolean
  isInvulnerable: boolean
  isDizzy: boolean
  isSlipping: boolean
  rotationOverride?: number
  windX: number
  visualTime: number
  elapsed: number
}

const SCARF_POINTS = 9

export class ClimberRig {
  public readonly view = new Container()

  // Canonical 64px unit rig scaled by unit
  private readonly rigRoot = new Container()
  private readonly backpackG = new Graphics()
  private readonly scarfPoints: Point[] = Array.from({ length: SCARF_POINTS }, (_, i) => new Point(-i * 3.5, i * 1.5))
  private readonly scarfRope: MeshRope

  private readonly leftLeg = new Graphics()
  private readonly rightLeg = new Graphics()
  private readonly torsoG = new Graphics()
  private readonly leftArm = new Graphics()
  private readonly rightArm = new Graphics()
  private readonly headGroup = new Container()
  private readonly headBaseG = new Graphics()
  private readonly faceHappyG = new Graphics()
  private readonly faceHurtG = new Graphics()
  private readonly faceDizzyG = new Graphics()
  private readonly headgearG = new Graphics()
  private readonly dizzyStarsG = new Graphics()

  private currentBiome: BiomeId = 'mallorca'
  private armBlend = 1 // -1 (left up) to +1 (right up)
  private flashTimerMs = 0

  constructor(textures: GameTextures) {
    this.scarfRope = new MeshRope({
      texture: textures.scarf,
      points: this.scarfPoints,
      textureScale: 0,
    })
    this.scarfRope.position.set(-4, -9)

    // Joint pivots in canonical 64px space
    this.leftLeg.position.set(-5.5, 13)
    this.rightLeg.position.set(5.5, 13)
    this.leftArm.position.set(-10, -4)
    this.rightArm.position.set(10, -4)
    this.headGroup.position.set(0, -19)

    this.headGroup.addChild(
      this.headBaseG,
      this.faceHappyG,
      this.faceHurtG,
      this.faceDizzyG,
      this.headgearG,
    )

    this.rigRoot.addChild(
      this.scarfRope,
      this.backpackG,
      this.leftLeg,
      this.rightLeg,
      this.torsoG,
      this.leftArm,
      this.rightArm,
      this.headGroup,
      this.dizzyStarsG,
    )

    this.view.addChild(this.rigRoot)
    this.buildStaticFaceOverlays()
    this.applyBiome('mallorca')
  }

  private buildStaticFaceOverlays(): void {
    // Head base
    this.headBaseG
      .circle(0, 0, 10.5)
      .fill(0xf5dcc6)
      .stroke({ width: 1.6, color: 0x1e2426 })
    // Rosy cheek blush
    this.headBaseG
      .circle(-5.8, 2.2, 2.1)
      .fill({ color: 0xf4a293, alpha: 0.48 })
      .circle(5.8, 2.2, 2.1)
      .fill({ color: 0xf4a293, alpha: 0.48 })

    // Happy / determined face
    this.faceHappyG
      .circle(-3.8, -0.5, 1.6)
      .fill(0x1e2426)
      .circle(3.8, -0.5, 1.6)
      .fill(0x1e2426)
      .circle(-3.3, -1, 0.55)
      .fill(0xffffff)
      .circle(4.3, -1, 0.55)
      .fill(0xffffff)
      .moveTo(-3, 4)
      .quadraticCurveTo(0, 6.2, 3, 4)
      .stroke({ width: 1.5, color: 0x1e2426, cap: 'round' })

    // Startled / hurt face
    this.faceHurtG
      .moveTo(-5.5, -2)
      .lineTo(-2.5, -0.3)
      .lineTo(-5.5, 1.4)
      .stroke({ width: 1.5, color: 0x1e2426, cap: 'round', join: 'round' })
      .moveTo(5.5, -2)
      .lineTo(2.5, -0.3)
      .lineTo(5.5, 1.4)
      .stroke({ width: 1.5, color: 0x1e2426, cap: 'round', join: 'round' })
      .circle(0, 4.5, 2.1)
      .fill(0x1e2426)

    // Dizzy swirl eyes
    this.faceDizzyG
      .circle(-3.8, -0.3, 2.2)
      .stroke({ width: 1.3, color: 0x1e2426 })
      .circle(-3.8, -0.3, 0.7)
      .fill(0x1e2426)
      .circle(3.8, -0.3, 2.2)
      .stroke({ width: 1.3, color: 0x1e2426 })
      .circle(3.8, -0.3, 0.7)
      .fill(0x1e2426)
      .moveTo(-3.2, 4.4)
      .quadraticCurveTo(-1.2, 3.2, 0, 4.5)
      .quadraticCurveTo(1.2, 5.8, 3.2, 4.3)
      .stroke({ width: 1.4, color: 0x1e2426, cap: 'round' })

    // Orbiting dizzy stars
    this.dizzyStarsG
      .star(-12, -39, 4, 4.5, 2, 0)
      .fill(0xfbbf24)
      .stroke({ width: 1, color: 0x92400e })
      .star(12, -37, 4, 3.8, 1.7, 0.4)
      .fill(0xfde68a)
      .stroke({ width: 1, color: 0x92400e })
    this.dizzyStarsG.visible = false
  }

  public applyBiome(biome: BiomeId): void {
    this.currentBiome = biome

    const packColor = biome === 'summit' ? 0xc87d4b : biome === 'mallorca' ? 0x2a7b88 : 0x3b6e5f
    const packHighlight = biome === 'summit' ? 0xde9a6c : biome === 'mallorca' ? 0x459cab : 0x55917f
    const jacketColor = biome === 'summit' ? 0x2f5d50 : biome === 'alpine' ? 0x456982 : 0xd98a4e
    const jacketLight = biome === 'summit' ? 0x427c6c : biome === 'alpine' ? 0x5d87a4 : 0xeb9f64

    // Scarf visibility & tint
    if (biome === 'summit') {
      this.scarfRope.visible = true
      this.scarfRope.tint = 0x528273
    } else if (biome === 'alpine') {
      this.scarfRope.visible = true
      this.scarfRope.tint = 0xc87d4b
    } else {
      this.scarfRope.visible = false
    }

    // Backpack with subtle top highlight & sleeping roll
    this.backpackG
      .clear()
      .roundRect(-14, -8, 28, 24, 7)
      .fill(packColor)
      .stroke({ width: 1.5, color: 0x1e2426 })
      .roundRect(-12, -6, 24, 6, 3)
      .fill({ color: packHighlight, alpha: 0.65 })

    // Legs (authored around hip pivot (0, 0))
    const drawLeg = (g: Graphics, footOffsetX: number) => {
      g.clear()
        .roundRect(-3.5, 0, 7, 11, 3)
        .fill(0x2f373a)
        .stroke({ width: 1.1, color: 0x1e2426 })
        .roundRect(-4 + footOffsetX, 8, 8, 5, 2.5)
        .fill(0x6d4c3d)
        .stroke({ width: 1.1, color: 0x1e2426 })
    }
    drawLeg(this.leftLeg, -0.5)
    drawLeg(this.rightLeg, 0.5)

    // Torso jacket with cel highlight + climbing harness
    this.torsoG
      .clear()
      .roundRect(-11, -10, 22, 25, 8)
      .fill(jacketColor)
      .stroke({ width: 1.6, color: 0x1e2426 })
      .roundRect(-9, -8.5, 9, 17, 4)
      .fill({ color: jacketLight, alpha: 0.45 })
      .rect(-11, 8, 22, 3.5)
      .fill(0x22282a)
      .circle(0, 9.7, 2.6)
      .fill(0xd9a05b)

    // Arms (authored horizontally outward from shoulder pivot (0,0) -> (-12, 0) / (+12, 0))
    this.leftArm
      .clear()
      .moveTo(0, 0)
      .lineTo(-14, -4)
      .stroke({ width: 4.8, color: jacketColor, cap: 'round' })
      .circle(-14, -4, 3.4)
      .fill(0xf0d2b8)
      .stroke({ width: 1.2, color: 0x1e2426 })

    this.rightArm
      .clear()
      .moveTo(0, 0)
      .lineTo(14, -4)
      .stroke({ width: 4.8, color: jacketColor, cap: 'round' })
      .circle(14, -4, 3.4)
      .fill(0xf0d2b8)
      .stroke({ width: 1.2, color: 0x1e2426 })

    // Headgear
    this.headgearG.clear()
    if (biome === 'summit') {
      this.headgearG
        .arc(0, -2, 11, Math.PI, Math.PI * 2)
        .fill(0x3a6b5c)
        .stroke({ width: 1.4, color: 0x1e2426 })
        .roundRect(-11, -4, 22, 4.5, 2.2)
        .fill(0x2b5044)
        .stroke({ width: 1.2, color: 0x1e2426 })
        .circle(0, -14, 3.5)
        .fill(0xe8e5dd)
        .stroke({ width: 1.2, color: 0x1e2426 })
    } else {
      const helmetColor = biome === 'alpine' ? 0xd9e4ec : 0xf4ede0
      this.headgearG
        .arc(0, -2, 11.4, Math.PI, Math.PI * 2)
        .fill(helmetColor)
        .stroke({ width: 1.5, color: 0x1e2426 })
      if (biome === 'alpine') {
        this.headgearG
          .roundRect(-3.5, -8.5, 7, 4, 1.5)
          .fill(0x374151)
          .stroke({ width: 1, color: 0x1e2426 })
          .circle(0, -6.5, 1.5)
          .fill(0xfef08a)
      } else {
        this.headgearG
          .roundRect(-4.5, -10, 9, 3, 1.5)
          .fill(0x2a9d8f)
      }
    }
  }

  public setUnit(unit: number): void {
    this.rigRoot.scale.set(unit)
  }

  public triggerDamageFlash(): void {
    this.flashTimerMs = 260
  }

  public update(deltaMs: number, state: ClimberUpdateState, unit: number, xScale: number): void {
    const seconds = deltaMs / 1000
    const t = state.visualTime * 0.001

    this.view.position.set(state.x, state.y)
    this.setUnit(unit)

    // Smooth arm spring toward target armPose (-1 left reach, +1 right reach)
    const blendRate = Math.min(1, seconds * 16)
    this.armBlend += (state.armPose - this.armBlend) * blendRate

    // Left arm reaches up (~ +0.85 rad rotated clockwise? No: left arm extends to (-14, -4), rotating clockwise (+angle) moves it UP!)
    // Right arm extends to (+14, -4), rotating counter-clockwise (-angle) moves it UP!
    const leftUp = Math.max(0, -this.armBlend)
    const rightUp = Math.max(0, this.armBlend)
    const idleWobble = Math.sin(t * 7) * 0.06

    this.leftArm.rotation = 0.25 + leftUp * 0.65 - rightUp * 0.45 + idleWobble
    this.rightArm.rotation = -0.25 - rightUp * 0.65 + leftUp * 0.45 - idleWobble

    // Legs tuck during upward hop boost and trail when falling
    const hopFactor = state.isHopping ? 1 : 0
    const legKick = state.vy < 0 ? -0.18 - hopFactor * 0.22 : Math.min(0.24, state.vy * 0.0005)
    this.leftLeg.rotation = legKick * (state.armPose === -1 ? 1.15 : 0.7)
    this.rightLeg.rotation = -legKick * (state.armPose === 1 ? 1.15 : 0.7)

    // Body tilt + squash-and-stretch
    if (state.rotationOverride !== undefined) {
      this.view.rotation = state.rotationOverride
      this.view.scale.set(1, 1)
    } else if (!state.isSlipping) {
      this.view.rotation = Math.max(-0.26, Math.min(0.26, state.vx / (620 * xScale)))
      const stretch = state.isHopping ? 1.09 : state.vy > 220 ? 0.96 : 1
      this.view.scale.set(1 / stretch, stretch)
    } else {
      this.view.scale.set(1, 1)
    }

    // Trailing scarf / MeshRope simulation
    if (this.scarfRope.visible) {
      const windPush = -state.vx * 0.045 + state.windX * 0.055 - 12
      const liftPush = Math.max(-12, Math.min(18, state.vy * 0.035 + 6))
      for (let i = 0; i < SCARF_POINTS; i += 1) {
        const ratio = i / (SCARF_POINTS - 1)
        const wave = Math.sin(t * 9 - i * 0.7) * (2.6 * ratio)
        this.scarfPoints[i].set(
          windPush * ratio + wave * 0.4,
          liftPush * ratio + wave,
        )
      }
    }

    // Expression & hit feedback
    if (this.flashTimerMs > 0) {
      this.flashTimerMs = Math.max(0, this.flashTimerMs - deltaMs)
    }

    const showHurt = this.flashTimerMs > 0 || state.isSlipping
    const showDizzy = !showHurt && state.isDizzy
    this.faceHappyG.visible = !showHurt && !showDizzy
    this.faceHurtG.visible = showHurt
    this.faceDizzyG.visible = showDizzy

    if (this.flashTimerMs > 0) {
      this.rigRoot.tint = Math.floor(this.flashTimerMs / 65) % 2 === 0 ? 0xff9b95 : 0xffffff
    } else {
      this.rigRoot.tint = 0xffffff
    }

    this.view.alpha =
      state.isInvulnerable && !state.isSlipping && Math.floor(state.elapsed / 85) % 2 === 0
        ? 0.45
        : 1

    // Dizzy orbiting stars
    if (state.isDizzy) {
      this.dizzyStarsG.visible = true
      this.dizzyStarsG.position.set(Math.sin(t * 7.5) * 5.5, Math.cos(t * 7.5) * 2.2)
      this.dizzyStarsG.rotation = Math.sin(t * 4.5) * 0.14
    } else {
      this.dizzyStarsG.visible = false
    }
  }

  public get biome(): BiomeId {
    return this.currentBiome
  }

  public destroy(): void {
    this.view.destroy({ children: true, context: true })
  }
}

import { FillGradient, Graphics, Rectangle, Texture, type Renderer } from 'pixi.js'

export type ParticleFrameMap = {
  softDot: Texture
  snowflake: Texture
  spark: Texture
  streak: Texture
}

export type GameTextures = {
  softGlow: Texture
  chalkPuff: Texture
  ring: Texture
  scarf: Texture
  particleAtlas: Texture
  particleFrames: ParticleFrameMap
  destroy: () => void
}

function bake(renderer: Renderer, g: Graphics, frame?: Rectangle): Texture {
  const tex = renderer.generateTexture({
    target: g,
    resolution: 2,
    antialias: true,
    ...(frame ? { frame } : {}),
  })
  g.destroy()
  return tex
}

export function createGameTextures(renderer: Renderer): GameTextures {
  // 1. Soft radial glow (used with tint + add blend for sun, stars, hearts, meteors)
  const glowGrad = new FillGradient({
    type: 'radial',
    center: { x: 0.5, y: 0.5 },
    innerRadius: 0,
    outerCenter: { x: 0.5, y: 0.5 },
    outerRadius: 0.5,
    colorStops: [
      { offset: 0, color: 0xffffff },
      { offset: 0.35, color: 'rgba(255, 255, 255, 0.55)' },
      { offset: 0.72, color: 'rgba(255, 255, 255, 0.14)' },
      { offset: 1, color: 'rgba(255, 255, 255, 0)' },
    ],
  })
  const glowG = new Graphics().circle(32, 32, 32).fill(glowGrad)
  const softGlow = bake(renderer, glowG, new Rectangle(0, 0, 64, 64))
  glowGrad.destroy()

  // 2. Fluffy chalk / splash puff texture
  const chalkGrad = new FillGradient({
    type: 'radial',
    center: { x: 0.5, y: 0.5 },
    innerRadius: 0.1,
    outerCenter: { x: 0.5, y: 0.5 },
    outerRadius: 0.5,
    colorStops: [
      { offset: 0, color: 0xffffff },
      { offset: 0.6, color: 'rgba(255, 255, 255, 0.78)' },
      { offset: 1, color: 'rgba(255, 255, 255, 0)' },
    ],
  })
  const chalkG = new Graphics()
    .circle(16, 16, 12)
    .fill(chalkGrad)
    .circle(11, 14, 7)
    .fill({ color: 0xffffff, alpha: 0.45 })
    .circle(21, 15, 7)
    .fill({ color: 0xffffff, alpha: 0.45 })
  const chalkPuff = bake(renderer, chalkG, new Rectangle(0, 0, 32, 32))
  chalkGrad.destroy()

  // 3. Expanding ring for pickups & water splashes
  const ringG = new Graphics()
    .circle(24, 24, 20)
    .stroke({ width: 3.2, color: 0xffffff, alpha: 0.92 })
    .circle(24, 24, 16)
    .stroke({ width: 1.5, color: 0xffffff, alpha: 0.4 })
  const ring = bake(renderer, ringG, new Rectangle(0, 0, 48, 48))

  // 4. Tapered scarf texture for MeshRope
  const scarfGrad = new FillGradient({
    type: 'linear',
    start: { x: 0, y: 0 },
    end: { x: 1, y: 0 },
    colorStops: [
      { offset: 0, color: 0xffffff },
      { offset: 0.65, color: 0xe2e8f0 },
      { offset: 1, color: 'rgba(255, 255, 255, 0.72)' },
    ],
  })
  const scarfG = new Graphics()
    .roundRect(0, 1, 64, 8, 4)
    .fill(scarfGrad)
    .moveTo(2, 2.5)
    .lineTo(60, 2.5)
    .stroke({ width: 1.4, color: 0xffffff, alpha: 0.55 })
  const scarf = bake(renderer, scarfG, new Rectangle(0, 0, 64, 10))
  scarfGrad.destroy()

  // 5. Single 128x32 particle atlas (4 cells of 32x32) for 1-draw-call ParticleContainer
  const atlasG = new Graphics()
  // Cell 0 (0..32): Soft dot
  const dotGrad = new FillGradient({
    type: 'radial',
    center: { x: 0.5, y: 0.5 },
    innerRadius: 0,
    outerCenter: { x: 0.5, y: 0.5 },
    outerRadius: 0.5,
    colorStops: [
      { offset: 0, color: 0xffffff },
      { offset: 0.5, color: 'rgba(255, 255, 255, 0.7)' },
      { offset: 1, color: 'rgba(255, 255, 255, 0)' },
    ],
  })
  atlasG.circle(16, 16, 12).fill(dotGrad)

  // Cell 1 (32..64): Crisp 6-point snowflake
  const cx = 48
  const cy = 16
  for (let i = 0; i < 3; i += 1) {
    const a = (i * Math.PI) / 3
    const dx = Math.cos(a) * 10
    const dy = Math.sin(a) * 10
    atlasG
      .moveTo(cx - dx, cy - dy)
      .lineTo(cx + dx, cy + dy)
      .stroke({ width: 2.2, color: 0xffffff, cap: 'round' })
  }
  atlasG.circle(cx, cy, 3.2).fill(0xffffff)

  // Cell 2 (64..96): 4-point star spark
  atlasG
    .star(80, 16, 4, 12, 3.5, 0)
    .fill(0xffffff)
    .circle(80, 16, 4)
    .fill(0xffffff)

  // Cell 3 (96..128): Soft diagonal/horizontal wind streak
  const streakGrad = new FillGradient({
    type: 'linear',
    start: { x: 0, y: 0.5 },
    end: { x: 1, y: 0.5 },
    colorStops: [
      { offset: 0, color: 'rgba(255, 255, 255, 0)' },
      { offset: 0.5, color: 0xffffff },
      { offset: 1, color: 'rgba(255, 255, 255, 0)' },
    ],
  })
  atlasG.roundRect(98, 13, 28, 6, 3).fill(streakGrad)

  const particleAtlas = bake(renderer, atlasG, new Rectangle(0, 0, 128, 32))
  dotGrad.destroy()
  streakGrad.destroy()

  const particleFrames: ParticleFrameMap = {
    softDot: new Texture({ source: particleAtlas.source, frame: new Rectangle(0, 0, 32, 32) }),
    snowflake: new Texture({ source: particleAtlas.source, frame: new Rectangle(32, 0, 32, 32) }),
    spark: new Texture({ source: particleAtlas.source, frame: new Rectangle(64, 0, 32, 32) }),
    streak: new Texture({ source: particleAtlas.source, frame: new Rectangle(96, 0, 32, 32) }),
  }

  return {
    softGlow,
    chalkPuff,
    ring,
    scarf,
    particleAtlas,
    particleFrames,
    destroy: () => {
      softGlow.destroy(true)
      chalkPuff.destroy(true)
      ring.destroy(true)
      scarf.destroy(true)
      particleFrames.softDot.destroy(false)
      particleFrames.snowflake.destroy(false)
      particleFrames.spark.destroy(false)
      particleFrames.streak.destroy(false)
      particleAtlas.destroy(true)
    },
  }
}

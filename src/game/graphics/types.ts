export type BiomeId = 'mallorca' | 'alpine' | 'summit'
export type EntityKind = 'hazard' | 'star' | 'heart'
export type HazardVariant = 'bat' | 'meteor'

export type Metrics = {
  width: number
  height: number
  xScale: number
  yScale: number
  unit: number
}

export const createMetrics = (width: number, height: number): Metrics => ({
  width,
  height,
  xScale: Math.max(width / 340, 0.72),
  yScale: Math.max(height / 520, 0.72),
  unit: Math.max(Math.min(width / 340, height / 520), 0.72),
})

export const getWallWidth = (metrics: Metrics): number =>
  Math.min(22 * metrics.xScale, 32 * metrics.unit)

export type BiomePalette = {
  skyTop: number
  skyMid: number
  skyHorizon: number
  farRidge: number
  midRidge: number
  cliffTint: number
  cliffCrack: number
  rockMain: number
  rockLight: number
  rockEdge: number
  rockAccent: number
  ambientParticleTint: number
  vignetteColor: number
  vignetteAlpha: number
}

export const BIOME_PALETTES: Record<BiomeId, BiomePalette> = {
  mallorca: {
    skyTop: 0x7bc6e2,
    skyMid: 0xcce9f6,
    skyHorizon: 0xf7efe1,
    farRidge: 0x99c4d2,
    midRidge: 0x7eaab9,
    cliffTint: 0xd9c7ad,
    cliffCrack: 0xb79f7d,
    rockMain: 0xcab595,
    rockLight: 0xe3d2b6,
    rockEdge: 0x8f7758,
    rockAccent: 0x628c64,
    ambientParticleTint: 0xfff8e7,
    vignetteColor: 0xd98a4e,
    vignetteAlpha: 0.06,
  },
  alpine: {
    skyTop: 0x8fb4d4,
    skyMid: 0xd7e7f5,
    skyHorizon: 0xf1f6fa,
    farRidge: 0x9cb6cc,
    midRidge: 0x7895b0,
    cliffTint: 0x8fa3b5,
    cliffCrack: 0x62778a,
    rockMain: 0x6f8191,
    rockLight: 0x98aab9,
    rockEdge: 0x475563,
    rockAccent: 0xeaf4fc,
    ambientParticleTint: 0xffffff,
    vignetteColor: 0x5c839e,
    vignetteAlpha: 0.09,
  },
  summit: {
    skyTop: 0x161d2b,
    skyMid: 0x2a354b,
    skyHorizon: 0x85584b,
    farRidge: 0x293244,
    midRidge: 0x1d2433,
    cliffTint: 0x2c3442,
    cliffCrack: 0x1b212b,
    rockMain: 0x3b4454,
    rockLight: 0x546075,
    rockEdge: 0x1f2530,
    rockAccent: 0xe5a94f,
    ambientParticleTint: 0xfde68a,
    vignetteColor: 0x0e131d,
    vignetteAlpha: 0.22,
  },
}

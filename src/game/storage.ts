const STORAGE_KEY = 'summit_climb_records_v1'

export type BestRecords = {
  bestAltitude: number
  bestStars: number
  summitsCleared: number
}

const DEFAULT_RECORDS: BestRecords = {
  bestAltitude: 0,
  bestStars: 0,
  summitsCleared: 0,
}

export function loadBestRecords(): BestRecords {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return DEFAULT_RECORDS
    const parsed = JSON.parse(raw) as Partial<BestRecords>
    return {
      bestAltitude: typeof parsed.bestAltitude === 'number' ? parsed.bestAltitude : 0,
      bestStars: typeof parsed.bestStars === 'number' ? parsed.bestStars : 0,
      summitsCleared: typeof parsed.summitsCleared === 'number' ? parsed.summitsCleared : 0,
    }
  } catch {
    return DEFAULT_RECORDS
  }
}

export function saveRunResult(
  altitude: number,
  stars: number,
  victory: boolean,
): {
  records: BestRecords
  isNewBestStars: boolean
  isNewBestAltitude: boolean
} {
  const current = loadBestRecords()
  const isNewBestAltitude = altitude > current.bestAltitude
  const isNewBestStars = stars > current.bestStars

  const next: BestRecords = {
    bestAltitude: Math.max(current.bestAltitude, altitude),
    bestStars: Math.max(current.bestStars, stars),
    summitsCleared: current.summitsCleared + (victory ? 1 : 0),
  }

  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
  } catch {
    // Ignore storage quota or private-mode errors
  }

  return { records: next, isNewBestStars, isNewBestAltitude }
}

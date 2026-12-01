import type { ClimbScene, VisualEntity } from '../graphics'
import type { RuntimeState } from './types'

export function startSlipSequence(
  scene: ClimbScene,
  runtime: RuntimeState,
  entities: VisualEntity[],
  recycleAll: () => void,
  syncHud: (force?: boolean) => void,
): void {
  runtime.slipTriggered = true
  runtime.eventWind = 0
  runtime.eventLift = 0
  recycleAll()
  void entities
  runtime.slipSequence = {
    phase: 'freeze',
    timerMs: 0,
    startX: runtime.player.x,
    startY: runtime.player.y,
    seaTargetY: runtime.metrics.height * 0.76,
    rotation: 0,
    savedLastHeart: false,
  }
  runtime.seaY = runtime.metrics.height + 24
  runtime.eventBanner = {
    title: '💦 OOPS! YOU SLIPPED!',
    subtitle: 'Lost grip high above the sea!',
    type: 'slip',
  }
  scene.updateSea(runtime.seaY, runtime.visualTime, false)
  syncHud(true)
}

export function updateSlipSequence(
  delta: number,
  scene: ClimbScene,
  runtime: RuntimeState,
  syncClimber: (delta: number, rotationOverride?: number) => void,
  onMessage: (next: string, duration: number) => void,
  syncHud: (force?: boolean) => void,
): void {
  const slip = runtime.slipSequence
  if (!slip) return

  const m = runtime.metrics
  const seconds = delta / 1000
  slip.timerMs += delta

  if (slip.phase === 'freeze') {
    const wobbleX = Math.sin(slip.timerMs / 45) * 3.5 * m.unit
    runtime.player.x = slip.startX + wobbleX
    runtime.player.y = slip.startY
    slip.rotation = Math.sin(slip.timerMs / 65) * 0.22

    scene.updateWorld(delta, 0, runtime.visualTime, 0, false)
    scene.updateSea(runtime.seaY, runtime.visualTime, false)
    syncClimber(delta, slip.rotation)

    if (slip.timerMs >= 1600) {
      slip.phase = 'falling'
      slip.timerMs = 0
      runtime.eventBanner = {
        title: '💦 OOPS! YOU SLIPPED!',
        subtitle: 'Hold on—going down!',
        type: 'slip',
      }
      syncHud(true)
    }
    return
  }

  if (slip.phase === 'falling') {
    const fallDuration = 2200
    const t = Math.min(1, slip.timerMs / fallDuration)
    const seaTarget = slip.seaTargetY
    const waterLineY = Math.max(seaTarget + 18 * m.unit, m.height * 0.78)
    const cliffScrollSpeed = -260 * m.yScale * (0.6 + t * 0.9)

    scene.updateWorld(delta, cliffScrollSpeed, runtime.visualTime, 0, false)

    let seaVisible = false
    if (t < 0.55) {
      const k = t / 0.55
      const easeOut = 1 - Math.pow(1 - k, 2)
      const peakY = Math.min(slip.startY, m.height * 0.44)
      const midY = peakY + (m.height * 0.48 - peakY) * easeOut
      runtime.player.y = slip.startY + (midY - slip.startY) * easeOut
      runtime.seaY = m.height + 28
    } else {
      const k = (t - 0.55) / 0.45
      const easeIn = k * k
      const midY = m.height * 0.48
      runtime.player.y = midY + (waterLineY - midY) * easeIn
      runtime.seaY = m.height + 28 + (seaTarget - (m.height + 28)) * k
      seaVisible = true
    }

    slip.rotation += 4.2 * seconds
    scene.updateSea(runtime.seaY, runtime.visualTime, seaVisible)
    syncClimber(delta, slip.rotation)

    if (slip.timerMs >= fallDuration) {
      runtime.player.y = waterLineY
      runtime.seaY = seaTarget
      slip.rotation = 0.15
      slip.phase = 'splash_pause'
      slip.timerMs = 0

      if (runtime.lives > 1) {
        runtime.lives -= 1
        slip.savedLastHeart = false
      } else {
        slip.savedLastHeart = true
      }

      scene.spawnSplash(runtime.player.x, waterLineY - 4 * m.unit)
      scene.addShake(8.5)

      runtime.eventBanner = {
        title: "😵‍💫 YOU'RE DIZZY!",
        subtitle: slip.savedLastHeart
          ? 'Splash! Kept your last heart — vision blurs for 5s!'
          : 'Splash! -1 heart — feeling dizzy for 5s!',
        type: 'dizzy',
      }
      syncHud(true)
    }
    return
  }

  const waterLineY = Math.max(slip.seaTargetY + 18 * m.unit, m.height * 0.78)
  runtime.player.y = waterLineY + Math.sin(slip.timerMs / 170) * 4 * m.unit
  scene.updateWorld(delta, 0, runtime.visualTime, 0, false)
  scene.updateSea(runtime.seaY, runtime.visualTime, true)
  syncClimber(delta, 0.15)

  if (slip.timerMs >= 2400) {
    runtime.slipSequence = null
    runtime.eventBanner = null
    runtime.dizzyRemainingMs = 5000
    runtime.seaRehideUntil = runtime.elapsed + 1250
    runtime.player.x = m.width / 2
    runtime.player.y = m.height * 0.54
    runtime.player.vx = 0
    runtime.player.vy = -250 * m.yScale
    runtime.player.invulnerableUntil = runtime.elapsed + 1100
    runtime.nextHazardAt = runtime.elapsed + 1500
    syncClimber(delta, 0)
    onMessage('Feeling dizzy... 😵‍💫', 1800)
    syncHud(true)
  }
}

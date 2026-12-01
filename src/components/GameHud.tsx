import { getBiomesForDifficulty, PHYSICS, type HudSnapshot } from '../game'

type GameHudProps = {
  hud: HudSnapshot
  isFullscreen: boolean
  fullscreenSupported: boolean
  onToggleFullscreen: () => void
  onTogglePause: () => void
  onHop: (direction: -1 | 1) => void
}

export default function GameHud({
  hud,
  isFullscreen,
  fullscreenSupported,
  onToggleFullscreen,
  onTogglePause,
  onHop,
}: GameHudProps) {
  const biomes = getBiomesForDifficulty(hud.difficulty)
  const stageLabel = biomes.find((item) => item.id === hud.biome)?.label ?? biomes[0].label
  const isPlaying = hud.state === 'playing'
  const showGameplayHud = hud.state !== 'start'

  return (
    <>
      {!showGameplayHud && fullscreenSupported && (
        <div className="hud-floating-corner">
          <button
            type="button"
            className="game-icon-btn"
            onClick={onToggleFullscreen}
            aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
            title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
          >
            {isFullscreen ? '✕ Fullscreen' : '⛶ Fullscreen'}
          </button>
        </div>
      )}

      {showGameplayHud && (
        <div className="game-hud-top">
          <div className="game-top-bar">
            <div className="game-lives" aria-label={`Remaining lives: ${hud.lives}`}>
              {Array.from({ length: PHYSICS.maxLives }).map((_, index) => (
                <span
                  key={index}
                  className={`game-heart ${index < hud.lives ? 'heart-alive' : 'heart-lost'}`}
                >
                  {index < hud.lives ? '❤️' : '🖤'}
                </span>
              ))}
            </div>

            <span className="game-stage-pill">{stageLabel}</span>

            <div className="game-top-actions">
              {fullscreenSupported && (
                <button
                  type="button"
                  className="game-icon-btn"
                  onClick={onToggleFullscreen}
                  aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
                  title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
                >
                  {isFullscreen ? '↙' : '⛶'}
                </button>
              )}
              <button
                type="button"
                className="game-pause-btn"
                onClick={onTogglePause}
                disabled={
                  hud.state === 'stage_intro' ||
                  hud.state === 'gameover' ||
                  hud.state === 'victory' ||
                  hud.isSlipping
                }
              >
                {hud.state === 'paused' ? 'Resume' : 'Pause'}
              </button>
            </div>
          </div>

          <div className="game-progress-wrapper">
            <span className="game-altitude-counter">{hud.altitude}m</span>
            <div className="game-progress-bar">
              <div className="game-progress-fill" style={{ width: `${hud.progress}%` }} />
              <span
                className="game-progress-dot"
                style={{ left: `${Math.min(98, Math.max(2, hud.progress))}%` }}
                aria-hidden="true"
              />
            </div>
            <span key={hud.stars} className="game-token-counter">
              ★ {hud.stars}
            </span>
            <span className="game-goal-icon" aria-hidden="true">
              ⛰️
            </span>
          </div>
        </div>
      )}

      {hud.toast && isPlaying && <div className="biome-toast">{hud.toast}</div>}

      {hud.eventBanner && (
        <div className="game-event-banner">
          <div className={`event-banner-card type-${hud.eventBanner.type}`}>
            <span className="event-banner-title">{hud.eventBanner.title}</span>
            <span className="event-banner-sub">{hud.eventBanner.subtitle}</span>
          </div>
        </div>
      )}

      {isPlaying && !hud.isSlipping && (
        <>
          <div className="mobile-game-controls" aria-label="Touch controls">
            <button
              type="button"
              className="game-control game-control-left"
              aria-label="Hop left"
              onPointerDown={(event) => {
                event.preventDefault()
                onHop(-1)
              }}
            >
              ↖
            </button>
            <button
              type="button"
              className="game-control game-control-right"
              aria-label="Hop right"
              onPointerDown={(event) => {
                event.preventDefault()
                onHop(1)
              }}
            >
              ↗
            </button>
          </div>

          <div className="game-steering-hint">
            <span>Tap left / right to hop</span>
            <span>•</span>
            <span>A / D, Arrow keys, or Space</span>
            <span>•</span>
            <span>Esc to pause</span>
          </div>
        </>
      )}
    </>
  )
}

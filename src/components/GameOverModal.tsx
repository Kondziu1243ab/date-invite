import type { Difficulty, HudSnapshot } from '../game'
import DifficultySelector from './DifficultySelector'

type GameOverModalProps = {
  hud: HudSnapshot
  onSelectDifficulty: (difficulty: Difficulty) => void
  onRestartCheckpoint: () => void
  onRestart: () => void
  onMainMenu: () => void
}

export default function GameOverModal({
  hud,
  onSelectDifficulty,
  onRestartCheckpoint,
  onRestart,
  onMainMenu,
}: GameOverModalProps) {
  return (
    <div className="game-overlay">
      <div className="game-modal-card">
        <h3 className="modal-heading">Climb Interrupted!</h3>
        <p className="modal-text">
          {hud.hasCheckpoint
            ? 'No worries — restart right from Basecamp Lookout with full hearts.'
            : 'Grab floating hearts after taking a hit and keep climbing toward the summit.'}
        </p>

        <div className="modal-stats-row">
          <span className="final-stat-pill">⛰️ {hud.altitude}m reached</span>
          <span className="final-stat-pill">★ {hud.stars} stars</span>
        </div>

        <DifficultySelector
          difficulty={hud.difficulty}
          onSelect={onSelectDifficulty}
          title="Difficulty"
        />

        <div className="modal-actions-column">
          {hud.hasCheckpoint ? (
            <>
              <button type="button" className="game-primary-btn" onClick={onRestartCheckpoint}>
                Restart from Basecamp ⛰️
              </button>
              <button type="button" className="game-subtle-btn" onClick={onRestart}>
                Restart from Trailhead 🌊
              </button>
            </>
          ) : (
            <button type="button" className="game-primary-btn" onClick={onRestart}>
              Try Again
            </button>
          )}
          <button type="button" className="game-subtle-btn" onClick={onMainMenu}>
            Main Menu
          </button>
        </div>
      </div>
    </div>
  )
}

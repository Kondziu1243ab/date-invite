type PauseModalProps = {
  altitude: number
  stars: number
  onResume: () => void
  onRestart: () => void
  onMainMenu: () => void
}

export default function PauseModal({
  altitude,
  stars,
  onResume,
  onRestart,
  onMainMenu,
}: PauseModalProps) {
  return (
    <div className="game-overlay">
      <div className="game-modal-card">
        <h3 className="modal-heading">Paused</h3>
        <p className="modal-text">Catch your breath before the next stretch.</p>

        <div className="modal-stats-row">
          <span className="final-stat-pill">⛰️ {altitude}m</span>
          <span className="final-stat-pill">★ {stars}</span>
        </div>

        <div className="modal-actions-column">
          <button type="button" className="game-primary-btn" onClick={onResume}>
            Resume Climb
          </button>
          <button type="button" className="game-subtle-btn" onClick={onRestart}>
            Restart Climb
          </button>
          <button type="button" className="game-subtle-btn" onClick={onMainMenu}>
            Main Menu
          </button>
        </div>
      </div>
    </div>
  )
}

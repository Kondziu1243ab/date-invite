import { DIFFICULTY_CONFIGS, type RunSummary } from '../game'

type VictoryScreenProps = {
  summary: RunSummary
  isNewBestStars: boolean
  onPlayAgain: () => void
  onMainMenu: () => void
}

export default function VictoryScreen({
  summary,
  isNewBestStars,
  onPlayAgain,
  onMainMenu,
}: VictoryScreenProps) {
  const diffConfig = DIFFICULTY_CONFIGS[summary.difficulty]

  return (
    <div className="game-overlay">
      <div className="game-modal-card victory-screen-card">
        <div className="prodigy-stage" aria-hidden="true">
          <span className="prodigy-spark s1">✦</span>
          <span className="prodigy-spark s2">✧</span>
          <span className="prodigy-spark s3">✦</span>
          <span className="prodigy-spark s4">✧</span>
          <svg viewBox="0 0 180 105" className="prodigy-peak-svg">
            <path d="M 10 95 L 65 34 L 118 95 Z" fill="#89a395" />
            <path d="M 48 95 L 95 24 L 165 95 Z" fill="#2f5d50" />
            <path d="M 95 24 L 78 48 L 89 45 L 96 52 L 104 45 L 112 49 Z" fill="#fcfbf8" />
            <line
              x1="95"
              y1="24"
              x2="95"
              y2="5"
              stroke="#1e2426"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
            <path d="M 95 6 L 122 12 L 95 19 Z" fill="#c87d4b" className="prodigy-flag" />
          </svg>
        </div>

        <span className="prodigy-badge-chip">⛰️ 1000m Summit Reached</span>
        <h2 className="prodigy-title">Summit Conquered!</h2>
        <p className="prodigy-subtitle">
          Every biome cleared — from sea cliffs to the twilight peak.
        </p>

        <div className="final-stats-row">
          <span className="final-stat-pill">
            {diffConfig.emoji} {diffConfig.label}
          </span>
          <span className="final-stat-pill">
            ★ {summary.stars} stars{isNewBestStars ? ' • New Best!' : ''}
          </span>
          <span className="final-stat-pill">❤️ {summary.livesRemaining} left</span>
        </div>

        <div className="modal-actions-column">
          <button type="button" className="game-primary-btn" onClick={onPlayAgain}>
            Climb Again
          </button>
          <button type="button" className="game-subtle-btn" onClick={onMainMenu}>
            Main Menu
          </button>
        </div>
      </div>
    </div>
  )
}

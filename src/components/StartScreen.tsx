import type { BestRecords, Difficulty } from '../game'
import DifficultySelector from './DifficultySelector'

type StartScreenProps = {
  difficulty: Difficulty
  records: BestRecords
  onSelectDifficulty: (difficulty: Difficulty) => void
  onStart: () => void
}

export default function StartScreen({
  difficulty,
  records,
  onSelectDifficulty,
  onStart,
}: StartScreenProps) {
  const hasRecords =
    records.bestAltitude > 0 || records.bestStars > 0 || records.summitsCleared > 0

  return (
    <div className="game-overlay start-screen-overlay">
      <div className="game-modal-card start-screen-card">
        <div className="start-emblem" aria-hidden="true">
          <svg viewBox="0 0 180 105" className="start-peak-svg">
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

        <span className="checkpoint-badge">⛰️ 3 Biomes • 1000m Ascent</span>
        <h1 className="start-title">Summit Climb</h1>
        <p className="modal-text">
          Scale Mediterranean sea cliffs, icy alpine ridges, and twilight peaks to reach the 1000m summit.
        </p>

        {hasRecords && (
          <div className="start-records-row" aria-label="Personal best records">
            <span className="start-record-pill">⛰️ Best: {records.bestAltitude}m</span>
            <span className="start-record-pill">★ Best: {records.bestStars}</span>
            {records.summitsCleared > 0 && (
              <span className="start-record-pill">🏆 Summits: {records.summitsCleared}</span>
            )}
          </div>
        )}

        <DifficultySelector difficulty={difficulty} onSelect={onSelectDifficulty} />

        <div className="start-controls-grid" aria-label="How to play">
          <div className="start-control-chip">
            <span aria-hidden="true">🧗</span>
            <span>Tap / A-D / Arrows to hop</span>
          </div>
          <div className="start-control-chip">
            <span aria-hidden="true">★</span>
            <span>Collect trail stars</span>
          </div>
          <div className="start-control-chip">
            <span aria-hidden="true">❤️</span>
            <span>Grab hearts to heal</span>
          </div>
        </div>

        <button type="button" className="game-primary-btn start-cta-btn" onClick={onStart}>
          Start Climb
        </button>
      </div>
    </div>
  )
}

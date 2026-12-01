import { DIFFICULTY_CONFIGS, type Difficulty } from '../game'

type DifficultySelectorProps = {
  difficulty: Difficulty
  onSelect: (difficulty: Difficulty) => void
  title?: string
}

export default function DifficultySelector({
  difficulty,
  onSelect,
  title = 'Choose difficulty',
}: DifficultySelectorProps) {
  return (
    <div className="game-difficulty-selector" aria-label={title}>
      <p className="game-difficulty-title">{title}</p>
      <div className="game-difficulty-options" role="group" aria-label="Difficulty level">
        {(Object.keys(DIFFICULTY_CONFIGS) as Difficulty[]).map((key) => {
          const config = DIFFICULTY_CONFIGS[key]
          const selected = difficulty === key
          return (
            <button
              key={key}
              type="button"
              className={`game-difficulty-btn ${selected ? 'selected' : ''}`}
              onClick={() => onSelect(key)}
              aria-pressed={selected}
            >
              <span className="game-difficulty-emoji" aria-hidden="true">
                {config.emoji}
              </span>
              <span className="game-difficulty-label">{config.label}</span>
            </button>
          )
        })}
      </div>

      <div className="game-difficulty-selected-description" aria-live="polite">
        <span className="game-difficulty-selected-icon" aria-hidden="true">
          {DIFFICULTY_CONFIGS[difficulty].emoji}
        </span>
        <span>{DIFFICULTY_CONFIGS[difficulty].description}</span>
      </div>
    </div>
  )
}

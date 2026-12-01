import { STAGE_BRIEFINGS, type BiomeId } from '../game'

type StageBriefingModalProps = {
  biome: BiomeId
  ready: boolean
  onContinue: () => void
}

export default function StageBriefingModal({
  biome,
  ready,
  onContinue,
}: StageBriefingModalProps) {
  const briefing = STAGE_BRIEFINGS[biome]

  return (
    <div className="game-overlay stage-briefing-overlay">
      <div className="game-modal-card stage-briefing-card">
        <span className="checkpoint-badge">{briefing.badge}</span>
        <h3 className="modal-heading">{briefing.title}</h3>

        <div className="stage-briefing-box">
          <span className="stage-briefing-label">Watch out for</span>
          <ul className="stage-briefing-list">
            {briefing.watchOut.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>

        <p className="modal-text stage-briefing-tip">{briefing.tip}</p>

        <button
          type="button"
          className="game-primary-btn"
          disabled={!ready}
          onClick={onContinue}
        >
          {briefing.buttonLabel}
        </button>
      </div>
    </div>
  )
}

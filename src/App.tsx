import { useRef, useState } from 'react'
import FleeingButton from './FleeingButton'
import ScheduleForm from './ScheduleForm'
import ClimbGame, {
  DIFFICULTY_CONFIGS,
  type ClimbGameResult,
  type Difficulty,
} from './ClimbGame'
import {
  notifyFirstButton,
  notifyDateSelected,
  notifyBiomeReached,
  notifyClimbCompleted,
} from './notifyNtfy'
import './App.css'

const BUNNY_GIF_URL = '/krolik.gif'

type Step = 'invite' | 'date' | 'game-intro' | 'climb' | 'success'

export default function App() {
  const [step, setStep] = useState<Step>('invite')
  const [selectedDate, setSelectedDate] = useState('')
  const [isSendingDate, setIsSendingDate] = useState(false)
  const [difficulty, setDifficulty] = useState<Difficulty>('chill')
  const [collectedStars, setCollectedStars] = useState(0)
  const firstChoiceSentRef = useRef(false)

  function handleFirstChoice(choice: 'Yes' | 'Let me think') {
    if (firstChoiceSentRef.current) return
    firstChoiceSentRef.current = true
    void notifyFirstButton(choice)
  }

  async function handleDateScheduled(date: string) {
    setSelectedDate(date)
    setIsSendingDate(true)
    try {
      await notifyDateSelected(date)
    } finally {
      setIsSendingDate(false)
      setStep('game-intro')
    }
  }

  function handleBiomeReached(stage: 2 | 3) {
    void notifyBiomeReached(stage)
  }

  function handleClimbComplete(result: ClimbGameResult) {
    setCollectedStars(result.stars)
    setStep('success')
    void notifyClimbCompleted(selectedDate, result.stars)
  }

  return (
    <div className={`page ${step === 'climb' ? 'page-game' : ''}`}>
      <div className={`card ${step === 'climb' ? 'card-game' : ''}`}>
        {step !== 'climb' && step !== 'success' && (
          <img className="cat-gif" src={BUNNY_GIF_URL} alt="Bunny invite" />
        )}

        {step === 'invite' && (
          <>
            <p className="invite-text text-center">
              Hey Tamara, will you go on a date with me?
            </p>
            <div className="button-row">
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  handleFirstChoice('Yes')
                  setStep('date')
                }}
              >
                Yes
              </button>
              <FleeingButton onAttempt={() => handleFirstChoice('Let me think')} />
            </div>
          </>
        )}

        {step === 'date' && (
          <ScheduleForm
            onScheduled={handleDateScheduled}
            isSending={isSendingDate}
          />
        )}

        {step === 'game-intro' && (
          <div className="game-intro-step">
            <h2 className="invite-text text-center">Wanna try my climbing game?</h2>
            <p className="invite-subtext">
              Tap left &amp; right to hop up 3 mountain biomes and reach the 1000m summit.
            </p>

            <div className="game-difficulty-selector" aria-label="Select difficulty">
              <p className="game-difficulty-title">Choose difficulty</p>
              <div className="game-difficulty-options" role="group" aria-label="Difficulty level">
                {(Object.keys(DIFFICULTY_CONFIGS) as Difficulty[]).map((key) => {
                  const config = DIFFICULTY_CONFIGS[key]
                  const selected = difficulty === key
                  return (
                    <button
                      key={key}
                      type="button"
                      className={`game-difficulty-btn ${selected ? 'selected' : ''}`}
                      onClick={() => setDifficulty(key)}
                      aria-pressed={selected}
                    >
                      <span className="game-difficulty-emoji" aria-hidden="true">{config.emoji}</span>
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

            <button
              type="button"
              className="btn btn-primary btn-intro-start"
              onClick={() => setStep('climb')}
            >
              Start
            </button>
          </div>
        )}

        {step === 'climb' && (
          <ClimbGame
            initialDifficulty={difficulty}
            onBiomeReached={handleBiomeReached}
            onComplete={handleClimbComplete}
          />
        )}

        {step === 'success' && (
          <div className="prodigy-screen">
            <div className="prodigy-stage" aria-hidden="true">
              <span className="prodigy-spark s1">✦</span>
              <span className="prodigy-spark s2">✧</span>
              <span className="prodigy-spark s3">✦</span>
              <span className="prodigy-spark s4">✧</span>
              <svg viewBox="0 0 180 105" className="prodigy-peak-svg">
                <path d="M 10 95 L 65 34 L 118 95 Z" fill="#89a395" />
                <path d="M 48 95 L 95 24 L 165 95 Z" fill="#2f5d50" />
                <path d="M 95 24 L 78 48 L 89 45 L 96 52 L 104 45 L 112 49 Z" fill="#fcfbf8" />
                <line x1="95" y1="24" x2="95" y2="5" stroke="#1e2426" strokeWidth="2.5" strokeLinecap="round" />
                <path d="M 95 6 L 122 12 L 95 19 Z" fill="#c87d4b" className="prodigy-flag" />
              </svg>
            </div>

            <span className="prodigy-badge-chip">⛰️ 1000m Summit Reached</span>
            <h1 className="prodigy-title">You are indeed climbing prodigy</h1>
            <p className="prodigy-subtitle">
              Every peak cleared — looking forward to our date!
            </p>

            <div className="final-details">
              {selectedDate && (
                <span className="final-date-tag">📅 Date: {selectedDate}</span>
              )}

              <div className="final-stats-row">
                <span className="final-stat-pill">★ {collectedStars} trail stars</span>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

import { useCallback, useEffect, useRef, useState } from 'react'
import {
  ClimbEngine,
  loadBestRecords,
  PHYSICS,
  saveRunResult,
  type BestRecords,
  type Difficulty,
  type HudSnapshot,
  type RunSummary,
} from '../game'
import GameHud from './GameHud'
import GameOverModal from './GameOverModal'
import PauseModal from './PauseModal'
import StageBriefingModal from './StageBriefingModal'
import StartScreen from './StartScreen'
import VictoryScreen from './VictoryScreen'

const INITIAL_HUD: HudSnapshot = {
  state: 'start',
  stageIntroBiome: 'mallorca',
  stageIntroReady: true,
  lives: PHYSICS.maxLives,
  stars: 0,
  hasCheckpoint: false,
  biome: 'mallorca',
  progress: 0,
  altitude: 0,
  elapsedMs: 0,
  isSlipping: false,
  toast: null,
  eventBanner: null,
  difficulty: 'chill',
  error: false,
}

export default function ClimbGame() {
  const shellRef = useRef<HTMLDivElement>(null)
  const hostRef = useRef<HTMLDivElement>(null)
  const engineRef = useRef<ClimbEngine | null>(null)

  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD)
  const [records, setRecords] = useState<BestRecords>(() => loadBestRecords())
  const [lastSummary, setLastSummary] = useState<RunSummary | null>(null)
  const [isNewBestStars, setIsNewBestStars] = useState(false)
  const [isFullscreen, setIsFullscreen] = useState(false)

  const fullscreenSupported =
    typeof document !== 'undefined' && Boolean(document.documentElement.requestFullscreen)

  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement))
    }
    document.addEventListener('fullscreenchange', handleFullscreenChange)
    return () => document.removeEventListener('fullscreenchange', handleFullscreenChange)
  }, [])

  useEffect(() => {
    const host = hostRef.current
    if (!host) return

    const engine = new ClimbEngine(host, 'chill', {
      onHudChange: (snapshot) => setHud(snapshot),
      onRunEnd: (summary) => {
        const result = saveRunResult(summary.altitude, summary.stars, summary.victory)
        setRecords(result.records)
        setLastSummary(summary)
        setIsNewBestStars(result.isNewBestStars && summary.stars > 0)
      },
    })
    engineRef.current = engine

    return () => {
      engine.destroy()
      engineRef.current = null
    }
  }, [])

  const toggleFullscreen = useCallback(() => {
    if (!fullscreenSupported) return
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => {})
      return
    }
    const target = shellRef.current ?? document.documentElement
    void target.requestFullscreen().catch(() => {})
  }, [fullscreenSupported])

  const handleSelectDifficulty = useCallback((difficulty: Difficulty) => {
    engineRef.current?.setDifficulty(difficulty)
  }, [])

  const handleStart = useCallback(() => {
    setLastSummary(null)
    setIsNewBestStars(false)
    engineRef.current?.startGame()
  }, [])

  const handleRestartCheckpoint = useCallback(() => {
    engineRef.current?.restartFromCheckpoint()
  }, [])

  const handleMainMenu = useCallback(() => {
    engineRef.current?.returnToMenu()
  }, [])

  const handleDismissStageIntro = useCallback(() => {
    engineRef.current?.dismissStageIntro()
  }, [])

  const handleTogglePause = useCallback(() => {
    engineRef.current?.togglePause()
  }, [])

  const handleHop = useCallback((direction: -1 | 1) => {
    engineRef.current?.hop(direction)
  }, [])

  return (
    <main ref={shellRef} className="game-shell">
      <div className={`game-arena-container ${hud.biome}`}>
        <div ref={hostRef} className="climb-pixi-host" aria-label="Climbing arena" />

        <GameHud
          hud={hud}
          isFullscreen={isFullscreen}
          fullscreenSupported={fullscreenSupported}
          onToggleFullscreen={toggleFullscreen}
          onTogglePause={handleTogglePause}
          onHop={handleHop}
        />

        {hud.error && (
          <div className="game-overlay">
            <div className="game-modal-card">
              <h3 className="modal-heading">Could not start climb</h3>
              <p className="modal-text">Please refresh the page and try again.</p>
            </div>
          </div>
        )}

        {hud.state === 'start' && !hud.error && (
          <StartScreen
            difficulty={hud.difficulty}
            records={records}
            onSelectDifficulty={handleSelectDifficulty}
            onStart={handleStart}
          />
        )}

        {hud.state === 'stage_intro' && !hud.error && (
          <StageBriefingModal
            biome={hud.stageIntroBiome}
            ready={hud.stageIntroReady}
            onContinue={handleDismissStageIntro}
          />
        )}

        {hud.state === 'paused' && (
          <PauseModal
            altitude={hud.altitude}
            stars={hud.stars}
            onResume={handleTogglePause}
            onRestart={handleStart}
            onMainMenu={handleMainMenu}
          />
        )}

        {hud.state === 'gameover' && (
          <GameOverModal
            hud={hud}
            onSelectDifficulty={handleSelectDifficulty}
            onRestartCheckpoint={handleRestartCheckpoint}
            onRestart={handleStart}
            onMainMenu={handleMainMenu}
          />
        )}

        {hud.state === 'victory' && lastSummary && (
          <VictoryScreen
            summary={lastSummary}
            isNewBestStars={isNewBestStars}
            onPlayAgain={handleStart}
            onMainMenu={handleMainMenu}
          />
        )}
      </div>
    </main>
  )
}

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { getPilot, getUnit, getWeapon } from '../engine/data'
import type { AttackPrediction, SingleSimResult } from '../engine/types'
import { CANVAS_H, CANVAS_W, drawBattleFrame, resetImpactCounter, type DrawOutcome } from '../battle-scene/drawFrame'
import { loadBattleImage } from '../battle-scene/imageCache'
import { battleSceneBackground, defaultChoreographySteps, resolveBattleUnit } from '../battle-scene/resolve'

interface Props {
  attackerUnitId: string
  attackerPilotId: string
  defenderUnitId: string
  defenderPilotId: string
  weaponId: string
  attack: AttackPrediction
  sim: SingleSimResult | null
}

export function BattleSceneView({
  attackerUnitId,
  attackerPilotId,
  defenderUnitId,
  defenderPilotId,
  weaponId,
  attack,
  sim,
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const playingRef = useRef(false)
  const stepIndexRef = useRef(0)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const steps = useMemo(() => defaultChoreographySteps(), [])
  const [stepIndex, setStepIndex] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [assetsReady, setAssetsReady] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)

  const attackerUnit = getUnit(attackerUnitId)
  const defenderUnit = getUnit(defenderUnitId)
  const attackerPilot = getPilot(attackerPilotId)
  const defenderPilot = getPilot(defenderPilotId)
  const weapon = getWeapon(weaponId)

  const resolvedAttacker = useMemo(
    () => resolveBattleUnit(attackerUnit.name, attackerPilot.name),
    [attackerUnit.name, attackerPilot.name],
  )
  const resolvedDefender = useMemo(
    () => resolveBattleUnit(defenderUnit.name, defenderPilot.name),
    [defenderUnit.name, defenderPilot.name],
  )

  const attackerCast = resolvedAttacker.cast
  const defenderCast = resolvedDefender.cast

  const outcome: DrawOutcome | null = useMemo(() => {
    if (sim) {
      return {
        mode: 'sim',
        hit: sim.attackHit,
        damage: sim.attackDamage,
      }
    }
    if (attack.canAttack) {
      return {
        mode: 'prediction',
        hit: true,
        damage: attack.damageOnHit,
        hitRate: attack.hitRate,
      }
    }
    return null
  }, [sim, attack])

  const stopLoop = useCallback(() => {
    playingRef.current = false
    setPlaying(false)
    if (timerRef.current) {
      clearTimeout(timerRef.current)
      timerRef.current = null
    }
  }, [])

  const ensureAssets = useCallback(async () => {
    const loads: string[] = [battleSceneBackground]
    const pushCast = (cast: typeof attackerCast) => {
      if (!cast) return
      loads.push(cast.face, ...cast.frames)
    }
    pushCast(attackerCast)
    pushCast(defenderCast)
    await Promise.all(loads.map((file) => loadBattleImage(file)))
  }, [attackerCast, defenderCast])

  const paint = useCallback(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.imageSmoothingEnabled = false
    const step = steps[Math.min(stepIndexRef.current, steps.length - 1)]
    drawBattleFrame(
      ctx,
      step,
      resolvedAttacker,
      resolvedDefender,
      attackerCast,
      defenderCast,
      battleSceneBackground,
      weapon.name,
      outcome,
    )
    setStepIndex(stepIndexRef.current)
  }, [steps, resolvedAttacker, resolvedDefender, attackerCast, defenderCast, weapon.name, outcome])

  useEffect(() => {
    let cancelled = false
    setAssetsReady(false)
    setLoadError(null)
    stopLoop()
    ensureAssets()
      .then(() => {
        if (!cancelled) {
          setAssetsReady(true)
          resetImpactCounter()
          stepIndexRef.current = 0
        }
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setLoadError(error instanceof Error ? error.message : '资源加载失败')
        }
      })
    return () => {
      cancelled = true
    }
  }, [ensureAssets, attackerUnitId, defenderUnitId, stopLoop])

  useEffect(() => {
    if (!assetsReady) return
    paint()
  }, [paint, assetsReady])

  const loop = useCallback(() => {
    if (!playingRef.current) return
    stepIndexRef.current = (stepIndexRef.current + 1) % steps.length
    if (stepIndexRef.current === 0) {
      resetImpactCounter()
    }
    paint()
    timerRef.current = setTimeout(loop, 80)
  }, [paint, steps.length])

  const onPlay = () => {
    if (!assetsReady) return
    playingRef.current = true
    setPlaying(true)
    loop()
  }

  const onPause = () => stopLoop()

  const onStep = () => {
    stopLoop()
    stepIndexRef.current = (stepIndexRef.current + 1) % steps.length
    if (stepIndexRef.current === 0) {
      resetImpactCounter()
    }
    paint()
  }

  const onRewind = () => {
    stopLoop()
    stepIndexRef.current = 0
    resetImpactCounter()
    paint()
  }

  useEffect(() => () => stopLoop(), [stopLoop])

  const step = steps[Math.min(stepIndex, steps.length - 1)]
  const atkIdx = resolvedAttacker.graphicIndex
  const defIdx = resolvedDefender.graphicIndex

  return (
    <section className="battle-scene panel" data-testid="battle-scene">
      <header className="panel-head">
        <h2>战斗场景演示</h2>
        <span>ROM 精灵 + 再构时间轴</span>
      </header>

      <div className="battle-scene-warn">
        <strong>以下内容尚未还原原作数据，仅作示意：</strong>
        背景为占位图（F_BBACK 格式未解码）；
        动作时间轴为再构振付，不是原作 BTLTSR 脚本；
        驾驶员头像为启发式映射（FACE↔飞行员对应未确定）。
        机体精灵映射规则：ROM グラフィック号 = C_ROBOT 索引（νガンダム = 9，8 号为Ｇーフォートレス）。
      </div>

      <div className="battle-scene-tags">
        <span className="battle-tag ok">精灵映射已校正</span>
        <span className="battle-tag">再构振付</span>
        <span className="battle-tag">背景占位</span>
        <span className="battle-tag">头像推测</span>
      </div>

      <div className="battle-scene-layout">
        <div className="battle-scene-stage">
          <canvas
            ref={canvasRef}
            className="battle-scene-canvas"
            width={CANVAS_W}
            height={CANVAS_H}
            aria-label="战斗场景画布"
          />
          <div className="battle-scene-controls">
            <button type="button" className="primary" onClick={onPlay} disabled={!assetsReady || playing}>
              播放
            </button>
            <button type="button" className="chip" onClick={onPause} disabled={!playing}>
              暂停
            </button>
            <button type="button" className="chip" onClick={onStep} disabled={!assetsReady}>
              单步
            </button>
            <button type="button" className="chip" onClick={onRewind} disabled={!assetsReady}>
              重置
            </button>
          </div>
          {loadError && <p className="warn">{loadError}</p>}
        </div>

        <div className="battle-scene-meta">
          <p>
            <strong>
              {attackerUnit.name} vs {defenderUnit.name}
            </strong>
          </p>
          <p className="muted">
            帧 {step.t} / {steps.length - 1} · {attackerPilot.name} → {defenderPilot.name}
          </p>
          <ul className="battle-scene-facts">
            <li>
              攻击方 {attackerUnit.name} · C_ROBOT #{atkIdx ?? '未知'}
              {!resolvedAttacker.hasSprites ? ' · 无打包精灵（显示占位）' : ''}
            </li>
            <li>
              防御方 {defenderUnit.name} · C_ROBOT #{defIdx ?? '未知'}
              {!resolvedDefender.hasSprites ? ' · 无打包精灵（显示占位）' : ''}
            </li>
            <li>武装：{weapon.name}</li>
          </ul>

          <div className="battle-scene-predict odds-grid">
            <div>命中率 {attack.hitRate}%</div>
            <div>会心率 {attack.critRate}%</div>
            <div>命中伤害 {attack.damageOnHit}</div>
            <div>期望伤害 {Math.round(attack.expectedDamage)}</div>
          </div>

          {sim ? (
            <div className="battle-scene-sim counter-box">
              <h3>最近一次实战模拟</h3>
              <p>
                {sim.attackHit ? `命中，造成 ${sim.attackDamage} 伤害` : '未命中'}
                {sim.defenderDestroyed ? ' · 防御方被击坠' : ''}
              </p>
            </div>
          ) : (
            <p className="muted battle-scene-hint">运行「单次实战模拟」后，场景会在命中帧显示实战伤害/未中结果。</p>
          )}
        </div>
      </div>
    </section>
  )
}
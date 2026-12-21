import { useMemo, useState } from 'react'
import { predictBattle } from './engine/battle'
import { CLASSIC_PRESETS } from './engine/presets'
import { mulberry32, systemRng } from './engine/rng'
import { createDefaultSide } from './engine/snapshot'
import { monteCarlo, simulateOnce } from './engine/simulate'
import type { EdgeCaseConfig, MonteCarloResult, SingleSimResult } from './engine/types'
import { DEFAULT_EDGE_CASES } from './engine/types'
import { SidePanel } from './ui/SidePanel'
import { BattleSceneView } from './ui/BattleSceneView'

const PRESET_LABELS: Record<string, string> = {
  amuro_f91_vs_quin_mantha: '验证：アムロ F91 vs クィン・マンサ',
  dc_zaku3_vs_nu_gundam: '验证：ザクIII vs νガンダム',
  shinji_eva01_vs_asshimar: '验证：シンジ EVA vs アッシマー',
  nu_vs_sazabi: 'νガンダム vs サザビー',
  god_vs_master: 'ゴッドガンダム vs 東方不敗',
  eva_vs_zeruel: 'エヴァ初号機 vs 第14使徒',
  billbine_vs_zwauth: 'ビルバイン vs ズワァース',
  gunbuster_vs_monster: 'ガンバスター vs 宇宙怪獣',
}

export default function App() {
  const [attacker, setAttacker] = useState(() =>
    createDefaultSide('u_0098', { terrainTileId: 't_28', adaptTerrain: 'space' }),
  )
  const [defender, setDefender] = useState(() =>
    createDefaultSide('u_0366', { action: 'counter', terrainTileId: 't_28', adaptTerrain: 'space' }),
  )
  const [edge, setEdge] = useState<EdgeCaseConfig>({ ...DEFAULT_EDGE_CASES })
  const [atkFaction, setAtkFaction] = useState<'all' | 'ally' | 'enemy'>('ally')
  const [defFaction, setDefFaction] = useState<'all' | 'ally' | 'enemy'>('enemy')
  const [atkSeries, setAtkSeries] = useState('all')
  const [defSeries, setDefSeries] = useState('all')
  const [showFormula, setShowFormula] = useState(true)
  const [showEdge, setShowEdge] = useState(false)
  const [applyState, setApplyState] = useState(true)
  const [sim, setSim] = useState<SingleSimResult | null>(null)
  const [mc, setMc] = useState<MonteCarloResult | null>(null)

  const prediction = useMemo(() => predictBattle(attacker, defender, edge), [attacker, defender, edge])

  const loadPreset = (id: string) => {
    const preset = CLASSIC_PRESETS.find((item) => item.id === id)
    if (!preset) return
    setAttacker(preset.attacker)
    setDefender(preset.defender)
    setSim(null)
    setMc(null)
  }

  const runOnce = () => {
    const result = simulateOnce(attacker, defender, edge, systemRng(), applyState)
    setSim(result)
    if (applyState) {
      setAttacker((prev) => ({
        ...prev,
        hp: result.attackerHp,
        en: result.attackerEn,
        morale: result.attackerMorale,
        ammo: result.attackerAmmo,
      }))
      setDefender((prev) => ({
        ...prev,
        hp: result.defenderHp,
        en: result.defenderEn,
        morale: result.defenderMorale,
        ammo: result.defenderAmmo,
      }))
    }
  }

  const runMonteCarlo = () => {
    setMc(monteCarlo(attacker, defender, edge, mulberry32(Date.now() >>> 0), 1000))
  }

  const attack = prediction.attack

  return (
    <div className="app-shell">
      <header className="hero">
        <div>
          <p className="eyebrow">PLAYSTATION / スーパーロボット大戦F完結編</p>
          <h1>超级机器人大战F完结篇 战斗模拟器</h1>
          <p>按 PS1 原作公式实时演算命中、会心、屏障与反击。机体、机师、武装名称保留日文原名。</p>
        </div>
        <div className="hero-meta">
          <span>458 UNITS</span>
          <span>318 PILOTS</span>
          <span>995 WEAPONS</span>
        </div>
      </header>

      <section className="preset-bar panel">
        <h2>经典预设对局</h2>
        <div className="chip-row">
          {CLASSIC_PRESETS.map((preset) => (
            <button type="button" key={preset.id} className="chip" onClick={() => loadPreset(preset.id)}>
              {PRESET_LABELS[preset.id] ?? preset.label}
            </button>
          ))}
        </div>
      </section>

      <BattleSceneView
        attackerUnitId={attacker.unitId}
        attackerPilotId={attacker.pilotId}
        defenderUnitId={defender.unitId}
        defenderPilotId={defender.pilotId}
        weaponId={attacker.weaponId}
        attack={attack}
        sim={sim}
      />

      <div className="layout">
        <SidePanel
          title="攻击方 ATTACK"
          role="attacker"
          side={attacker}
          onChange={setAttacker}
          factionFilter={atkFaction}
          seriesFilter={atkSeries}
          onFactionFilter={setAtkFaction}
          onSeriesFilter={setAtkSeries}
        />

        <section className="panel preview-panel">
          <header className="panel-head">
            <h2>实时战斗预测</h2>
            <span>PS1 FORMULA</span>
          </header>

          <div className="preview-cards">
            <article>
              <span>命中率</span>
              <strong>{attack.hitRate}%</strong>
            </article>
            <article>
              <span>会心率</span>
              <strong>{attack.critRate}%</strong>
            </article>
            <article>
              <span>期望伤害</span>
              <strong>{Math.round(attack.expectedDamage)}</strong>
            </article>
            <article>
              <span>命中伤害</span>
              <strong>{attack.damageOnHit}</strong>
            </article>
          </div>

          <div className="odds-grid">
            <div>切り払い {(attack.cutRate * 100).toFixed(1)}%</div>
            <div>シールド {(attack.shieldRate * 100).toFixed(1)}%</div>
            <div>分身 {(attack.bunshinRate * 100).toFixed(1)}%</div>
            <div>会心伤害 {attack.damageOnCrit}</div>
          </div>

          <div className={`barrier-banner ${attack.nullified ? 'blocked' : ''}`}>
            {attack.barrier.activated ? attack.barrier.reason : '屏障未发动'}
            {attack.nullified ? ' · 本次攻击被无效化' : ''}
          </div>

          {attack.warnings.length > 0 && (
            <ul className="warn-list">
              {attack.warnings.map((warning) => (
                <li key={warning}>{warning}</li>
              ))}
            </ul>
          )}

          {prediction.counter && (
            <div className="counter-box">
              <h3>反击预测</h3>
              <p>
                命中 {prediction.counter.hitRate}% · 会心 {prediction.counter.critRate}% · 期望伤害{' '}
                {Math.round(prediction.counter.expectedDamage)} · 命中伤害 {prediction.counter.damageOnHit}
              </p>
            </div>
          )}

          <button type="button" className="ghost" onClick={() => setShowFormula((prev) => !prev)}>
            {showFormula ? '收起' : '展开'}逐项公式拆解
          </button>
          {showFormula && (
            <ol className="formula-list">
              {attack.steps.map((item) => (
                <li key={`${item.key}-${item.label}`}>
                  <span>{item.label}</span>
                  <b>{item.value}</b>
                  {item.detail && <em>{item.detail}</em>}
                </li>
              ))}
            </ol>
          )}

          <div className="sim-actions">
            <label className="check">
              <input type="checkbox" checked={applyState} onChange={(event) => setApplyState(event.target.checked)} />
              多回合时写回 HP / EN / 弹药 / 气力
            </label>
            <button type="button" className="primary" onClick={runOnce}>
              单次实战模拟
            </button>
            <button type="button" className="primary alt" onClick={runMonteCarlo}>
              1000次蒙特卡洛模拟
            </button>
          </div>

          {sim && (
            <div className="battle-log">
              <h3>战斗记录</h3>
              {sim.log.map((entry, index) => (
                <p key={`${entry.text}-${index}`}>{entry.text}</p>
              ))}
            </div>
          )}

          {mc && (
            <div className="mc-box">
              <h3>蒙特卡洛结果（{mc.trials} 次）</h3>
              <div className="odds-grid">
                <div>命中率 {(mc.hitRate * 100).toFixed(1)}%</div>
                <div>击坠率 {(mc.killRate * 100).toFixed(1)}%</div>
                <div>平均伤害 {mc.averageDamage.toFixed(1)}</div>
                <div>命中均伤 {mc.averageDamageOnHit.toFixed(1)}</div>
              </div>
              <div className="histogram">
                {mc.damageHistogram.slice(0, 12).map((bin) => (
                  <div key={bin.damage}>
                    <span>{bin.damage}</span>
                    <i style={{ width: `${(bin.count / mc.trials) * 100}%` }} />
                    <em>{bin.count}</em>
                  </div>
                ))}
              </div>
            </div>
          )}

          <button type="button" className="ghost" onClick={() => setShowEdge((prev) => !prev)}>
            {showEdge ? '收起' : '打开'} PS1 边角规则设置
          </button>
          {showEdge && (
            <div className="edge-drawer">
              <label className="field">
                <span>回避指令补正 evadeCommandBonus = {edge.evadeCommandBonus}</span>
                <input
                  type="range"
                  min={0}
                  max={50}
                  value={edge.evadeCommandBonus}
                  onChange={(event) => setEdge({ ...edge, evadeCommandBonus: Number(event.target.value) })}
                />
              </label>
              <label className="field">
                <span>取整顺序 roundingMode</span>
                <select
                  value={edge.roundingMode}
                  onChange={(event) =>
                    setEdge({ ...edge, roundingMode: event.target.value as EdgeCaseConfig['roundingMode'] })
                  }
                >
                  <option value="ps1_spec">ps1_spec（默认：连乘后取整）</option>
                  <option value="floor_each_step">floor_each_step（每步取整）</option>
                </select>
              </label>
              <label className="check">
                <input
                  type="checkbox"
                  checked={edge.limitCapIncludesSkills}
                  onChange={(event) => setEdge({ ...edge, limitCapIncludesSkills: event.target.checked })}
                />
                限界计入 NT / 圣战士补正（集中在限界之后以 +30% 结算）
              </label>
              <label className="check">
                <input
                  type="checkbox"
                  checked={edge.bunshinWhenUnableToCounter}
                  onChange={(event) => setEdge({ ...edge, bunshinWhenUnableToCounter: event.target.checked })}
                />
                无法反击时仍可分身（PS1 默认开启）
              </label>
            </div>
          )}
        </section>

        <SidePanel
          title="防御方 DEFENSE"
          role="defender"
          side={defender}
          onChange={setDefender}
          factionFilter={defFaction}
          seriesFilter={defSeries}
          onFactionFilter={setDefFaction}
          onSeriesFilter={setDefSeries}
        />
      </div>
    </div>
  )
}
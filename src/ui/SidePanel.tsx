import { useMemo } from 'react'
import {
  fallbackPilot,
  getPilot,
  getUnit,
  pilots,
  seriesList,
  systems,
  terrainTiles,
  tileLabel,
  units,
  weaponsById,
  TERRAIN_LABELS,
} from '../engine/data'
import { statsAtLevel } from '../engine/growth'
import { createDefaultSide, isFullyUpgraded } from '../engine/snapshot'
import type { DefenderAction, PilotStats, SideConfig, TerrainKey } from '../engine/types'
import { SearchSelect } from './SearchSelect'

interface Props {
  title: string
  side: SideConfig
  onChange: (next: SideConfig) => void
  role: 'attacker' | 'defender'
  factionFilter: 'all' | 'ally' | 'enemy'
  seriesFilter: string
  onFactionFilter: (value: 'all' | 'ally' | 'enemy') => void
  onSeriesFilter: (value: string) => void
}

const STAT_LABELS: Array<[keyof PilotStats, string]> = [
  ['melee', '格斗'],
  ['ranged', '射击'],
  ['hit', '命中'],
  ['evade', '回避'],
  ['skill', '技量'],
  ['reaction', '反应'],
  ['sp', 'SP'],
]

const ACTIONS: Array<[DefenderAction, string]> = [
  ['counter', '反击'],
  ['defend', '防御'],
  ['evade', '回避'],
  ['cannotCounter', '无法反击'],
]

export function SidePanel({
  title,
  side,
  onChange,
  role,
  factionFilter,
  seriesFilter,
  onFactionFilter,
  onSeriesFilter,
}: Props) {
  const unit = getUnit(side.unitId)
  const pilot = getPilot(side.pilotId)
  const grown = statsAtLevel(pilot, side.level)
  const stats = { ...grown, ...(side.customStats ?? {}) }
  const weapons = unit.weaponIds.map((id) => weaponsById.get(id)!).filter(Boolean)
  const weapon = weaponsById.get(side.weaponId) ?? weapons[0]
  const fullyUpgraded = isFullyUpgraded(side.unitUpgrades)
  const hasSync = pilot.skills.some((skill) => skill.id === 'sync_rate')

  const unitOptions = useMemo(() => {
    const filtered = units.filter((item) => {
      if (factionFilter === 'ally' && item.faction === 'enemy') return false
      if (factionFilter === 'enemy' && item.faction === 'ally') return false
      if (seriesFilter !== 'all' && item.series !== seriesFilter) return false
      return true
    })
    const selected = units.find((item) => item.id === side.unitId)
    const visible = selected && !filtered.some((item) => item.id === selected.id) ? [selected, ...filtered] : filtered
    return visible.map((item) => ({
      id: item.id,
      label: item.name,
      meta: `${item.faction === 'ally' ? '味方' : item.faction === 'enemy' ? '敌方' : '双方'} · ${item.series}`,
    }))
  }, [factionFilter, seriesFilter, side.unitId])

  const pilotOptions = useMemo(
    () =>
      pilots.map((item) => ({
        id: item.id,
        label: item.name,
        meta: `${item.faction === 'ally' ? '味方' : '敌方'} · ${item.series}`,
      })),
    [],
  )

  const patch = (partial: Partial<SideConfig>) => onChange({ ...side, ...partial })

  const switchUnit = (unitId: string) => {
    const nextUnit = getUnit(unitId)
    const nextPilot = nextUnit.defaultPilotId ? getPilot(nextUnit.defaultPilotId) : fallbackPilot(nextUnit)
    const fresh = createDefaultSide(unitId, {
      terrainTileId: side.terrainTileId,
      adaptTerrain: side.adaptTerrain,
      airborne: side.airborne,
      action: side.action,
      pilotId: nextPilot.id,
    })
    onChange(fresh)
  }

  const learnedSpirits = pilot.spirits.filter((spirit) => spirit.learnLevel <= side.level)

  return (
    <section className="panel side-panel">
      <header className="panel-head">
        <h2>{title}</h2>
        <span>{unit.series}</span>
      </header>

      <div className="filter-row">
        <label>
          阵营
          <select value={factionFilter} onChange={(event) => onFactionFilter(event.target.value as Props['factionFilter'])}>
            <option value="all">全部</option>
            <option value="ally">味方</option>
            <option value="enemy">敌方</option>
          </select>
        </label>
        <label>
          系列
          <select value={seriesFilter} onChange={(event) => onSeriesFilter(event.target.value)}>
            <option value="all">全部系列</option>
            {seriesList.map((series) => (
              <option key={series} value={series}>
                {series}
              </option>
            ))}
          </select>
        </label>
      </div>

      <SearchSelect label="机体" value={side.unitId} options={unitOptions} onChange={switchUnit} placeholder="搜索 458 台机体" />
      <SearchSelect
        label="机师（可跨机体换乘）"
        value={side.pilotId}
        options={pilotOptions}
        onChange={(pilotId) => patch({ pilotId, customStats: null })}
        placeholder="搜索 318 名机师"
      />

      <div className="stat-grid compact">
        <div>HP {unit.hp}</div>
        <div>EN {unit.en}</div>
        <div>运动 {unit.mobility}</div>
        <div>装甲 {unit.armor}</div>
        <div>限界 {unit.limit}</div>
        <div>尺寸 {unit.size}</div>
        <div>槽位 {unit.partSlots}</div>
        <div>
          地形 {unit.terrain.air}/{unit.terrain.land}/{unit.terrain.sea}/{unit.terrain.space}
        </div>
      </div>

      <h3>机体改造 0–10</h3>
      <div className="upgrade-grid">
        {(['hp', 'en', 'mobility', 'armor', 'limit'] as const).map((key) => (
          <label key={key}>
            {key === 'hp' ? 'HP' : key === 'en' ? 'EN' : key === 'mobility' ? '运动性' : key === 'armor' ? '装甲' : '限界'}
            <input
              type="range"
              min={0}
              max={10}
              value={side.unitUpgrades[key]}
              onChange={(event) =>
                patch({
                  unitUpgrades: { ...side.unitUpgrades, [key]: Number(event.target.value) },
                })
              }
            />
            <b>{side.unitUpgrades[key]}</b>
          </label>
        ))}
      </div>

      <label className="field">
        <span>全改造奖励 {fullyUpgraded ? '' : '（五项均需 10 段）'}</span>
        <select
          disabled={!fullyUpgraded}
          value={side.fullUpgradeBonus ?? ''}
          onChange={(event) => patch({ fullUpgradeBonus: event.target.value || null })}
        >
          <option value="">无</option>
          {systems.unitUpgrades.fullUpgradeBonuses.map((bonus) => (
            <option key={bonus.id} value={bonus.id}>
              {bonus.label}
            </option>
          ))}
        </select>
      </label>
      {side.fullUpgradeBonus === 'terrain_a' && (
        <label className="field">
          <span>提升为 A 的地形</span>
          <select
            value={side.fullUpgradeTerrain ?? 'land'}
            onChange={(event) => patch({ fullUpgradeTerrain: event.target.value as TerrainKey })}
          >
            <option value="air">空</option>
            <option value="land">陆</option>
            <option value="sea">海</option>
            <option value="space">宇</option>
          </select>
        </label>
      )}

      <h3>强化パーツ（最多 {unit.partSlots}）</h3>
      <div className="chip-row">
        {systems.parts
          .filter((part) => !part.consumable)
          .map((part) => {
            const count = side.parts.filter((id) => id === part.id).length
            const selected = count > 0
            return (
              <button
                type="button"
                key={part.id}
                className={selected ? 'chip on' : 'chip'}
                onClick={() => {
                  if (selected && part.stackable) {
                    if (side.parts.length >= unit.partSlots) return
                    patch({ parts: [...side.parts, part.id] })
                    return
                  }
                  if (selected) {
                    patch({ parts: side.parts.filter((id) => id !== part.id) })
                    return
                  }
                  if (side.parts.length >= unit.partSlots) return
                  patch({ parts: [...side.parts, part.id] })
                }}
              >
                {part.name}
                {count > 1 ? ` ×${count}` : ''}
              </button>
            )
          })}
      </div>

      <h3>机师状态</h3>
      <label className="field">
        <span>等级 {side.level}</span>
        <input
          type="range"
          min={1}
          max={60}
          value={side.level}
          onChange={(event) => patch({ level: Number(event.target.value), customStats: null })}
        />
      </label>
      <div className="stat-edit">
        {STAT_LABELS.map(([key, label]) => (
          <label key={key}>
            {label}
            <input
              type="number"
              value={stats[key]}
              onChange={(event) =>
                patch({
                  customStats: { ...stats, [key]: Number(event.target.value) },
                })
              }
            />
          </label>
        ))}
      </div>

      <label className="field">
        <span>气力 {side.morale}</span>
        <input
          type="range"
          min={50}
          max={150}
          value={side.morale}
          onChange={(event) => patch({ morale: Number(event.target.value) })}
        />
      </label>
      <div className="inline-fields">
        <label>
          HP
          <input type="number" value={side.hp} onChange={(event) => patch({ hp: Number(event.target.value) })} />
        </label>
        <label>
          EN
          <input type="number" value={side.en} onChange={(event) => patch({ en: Number(event.target.value) })} />
        </label>
      </div>

      {hasSync && (
        <label className="field">
          <span>シンクロ率 {side.syncRate}%</span>
          <input
            type="range"
            min={0}
            max={250}
            value={side.syncRate}
            onChange={(event) => patch({ syncRate: Number(event.target.value) })}
          />
        </label>
      )}

      <label className="check">
        <input
          type="checkbox"
          checked={side.trustEnabled}
          onChange={(event) => patch({ trustEnabled: event.target.checked })}
        />
        信赖补正
      </label>
      {side.trustEnabled && (
        <label className="field">
          <span>信赖等级 {side.trustLevel}</span>
          <input
            type="range"
            min={1}
            max={9}
            value={side.trustLevel}
            onChange={(event) => patch({ trustLevel: Number(event.target.value) })}
          />
        </label>
      )}

      <h3>精神コマンド</h3>
      <div className="chip-row">
        {learnedSpirits.map((spirit) => {
          const on = side.spirits.includes(spirit.id)
          return (
            <button
              type="button"
              key={spirit.id}
              className={on ? 'chip on' : 'chip'}
              onClick={() => {
                let next = on ? side.spirits.filter((id) => id !== spirit.id) : [...side.spirits, spirit.id]
                if (!on && spirit.id === 'valor') next = next.filter((id) => id !== 'soul')
                if (!on && spirit.id === 'soul') next = next.filter((id) => id !== 'valor')
                patch({ spirits: next })
              }}
            >
              {spirit.name}
            </button>
          )
        })}
      </div>

      <h3>武装</h3>
      <label className="field">
        <span>选择武器</span>
        <select value={weapon?.id} onChange={(event) => patch({ weaponId: event.target.value, weaponAttackOverride: null })}>
          {weapons.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name} / {item.attack}
            </option>
          ))}
        </select>
      </label>
      {weapon && (
        <>
          <label className="field">
            <span>武器改造 {side.weaponUpgrade}</span>
            <input
              type="range"
              min={0}
              max={10}
              value={side.weaponUpgrade}
              onChange={(event) => patch({ weaponUpgrade: Number(event.target.value), weaponAttackOverride: null })}
            />
          </label>
          <div className="weapon-card">
            <div>攻击 {side.weaponAttackOverride ?? weapon.attack}</div>
            <div>
              射程 {weapon.rangeMin}-{weapon.rangeMax}
            </div>
            <div>命中 {weapon.hitMod}</div>
            <div>CT {weapon.critMod}</div>
            <div>EN {weapon.enCost}</div>
            <div>弹数 {weapon.ammo ?? '－'}</div>
            <div>
              地形 {weapon.terrain.air}/{weapon.terrain.land}/{weapon.terrain.sea}/{weapon.terrain.space}
            </div>
            <div className="badge-row">
              {weapon.isPostMove && <span className="badge">P</span>}
              {weapon.isBeam && <span className="badge">B</span>}
              {weapon.isMap && <span className="badge">MAP</span>}
              {weapon.isCuttable && <span className="badge">切</span>}
              <span className="badge">{weapon.category}</span>
            </div>
            {weapon.reqMorale != null && side.morale < weapon.reqMorale && (
              <p className="warn">气力不足：需要 {weapon.reqMorale}</p>
            )}
            {weapon.reqSkill && <p className="muted">必要技能：{weapon.reqSkill}</p>}
          </div>
        </>
      )}

      <h3>地形与姿态</h3>
      <label className="field">
        <span>地形块</span>
        <select
          value={side.terrainTileId}
          onChange={(event) => {
            const tile = terrainTiles.find((item) => item.id === event.target.value)!
            patch({ terrainTileId: tile.id, adaptTerrain: side.airborne ? 'air' : tile.adaptKey })
          }}
        >
          {terrainTiles.map((tile) => (
            <option key={tile.id} value={tile.id}>
              {tileLabel(tile)} · 防{tile.damageReduction}% / 命{tile.hitReduction}%
            </option>
          ))}
        </select>
      </label>
      <div className="inline-fields">
        <label>
          适应地形
          <select
            value={side.adaptTerrain}
            onChange={(event) => patch({ adaptTerrain: event.target.value as TerrainKey })}
          >
            {(Object.keys(TERRAIN_LABELS) as TerrainKey[]).map((key) => (
              <option key={key} value={key}>
                {TERRAIN_LABELS[key]}
              </option>
            ))}
          </select>
        </label>
        <label className="check">
          <input
            type="checkbox"
            checked={side.airborne}
            disabled={!unit.moveType.includes('空')}
            onChange={(event) =>
              patch({
                airborne: event.target.checked,
                adaptTerrain: event.target.checked ? 'air' : side.adaptTerrain,
              })
            }
          />
          空中
        </label>
      </div>

      {role === 'defender' && (
        <>
          <h3>防御行动</h3>
          <div className="chip-row">
            {ACTIONS.map(([id, label]) => (
              <button
                type="button"
                key={id}
                className={side.action === id ? 'chip on' : 'chip'}
                onClick={() => patch({ action: id })}
              >
                {label}
              </button>
            ))}
          </div>
          <p className="muted">反击武器使用上方当前武装。</p>
        </>
      )}
    </section>
  )
}

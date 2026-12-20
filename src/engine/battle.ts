import { systems } from './data'
import { applyMultiplier, clamp, trunc } from './math'
import {
  applySync,
  attackStatForWeapon,
  auraBonus,
  buildSnapshot,
  combinedAdaptation,
  cutProbability,
  ntBonus,
  shieldProbability,
  weaponAdaptation,
  weaponWarnings,
} from './snapshot'
import type {
  AdaptGrade,
  AttackPrediction,
  BarrierResult,
  BattlePrediction,
  CombatSnapshot,
  DefenderAction,
  EdgeCaseConfig,
  FormulaStep,
  SideConfig,
  TerrainKey,
} from './types'
import { DEFAULT_EDGE_CASES } from './types'

function step(key: string, label: string, value: string | number, detail?: string): FormulaStep {
  return { key, label, value: String(value), detail }
}

function referenceKey(
  attacker: CombatSnapshot,
  defender: CombatSnapshot,
): TerrainKey {
  const rule = systems.terrainAdaptation.terrainReferenceRule[attacker.weapon.category] ?? 'attacker'
  return rule === 'defender' ? defender.adaptKey : attacker.adaptKey
}

function combinedFor(
  snapshot: CombatSnapshot,
  key: TerrainKey,
  override: AdaptGrade | null,
): { grade: AdaptGrade; multiplier: number; sum: number; pilot: AdaptGrade; unit: AdaptGrade } {
  if (override) {
    const multiplier =
      override === 'A' ? 1.2 : override === 'B' ? 1 : override === 'C' ? 0.8 : override === 'D' ? 0.6 : 0
    return {
      grade: override,
      multiplier,
      sum: -1,
      pilot: snapshot.pilot.terrain[key],
      unit: snapshot.terrainAdapt[key],
    }
  }
  const pilot = snapshot.pilot.terrain[key]
  const unit = snapshot.terrainAdapt[key]
  const combined = combinedAdaptation(pilot, unit)
  return { ...combined, pilot, unit }
}

function terrainEffectsApply(snapshot: CombatSnapshot): boolean {
  return !snapshot.airborne
}

function effectiveLimitCap(
  baseStat: number,
  skillBonus: number,
  mobility: number,
  limit: number,
  includeSkills: boolean,
): { capped: number; raw: number } {
  if (includeSkills) {
    const raw = baseStat + skillBonus + mobility
    return { raw, capped: Math.min(raw, limit) }
  }
  const rawBase = baseStat + mobility
  const cappedBase = Math.min(rawBase, limit)
  return { raw: rawBase + skillBonus, capped: cappedBase + skillBonus }
}

function bunshinAllowed(action: DefenderAction, edge: EdgeCaseConfig): boolean {
  if (action === 'counter') return true
  if (action === 'cannotCounter') return edge.bunshinWhenUnableToCounter
  return false
}

function cutAllowed(action: DefenderAction): boolean {
  return action !== 'cannotCounter'
}

function shieldAllowed(action: DefenderAction): boolean {
  return action === 'counter' || action === 'evade'
}

function resolveBarrier(
  defender: CombatSnapshot,
  attacker: CombatSnapshot,
  damage: number,
): BarrierResult {
  const none: BarrierResult = {
    id: null,
    name: null,
    activated: false,
    nullified: false,
    reducedBy: 0,
    enCost: 0,
    suppressedShield: false,
    reason: '无屏障发动',
  }

  for (const barrierId of systems.barriers.priorityOrder) {
    if (!defender.abilities.includes(barrierId)) continue
    const barrier = systems.barriers.items[barrierId]
    if (!barrier) continue
    if (barrier.beamOnly && !attacker.weapon.isBeam) continue
    if (barrier.enCost > 0 && defender.en < barrier.enCost) {
      continue
    }
    if (
      barrierId === 'at_field' &&
      barrier.neutralizedBySameAbilityInMelee &&
      attacker.weapon.category === 'melee' &&
      attacker.abilities.includes('at_field')
    ) {
      continue
    }

    if (barrier.type === 'nullify_threshold') {
      const threshold = barrier.threshold ?? 0
      if (damage <= threshold) {
        return {
          id: barrierId,
          name: barrier.name,
          activated: true,
          nullified: true,
          reducedBy: damage,
          enCost: barrier.enCost,
          suppressedShield: barrierId === 'i_field',
          reason: `${barrier.name} 无效化 ${damage} ≤ ${threshold}`,
        }
      }
      return {
        id: barrierId,
        name: barrier.name,
        activated: true,
        nullified: false,
        reducedBy: 0,
        enCost: barrier.enCost,
        suppressedShield: barrierId === 'i_field',
        reason: `${barrier.name} 被贯穿，伤害不减轻（${damage} > ${threshold}）`,
      }
    }

    if (barrier.type === 'reduction') {
      const reduced = Math.max(0, damage - barrier.reduction)
      return {
        id: barrierId,
        name: barrier.name,
        activated: true,
        nullified: reduced <= 0,
        reducedBy: damage - reduced,
        enCost: barrier.enCost,
        suppressedShield: barrierId === 'beam_coat',
        reason: `${barrier.name} 固定减轻 ${barrier.reduction}`,
      }
    }
  }

  return none
}

export function predictAttack(
  attackerSide: SideConfig,
  defenderSide: SideConfig,
  edge: EdgeCaseConfig = DEFAULT_EDGE_CASES,
  options: {
    attackerFaction?: CombatSnapshot['faction']
    defenderFaction?: CombatSnapshot['faction']
    attackerAmmo?: number | null
    asCounter?: boolean
  } = {},
): { prediction: AttackPrediction; attacker: CombatSnapshot; defender: CombatSnapshot } {
  const attacker = buildSnapshot(attackerSide, options.attackerFaction)
  const defender = buildSnapshot(
    { ...defenderSide, action: options.asCounter ? 'counter' : defenderSide.action },
    options.defenderFaction,
  )
  const steps: FormulaStep[] = []
  const warnings = weaponWarnings(attacker, options.attackerAmmo ?? attackerSide.ammo[attacker.weapon.id] ?? null)

  const refKey = referenceKey(attacker, defender)
  const atkCombined = combinedFor(attacker, refKey, attackerSide.combinedTerrainOverride)
  const defCombined = combinedFor(defender, defender.adaptKey, defenderSide.combinedTerrainOverride)
  const weaponGrade = attacker.weapon.terrain[refKey]
  const weaponAdapt = weaponAdaptation(weaponGrade)
  const weaponDash = weaponGrade === '-' || weaponAdapt === 0

  let weaponPower = attacker.weaponAttack
  const aura = auraBonus(attacker.skillLevels.aura_battler ?? 0)
  if (attacker.weapon.name === 'ハイパーオーラ斬り' && aura.slash > 0) {
    weaponPower += aura.slash
  }

  const rawAttackStat = attackStatForWeapon(attacker)
  const syncedAttackStat = applySync(rawAttackStat, attacker.syncRate)

  steps.push(step('weapon', '武器攻击力（含改造）', weaponPower, attacker.weapon.name))
  if (aura.slash > 0 && attacker.weapon.name === 'ハイパーオーラ斬り') {
    steps.push(step('aura-slash', '圣战士ハイパーオーラ斬り补正', aura.slash))
  }
  steps.push(
    step(
      'weapon-terrain',
      '武器地形适应',
      `${weaponGrade} = ${weaponAdapt * 100}%`,
      `参照地形：${attacker.weapon.category === 'melee' ? '防御方' : '攻击方'} / ${refKey}`,
    ),
  )
  steps.push(step('pilot-attack', '机师攻击力', rawAttackStat, attacker.weapon.category === 'ranged' ? '射击' : '格斗'))
  if (attacker.syncRate != null) {
    steps.push(
      step(
        'sync',
        '同步率修正后攻击力',
        syncedAttackStat.toFixed(2),
        `(${rawAttackStat}/100)×{100+(${attacker.syncRate}-50)/2}`,
      ),
    )
  }
  steps.push(step('atk-morale', '攻击方气力', attacker.morale))
  steps.push(
    step(
      'atk-adapt',
      '攻击方综合地形适应',
      `${atkCombined.grade} = ${atkCombined.multiplier * 100}%`,
      attackerSide.combinedTerrainOverride
        ? '验证用例覆盖'
        : `机师 ${atkCombined.pilot} + 机体 ${atkCombined.unit} = ${atkCombined.sum}`,
    ),
  )

  const attackRaw =
    weaponPower * weaponAdapt * (syncedAttackStat / 100) * (attacker.morale / 100) * atkCombined.multiplier
  const attackPower =
    edge.roundingMode === 'floor_each_step'
      ? (() => {
          let value = weaponPower
          value = trunc(value * weaponAdapt)
          value = trunc(value * (syncedAttackStat / 100))
          value = trunc(value * (attacker.morale / 100))
          value = trunc(value * atkCombined.multiplier)
          return value
        })()
      : trunc(attackRaw)

  steps.push(step('attack-power', '攻击力 X', attackPower, `未取整 ${attackRaw.toFixed(4)}`))

  const ironWall = defender.spirits.has('iron_wall')
  const armor = defender.armor * (ironWall ? 2 : 1)
  const defenseRaw = armor * (defender.morale / 100) * defCombined.multiplier
  const defensePower =
    edge.roundingMode === 'floor_each_step'
      ? trunc(trunc(trunc(armor) * (defender.morale / 100)) * defCombined.multiplier)
      : trunc(defenseRaw)

  steps.push(step('armor', '防御方装甲', armor, ironWall ? '铁壁 ×2' : undefined))
  steps.push(step('def-morale', '防御方气力', defender.morale))
  steps.push(
    step(
      'def-adapt',
      '防御方综合地形适应',
      `${defCombined.grade} = ${defCombined.multiplier * 100}%`,
      defenderSide.combinedTerrainOverride
        ? '验证用例覆盖'
        : `机师 ${defCombined.pilot} + 机体 ${defCombined.unit} = ${defCombined.sum}`,
    ),
  )
  steps.push(step('defense-power', '防御力 Y', defensePower, `未取整 ${defenseRaw.toFixed(4)}`))

  const terrainDamageFactor = terrainEffectsApply(defender)
    ? (100 - defender.tile.damageReduction) / 100
    : 1
  let damage = attackPower - defensePower
  steps.push(step('raw-damage', 'X − Y', damage))
  damage = applyMultiplier(damage, terrainDamageFactor, edge.roundingMode)
  steps.push(
    step(
      'terrain-def',
      '防御方地形防御效果',
      `${terrainDamageFactor * 100}%`,
      terrainEffectsApply(defender) ? defender.tile.name : '空中单位不受地面地形补正',
    ),
  )
  steps.push(step('after-terrain', '地形修正后伤害', damage))

  if (attacker.trustPct > 0) {
    damage = applyMultiplier(damage, (100 + attacker.trustPct) / 100, edge.roundingMode)
    steps.push(step('trust-atk', '攻击方信赖补正', `+${attacker.trustPct}% → ${damage}`))
  }
  if (defender.trustPct > 0) {
    damage = applyMultiplier(damage, (100 - defender.trustPct) / 100, edge.roundingMode)
    steps.push(step('trust-def', '防御方信赖补正', `-${defender.trustPct}% → ${damage}`))
  }

  const spiritMult = attacker.spirits.has('soul') ? 3 : attacker.spirits.has('valor') ? 2 : 1
  if (spiritMult !== 1) {
    damage = applyMultiplier(damage, spiritMult, edge.roundingMode)
    steps.push(step('spirit-dmg', attacker.spirits.has('soul') ? '魂 ×3' : '热血 ×2', damage))
  }

  const baseDamage = damage
  let critDamage = applyMultiplier(baseDamage, 1.5, edge.roundingMode)
  steps.push(step('crit-damage', '会心伤害 ×1.5', critDamage))

  const ntLevel = Math.max(attacker.skillLevels.NT ?? 0, attacker.skillLevels.enhanced_human ?? 0)
  const defNt = Math.max(defender.skillLevels.NT ?? 0, defender.skillLevels.enhanced_human ?? 0)
  const atkNt = ntBonus(ntLevel)
  const defNtBonus = ntBonus(defNt)
  const defAura = auraBonus(defender.skillLevels.aura_battler ?? 0)

  let atkHit = attacker.stats.hit
  let defEvade = defender.stats.evade
  const atkHitSkill =
    atkNt.hit + (attacker.potentialActive ? 10 : 0)
  const defEvadeSkill =
    defNtBonus.evade + defAura.evade + (defender.potentialActive ? 10 : 0)

  const syncedHit = applySync(atkHit + (edge.limitCapIncludesSkills ? atkHitSkill : 0), attacker.syncRate)
  const syncedEvade = applySync(defEvade + (edge.limitCapIncludesSkills ? defEvadeSkill : 0), defender.syncRate)
  const hitBaseForCap = edge.limitCapIncludesSkills ? syncedHit : applySync(atkHit, attacker.syncRate)
  const evadeBaseForCap = edge.limitCapIncludesSkills ? syncedEvade : applySync(defEvade, defender.syncRate)
  const hitSkillOutside = edge.limitCapIncludesSkills ? 0 : applySync(atkHitSkill, attacker.syncRate)
  const evadeSkillOutside = edge.limitCapIncludesSkills ? 0 : applySync(defEvadeSkill, defender.syncRate)

  const hitCap = effectiveLimitCap(
    hitBaseForCap,
    hitSkillOutside,
    attacker.mobility,
    attacker.limit,
    edge.limitCapIncludesSkills,
  )
  const evadeCap = effectiveLimitCap(
    evadeBaseForCap,
    evadeSkillOutside,
    defender.mobility,
    defender.limit,
    edge.limitCapIncludesSkills,
  )

  steps.push(step('limit-hit', '限界后 命中+运动性', hitCap.capped, `原值 ${hitCap.raw} / 限界 ${attacker.limit}`))
  steps.push(step('limit-evade', '限界后 回避+运动性', evadeCap.capped, `原值 ${evadeCap.raw} / 限界 ${defender.limit}`))

  let hitX = hitCap.capped + attacker.stats.reaction + attacker.weapon.hitMod + 100
  let hitY = evadeCap.capped + defender.stats.reaction
  if (defender.action === 'evade') hitY += edge.evadeCommandBonus
  const sizeMod = systems.sizeModifiers[defender.size] ?? 1
  const terrainHitFactor = terrainEffectsApply(defender) ? (100 - defender.tile.hitReduction) / 100 : 1
  let hitRate = (hitX - hitY) * terrainHitFactor * sizeMod
  steps.push(step('hit-x', '命中侧 X', hitX.toFixed(2)))
  steps.push(step('hit-y', '回避侧 Y', hitY.toFixed(2), defender.action === 'evade' ? `回避指令 +${edge.evadeCommandBonus}` : undefined))
  steps.push(step('size', '防御方尺寸修正', `${sizeMod * 100}%`, defender.size))
  steps.push(step('terrain-hit', '防御方地形命中效果', `${terrainHitFactor * 100}%`))
  steps.push(step('hit-raw', '基础命中率', hitRate.toFixed(2)))

  if (attacker.spirits.has('focus')) hitRate += 30
  if (defender.spirits.has('focus')) hitRate -= 30
  if (attacker.spirits.has('focus') || defender.spirits.has('focus')) {
    steps.push(step('focus', '集中修正后命中率', hitRate.toFixed(2)))
  }

  const bunshinActive =
    defender.abilities.includes('bunshin') &&
    defender.morale >= 130 &&
    bunshinAllowed(defender.action, edge)
  const bunshinRate = bunshinActive ? 0.5 : 0
  if (bunshinActive) {
    hitRate *= 0.5
    steps.push(step('bunshin', '分身：命中率减半', hitRate.toFixed(2)))
  }

  if (defender.spirits.has('disrupt') && !attacker.spirits.has('strike')) {
    hitRate *= 0.5
    steps.push(step('disrupt', '扰乱：命中率减半', hitRate.toFixed(2)))
  }

  hitRate = trunc(hitRate)
  hitRate = clamp(hitRate, 0, 100)

  if (defender.spirits.has('flash')) {
    hitRate = 0
    steps.push(step('flash', 'ひらめき优先：命中率 0%', 0))
  } else if (attacker.spirits.has('strike')) {
    hitRate = 100
    steps.push(step('strike', '必中：命中率 100%', 100))
  }
  steps.push(step('hit-final', '最终命中率', `${hitRate}%`))

  let critRate = attacker.stats.skill + attacker.weapon.critMod - defender.stats.skill
  if (attacker.potentialActive) critRate += 50
  if (critRate > 100) critRate = 100
  if (attacker.faction === 'enemy') critRate = trunc(critRate / 4)
  if (critRate <= 0) critRate = 1
  steps.push(step('crit', '会心率', `${critRate}%`, attacker.faction === 'enemy' ? '敌方会心率 ÷4' : undefined))

  const cutLevel = defender.skillLevels.cut ?? 0
  const canCut =
    cutAllowed(defender.action) &&
    defender.abilities.includes('can_cut') &&
    cutLevel > 0 &&
    attacker.weapon.isCuttable
  const cutRate = canCut ? cutProbability(cutLevel) : 0
  steps.push(
    step(
      'cut',
      '切り払い发动率',
      `${(cutRate * 100).toFixed(2)}%`,
      cutLevel >= 9 ? 'PS1 Lv9 = 100% バグ' : `Lv${cutLevel} / 16`,
    ),
  )

  // Barrier is checked on the post-defend damage; shield suppression depends on whether a beam barrier can activate.
  const defendFactor = defender.action === 'defend' ? 0.5 : 1
  const previewDamage = applyMultiplier(Math.max(baseDamage, 0), defendFactor, edge.roundingMode)
  const barrierPreview = resolveBarrier(defender, attacker, Math.max(previewDamage, 10))

  const shieldLevel = defender.skillLevels.shield_defense ?? 0
  const canShield =
    shieldAllowed(defender.action) &&
    defender.abilities.includes('shield') &&
    shieldLevel > 0 &&
    !barrierPreview.suppressedShield
  const shieldRate = canShield ? shieldProbability(shieldLevel) : 0
  steps.push(
    step(
      'shield',
      'シールド防御发动率',
      `${(shieldRate * 100).toFixed(2)}%`,
      barrierPreview.suppressedShield
        ? '光束屏障发动时シールド防御不判定'
        : shieldLevel >= 9
          ? 'PS1 Lv9 = 1/16 バグ'
          : `Lv${shieldLevel} / 16`,
    ),
  )

  if (weaponDash) {
    steps.push(step('weapon-dash', '武器地形 －：伤害固定 10', 10))
  }

  const finalizeDamage = (raw: number, shielded: boolean): { damage: number; barrier: BarrierResult } => {
    let value = weaponDash ? systems.terrainAdaptation.weaponDashFixedDamage : raw
    if (value < 10) value = 10
    if (shielded) value = applyMultiplier(value, 0.5, edge.roundingMode)
    if (defender.action === 'defend') value = applyMultiplier(value, 0.5, edge.roundingMode)
    const barrier = resolveBarrier(defender, attacker, value)
    if (barrier.nullified) return { damage: 0, barrier }
    if (barrier.activated && barrier.reducedBy > 0) value = Math.max(0, value - barrier.reducedBy)
    if (!barrier.nullified && value < 10 && !(barrier.activated && barrier.id === 'beam_coat')) {
      value = 10
    }
    return { damage: value, barrier }
  }

  const normal = finalizeDamage(baseDamage, false)
  const crit = finalizeDamage(critDamage, false)
  const normalShield = finalizeDamage(baseDamage, true)
  const critShield = finalizeDamage(critDamage, true)

  steps.push(step('defend-cmd', '防御指令', defender.action === 'defend' ? '最终伤害 ×1/2（屏障判定前）' : '未选择防御'))
  steps.push(step('barrier', '屏障判定', normal.barrier.reason))
  steps.push(step('final-damage', '命中时最终伤害', normal.damage))

  const hitProb = hitRate / 100
  const critProb = critRate / 100
  const expectedOnHit =
    (1 - cutRate) *
    ((1 - shieldRate) * ((1 - critProb) * normal.damage + critProb * crit.damage) +
      shieldRate * ((1 - critProb) * normalShield.damage + critProb * critShield.damage))
  const expectedDamage = hitProb * expectedOnHit

  const canAttack = warnings.length === 0 && attacker.weapon.category !== 'support'

  return {
    attacker,
    defender,
    prediction: {
      hitRate,
      critRate,
      cutRate,
      shieldRate,
      bunshinRate,
      expectedDamage,
      damageOnHit: normal.damage,
      damageOnCrit: crit.damage,
      damageOnHitShield: normalShield.damage,
      damageOnCritShield: critShield.damage,
      barrier: normal.barrier,
      nullified: normal.barrier.nullified,
      warnings,
      steps,
      canAttack,
    },
  }
}

export function predictBattle(
  attacker: SideConfig,
  defender: SideConfig,
  edge: EdgeCaseConfig = DEFAULT_EDGE_CASES,
): BattlePrediction {
  const attack = predictAttack(attacker, defender, edge)
  let counter: AttackPrediction | null = null
  if (defender.action === 'counter') {
    const counterAttacker: SideConfig = {
      ...defender,
      spirits: defender.spirits.filter((id) => id !== 'flash'),
    }
    const counterDefender: SideConfig = {
      ...attacker,
      action: 'counter',
      spirits: attacker.spirits.filter((id) => id !== 'strike' && id !== 'valor' && id !== 'soul'),
    }
    counter = predictAttack(counterAttacker, counterDefender, edge, { asCounter: true }).prediction
  }
  return {
    attack: attack.prediction,
    counter,
    attacker: attack.attacker,
    defender: attack.defender,
  }
}

export function computeVerificationDamage(input: {
  weaponAttack: number
  weaponAdapt: number
  pilotAttack: number
  morale: number
  terrainAdapt: number
  armor: number
  defenderMorale: number
  defenderAdapt: number
  terrainDamageFactor: number
  syncRate?: number
}): { attackPower: number; defensePower: number; damage: number; syncAdjustedAttackStat: number } {
  const syncAdjustedAttackStat =
    input.syncRate == null
      ? input.pilotAttack
      : (input.pilotAttack / 100) * (100 + (input.syncRate - 50) / 2)
  const attackPower = trunc(
    input.weaponAttack *
      input.weaponAdapt *
      (syncAdjustedAttackStat / 100) *
      (input.morale / 100) *
      input.terrainAdapt,
  )
  const defensePower = trunc(input.armor * (input.defenderMorale / 100) * input.defenderAdapt)
  const damage = trunc((attackPower - defensePower) * input.terrainDamageFactor)
  return { attackPower, defensePower, damage, syncAdjustedAttackStat }
}

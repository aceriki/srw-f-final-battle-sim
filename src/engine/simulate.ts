import { predictAttack } from './battle'
import { getUnit, systems } from './data'
import { clamp } from './math'
import { rollBunshin, rollChance, rollCrit, rollHit, rollSkill, type Rng } from './rng'
import type {
  EdgeCaseConfig,
  MonteCarloResult,
  SideConfig,
  SimEvent,
  SingleSimResult,
} from './types'
import { DEFAULT_EDGE_CASES } from './types'

function spendAttackResources(side: SideConfig, weaponId: string, enCost: number, ammo: number | null): SideConfig {
  const nextAmmo = { ...side.ammo }
  if (ammo != null) nextAmmo[weaponId] = Math.max(0, (nextAmmo[weaponId] ?? ammo) - 1)
  return {
    ...side,
    en: Math.max(0, side.en - enCost),
    ammo: nextAmmo,
  }
}

function resolveOneAttack(
  attacker: SideConfig,
  defender: SideConfig,
  edge: EdgeCaseConfig,
  rng: Rng,
  log: SimEvent[],
  label: string,
): { hit: boolean; damage: number; attacker: SideConfig; defender: SideConfig; cut: boolean; shield: boolean; bunshin: boolean; crit: boolean } {
  const { prediction, attacker: atkSnap, defender: defSnap } = predictAttack(attacker, defender, edge, {
    attackerAmmo: attacker.ammo[attacker.weaponId] ?? null,
  })

  let nextAttacker = spendAttackResources(attacker, atkSnap.weapon.id, atkSnap.weapon.enCost, atkSnap.weapon.ammo)
  let nextDefender = { ...defender }

  if (!prediction.canAttack) {
    log.push({ text: `${label}：无法攻击（${prediction.warnings.join('；') || '条件不足'}）` })
    return { hit: false, damage: 0, attacker: nextAttacker, defender: nextDefender, cut: false, shield: false, bunshin: false, crit: false }
  }

  log.push({
    text: `${label} ${atkSnap.pilot.name} 的 ${atkSnap.unit.name} 使用 ${atkSnap.weapon.name}！`,
  })

  let bunshin = false
  if (prediction.bunshinRate > 0 && rollBunshin(rng)) {
    bunshin = true
    log.push({ text: `${defSnap.unit.name} 分身发动，攻击落空！` })
    return { hit: false, damage: 0, attacker: nextAttacker, defender: nextDefender, cut: false, shield: false, bunshin, crit: false }
  }

  const hit = rollHit(prediction.hitRate, rng)
  if (!hit) {
    log.push({ text: `${defSnap.pilot.name} 回避了攻击。（命中率 ${prediction.hitRate}%）` })
    return { hit: false, damage: 0, attacker: nextAttacker, defender: nextDefender, cut: false, shield: false, bunshin, crit: false }
  }

  const crit = rollCrit(prediction.critRate, rng)
  if (crit) log.push({ text: '会心一击！' })

  let shield = false
  let cut = false
  if (prediction.shieldRate > 0) {
    const shieldLevel = defSnap.skillLevels.shield_defense ?? 0
    shield = shieldLevel >= 9 ? rollChance(1 / 16, rng) : rollSkill(shieldLevel, rng)
  }
  if (prediction.cutRate > 0) {
    const cutLevel = defSnap.skillLevels.cut ?? 0
    cut = cutLevel >= 9 ? true : rollSkill(cutLevel, rng)
  }
  if (cut) {
    log.push({ text: `${defSnap.pilot.name} 切り払い！攻击被弹开。` })
    return { hit: true, damage: 0, attacker: nextAttacker, defender: nextDefender, cut, shield: false, bunshin, crit }
  }
  if (shield) log.push({ text: `${defSnap.unit.name} シールド防御！伤害减半。` })

  let damage = crit
    ? shield
      ? prediction.damageOnCritShield
      : prediction.damageOnCrit
    : shield
      ? prediction.damageOnHitShield
      : prediction.damageOnHit

  if (prediction.barrier.activated) {
    log.push({ text: prediction.barrier.reason })
    if (prediction.barrier.enCost > 0) {
      nextDefender = { ...nextDefender, en: Math.max(0, nextDefender.en - prediction.barrier.enCost) }
    }
  }

  if (atkSnap.spirits.has('mercy') && atkSnap.stats.skill > defSnap.stats.skill) {
    const remain = nextDefender.hp - damage
    if (remain < 10) damage = Math.max(0, nextDefender.hp - 10)
    log.push({ text: 'てかげん：手下留情，保留 10 HP。' })
  }

  nextDefender = {
    ...nextDefender,
    hp: Math.max(0, nextDefender.hp - damage),
    morale: clamp(nextDefender.morale + systems.morale.onHit, systems.morale.min, systems.morale.max),
  }
  log.push({ text: `命中！对 ${defSnap.unit.name} 造成 ${damage} 伤害。剩余 HP ${nextDefender.hp}` })

  return { hit: true, damage, attacker: nextAttacker, defender: nextDefender, cut, shield, bunshin, crit }
}

export function simulateOnce(
  attacker: SideConfig,
  defender: SideConfig,
  edge: EdgeCaseConfig = DEFAULT_EDGE_CASES,
  rng: Rng,
  applyState = true,
): SingleSimResult {
  const log: SimEvent[] = []
  const attack = resolveOneAttack(attacker, defender, edge, rng, log, '攻击')

  let nextAttacker = applyState ? attack.attacker : attacker
  let nextDefender = applyState ? attack.defender : defender
  let counterHit = false
  let counterDamage = 0

  if (defender.action === 'counter' && nextDefender.hp > 0) {
    const counterAttacker: SideConfig = {
      ...nextDefender,
      spirits: nextDefender.spirits.filter((id) => id !== 'flash'),
    }
    const counterDefender: SideConfig = {
      ...nextAttacker,
      action: 'counter',
      spirits: nextAttacker.spirits.filter((id) => id !== 'strike' && id !== 'valor' && id !== 'soul'),
    }
    const counter = resolveOneAttack(counterAttacker, counterDefender, edge, rng, log, '反击')
    counterHit = counter.hit
    counterDamage = counter.damage
    if (applyState) {
      nextDefender = { ...counter.attacker, action: defender.action }
      nextAttacker = { ...counter.defender, action: attacker.action }
    }
  } else if (defender.action !== 'counter') {
    log.push({ text: `防御方选择了${defender.action === 'defend' ? '防御' : defender.action === 'evade' ? '回避' : '无法反击'}。` })
  }

  if (nextDefender.hp <= 0) {
    log.push({ text: `${getUnit(defender.unitId).name} 被击坠！` })
    if (applyState) {
      nextAttacker = {
        ...nextAttacker,
        morale: clamp(nextAttacker.morale + systems.morale.onKill, systems.morale.min, systems.morale.max),
      }
    }
  }
  if (nextAttacker.hp <= 0) log.push({ text: '攻击方被击坠！' })

  return {
    log,
    attackerHp: nextAttacker.hp,
    defenderHp: nextDefender.hp,
    attackerEn: nextAttacker.en,
    defenderEn: nextDefender.en,
    attackerMorale: nextAttacker.morale,
    defenderMorale: nextDefender.morale,
    attackerAmmo: nextAttacker.ammo,
    defenderAmmo: nextDefender.ammo,
    attackHit: attack.hit && attack.damage > 0,
    attackDamage: attack.damage,
    counterHit,
    counterDamage,
    defenderDestroyed: nextDefender.hp <= 0,
    attackerDestroyed: nextAttacker.hp <= 0,
  }
}

export function monteCarlo(
  attacker: SideConfig,
  defender: SideConfig,
  edge: EdgeCaseConfig,
  rng: Rng,
  trials = 1000,
): MonteCarloResult {
  let hits = 0
  let kills = 0
  let totalDamage = 0
  let hitDamage = 0
  let crits = 0
  let cuts = 0
  let shields = 0
  let bunshins = 0
  const histogram = new Map<number, number>()

  for (let i = 0; i < trials; i += 1) {
    const log: SimEvent[] = []
    const result = resolveOneAttack(attacker, defender, edge, rng, log, '攻击')
    if (result.bunshin) bunshins += 1
    if (result.cut) cuts += 1
    if (result.shield) shields += 1
    if (result.crit) crits += 1
    if (result.hit && !result.cut && !result.bunshin) hits += 1
    totalDamage += result.damage
    if (result.damage > 0) hitDamage += result.damage
    if (result.defender.hp <= 0) kills += 1
    histogram.set(result.damage, (histogram.get(result.damage) ?? 0) + 1)
  }

  return {
    trials,
    hitRate: hits / trials,
    killRate: kills / trials,
    averageDamage: totalDamage / trials,
    averageDamageOnHit: hits > 0 ? hitDamage / hits : 0,
    critRate: crits / trials,
    cutRate: cuts / trials,
    shieldRate: shields / trials,
    bunshinRate: bunshins / trials,
    damageHistogram: [...histogram.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([damage, count]) => ({ damage, count })),
  }
}

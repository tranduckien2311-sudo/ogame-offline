import { DEFENSES, RACE_DEFENSE_DOCTRINES, SHIPS } from '../data/coreCatalog';
import type {
  CombatResult,
  CombatRoundSummary,
  CombatSideInput,
  CombatUnitId,
  DefenseId,
  LifeformRace,
  Resources,
  ShipId,
  UnitMap,
} from '../types/game';

interface CombatUnitInstance {
  id: CombatUnitId;
  isDefense: boolean;
  attack: number;
  maxShield: number;
  shield: number;
  maxHull: number;
  hull: number;
  exploded: boolean;
}

export interface CombatSimulationOptions {
  attackerAttackBonus?: number;
  defenderAttackBonus?: number;
  attackerAttackBonusByOwner?: Record<string, number>;
  defenderAttackBonusByOwner?: Record<string, number>;
  defenderDefenseHullBonus?: number;
  defenderDefenseShieldBonus?: number;
  defenseRepairRate?: number;
  defenderRace?: LifeformRace;
}

const MAX_ROUNDS = 6;
const MAX_RAPID_FIRE_CHAIN = 5000;

function isDefenseId(id: CombatUnitId): id is DefenseId {
  return id in DEFENSES;
}

function getUnitCost(id: CombatUnitId): Resources {
  return isDefenseId(id) ? DEFENSES[id].cost : SHIPS[id].cost;
}

function getUnitStats(id: CombatUnitId): { hull: number; shield: number; attack: number } {
  return isDefenseId(id) ? DEFENSES[id] : SHIPS[id];
}

function expandSides(
  sides: CombatSideInput[],
  mods?: {
    attackBonus?: number;
    attackBonusByOwner?: Record<string, number>;
    defenseHullBonus?: number;
    defenseShieldBonus?: number;
    defenseRace?: LifeformRace;
  },
): {
  instances: CombatUnitInstance[];
  initialCounts: UnitMap;
} {
  const instances: CombatUnitInstance[] = [];
  const initialCounts: UnitMap = {};
  const defenseDoctrine = mods?.defenseRace ? RACE_DEFENSE_DOCTRINES[mods.defenseRace] : undefined;

  for (const side of sides) {
    const ownerAttackBonus = mods?.attackBonusByOwner?.[side.ownerId] ?? 0;
    const totalAttackBonus = Math.max(0, (mods?.attackBonus ?? 0) + ownerAttackBonus);
    const weaponMult = (1 + 0.1 * Math.max(0, side.tech.weapons)) * (1 + totalAttackBonus);
    const shieldMult = 1 + 0.1 * Math.max(0, side.tech.shielding);
    const armourMult = 1 + 0.1 * Math.max(0, side.tech.armour);
    const defHullMult = 1 + Math.max(0, mods?.defenseHullBonus ?? 0);
    const defShieldMult = 1 + Math.max(0, mods?.defenseShieldBonus ?? 0);

    for (const [rawId, rawCount] of Object.entries(side.units) as [
      CombatUnitId,
      number | undefined,
    ][]) {
      const count = Math.floor(rawCount ?? 0);
      if (count <= 0) continue;

      const defense = isDefenseId(rawId);
      const base = getUnitStats(rawId);
      const doctrineHull = defense ? (defenseDoctrine?.hullMult ?? 1) : 1;
      const doctrineShield = defense ? (defenseDoctrine?.shieldMult ?? 1) : 1;
      const doctrineAttack = defense ? (defenseDoctrine?.attackMult ?? 1) : 1;
      const maxHull = base.hull * doctrineHull * armourMult * (defense ? defHullMult : 1);
      const maxShield = base.shield * doctrineShield * shieldMult * (defense ? defShieldMult : 1);
      const attack = base.attack * doctrineAttack * weaponMult;

      initialCounts[rawId] = (initialCounts[rawId] ?? 0) + count;

      for (let i = 0; i < count; i++) {
        instances.push({
          id: rawId,
          isDefense: defense,
          attack,
          maxShield,
          shield: maxShield,
          maxHull,
          hull: maxHull,
          exploded: false,
        });
      }
    }
  }

  return { instances, initialCounts };
}

function aggregateUnits(units: CombatUnitInstance[]): UnitMap {
  const map: UnitMap = {};
  for (const u of units) {
    map[u.id] = (map[u.id] ?? 0) + 1;
  }
  return map;
}

function fireVolley(
  shooters: CombatUnitInstance[],
  targets: CombatUnitInstance[],
  rng: () => number,
): { shots: number; damage: number; absorbed: number } {
  let shots = 0;
  let totalDamage = 0;
  let totalAbsorbed = 0;
  const targetCount = targets.length;

  if (targetCount === 0) {
    return { shots: 0, damage: 0, absorbed: 0 };
  }

  for (let i = 0; i < shooters.length; i++) {
    const shooter = shooters[i];
    if (shooter.attack <= 0) continue;

    const rapidFireTable = shooter.isDefense
      ? DEFENSES[shooter.id as DefenseId].rapidFire
      : SHIPS[shooter.id as ShipId].rapidFire;
    let chain = 0;

    while (true) {
      const targetIdx = Math.min(targetCount - 1, Math.max(0, Math.floor(rng() * targetCount)));
      const target = targets[targetIdx];

      shots++;
      const dmg = shooter.attack;
      totalDamage += dmg;

      // Shield bounce rule: if target shield is active and shot damage < 1% of target max shield, shot bounces
      if (target.shield > 0 && dmg < target.maxShield * 0.01) {
        totalAbsorbed += dmg;
      } else if (dmg <= target.shield) {
        target.shield -= dmg;
        totalAbsorbed += dmg;
      } else {
        const remainingDamage = dmg - target.shield;
        totalAbsorbed += target.shield;
        target.shield = 0;

        if (target.hull > 0) {
          target.hull = Math.max(0, target.hull - remainingDamage);
          if (target.hull <= 0) {
            target.exploded = true;
          } else if (!target.exploded && target.hull < target.maxHull * 0.7) {
            const explodeProb = 1 - target.hull / target.maxHull;
            if (rng() < explodeProb) {
              target.exploded = true;
            }
          }
        }
      }

      // Rapid fire check: chance (rf - 1) / rf to fire again
      const rf = rapidFireTable?.[target.id];
      if (rf && rf > 1 && chain < MAX_RAPID_FIRE_CHAIN) {
        const rfChance = (rf - 1) / rf;
        if (rng() < rfChance) {
          chain++;
          continue;
        }
      }
      break;
    }
  }

  return { shots, damage: totalDamage, absorbed: totalAbsorbed };
}

function getBaseShipCargo(units: UnitMap): number {
  let cargo = 0;
  for (const [id, count] of Object.entries(units) as [CombatUnitId, number | undefined][]) {
    if (!count || count <= 0 || isDefenseId(id)) continue;
    cargo += SHIPS[id].cargo * count;
  }
  return cargo;
}

function computeLoot(defenderResources: Resources, capacity: number): Resources {
  const cap = Math.max(0, Math.floor(capacity));
  if (cap <= 0) {
    return { metal: 0, crystal: 0, deuterium: 0 };
  }

  const availM = Math.floor(Math.max(0, defenderResources.metal) * 0.5);
  const availC = Math.floor(Math.max(0, defenderResources.crystal) * 0.5);
  const availD = Math.floor(Math.max(0, defenderResources.deuterium) * 0.5);

  // Classic OGame 3-step loot distribution
  const third = Math.floor(cap / 3);
  let metal = Math.min(availM, third);
  let crystal = Math.min(availC, third);
  let deuterium = Math.min(availD, third);
  let remaining = cap - (metal + crystal + deuterium);

  if (remaining > 0) {
    const addM = Math.min(availM - metal, Math.floor(remaining / 2));
    metal += addM;
    remaining -= addM;

    const addC = Math.min(availC - crystal, remaining);
    crystal += addC;
    remaining -= addC;
  }

  if (remaining > 0) {
    const addM = Math.min(availM - metal, remaining);
    metal += addM;
    remaining -= addM;

    const addC = Math.min(availC - crystal, remaining);
    crystal += addC;
    remaining -= addC;

    const addD = Math.min(availD - deuterium, remaining);
    deuterium += addD;
  }

  return { metal, crystal, deuterium };
}

export function simulateCombat(
  attackers: CombatSideInput[],
  defenders: CombatSideInput[],
  defenderResources: Resources,
  attackerCargoCapacity: number,
  debrisFactor = 0.5,
  rng: () => number = Math.random,
  options?: CombatSimulationOptions,
): CombatResult {
  const expandedAtk = expandSides(attackers, {
    attackBonus: options?.attackerAttackBonus,
    attackBonusByOwner: options?.attackerAttackBonusByOwner,
  });
  const expandedDef = expandSides(defenders, {
    attackBonus: options?.defenderAttackBonus,
    attackBonusByOwner: options?.defenderAttackBonusByOwner,
    defenseHullBonus: options?.defenderDefenseHullBonus,
    defenseShieldBonus: options?.defenderDefenseShieldBonus,
    defenseRace: options?.defenderRace,
  });

  let attackerUnits = expandedAtk.instances;
  let defenderUnits = expandedDef.instances;

  const rounds: CombatRoundSummary[] = [];

  for (let round = 1; round <= MAX_ROUNDS; round++) {
    if (attackerUnits.length === 0 || defenderUnits.length === 0) {
      break;
    }

    // Regenerate shields at the start of every round
    for (const u of attackerUnits) {
      u.shield = u.maxShield;
    }
    for (const u of defenderUnits) {
      u.shield = u.maxShield;
    }

    // Simultaneous volleys
    const atkVolley = fireVolley(attackerUnits, defenderUnits, rng);
    const defVolley = fireVolley(defenderUnits, attackerUnits, rng);

    // Remove exploded units at end of round
    attackerUnits = attackerUnits.filter((u) => !u.exploded);
    defenderUnits = defenderUnits.filter((u) => !u.exploded);

    rounds.push({
      round,
      attackerShots: atkVolley.shots,
      attackerDamage: Math.round(atkVolley.damage),
      defenderAbsorbed: Math.round(atkVolley.absorbed),
      defenderShots: defVolley.shots,
      defenderDamage: Math.round(defVolley.damage),
      attackerAbsorbed: Math.round(defVolley.absorbed),
      attackerRemaining: aggregateUnits(attackerUnits),
      defenderRemaining: aggregateUnits(defenderUnits),
    });

    if (attackerUnits.length === 0 || defenderUnits.length === 0) {
      break;
    }
  }

  const attackerRemaining = aggregateUnits(attackerUnits);
  const defenderCombatRemaining = aggregateUnits(defenderUnits);
  const defenderRemaining: UnitMap = { ...defenderCombatRemaining };

  const attackerLosses: Resources = { metal: 0, crystal: 0, deuterium: 0 };
  const defenderLosses: Resources = { metal: 0, crystal: 0, deuterium: 0 };
  let debrisMetal = 0;
  let debrisCrystal = 0;
  const safeDebrisFactor = Math.max(0, debrisFactor);

  // Calculate attacker losses and ship debris
  for (const [id, initialCount] of Object.entries(expandedAtk.initialCounts) as [
    CombatUnitId,
    number | undefined,
  ][]) {
    if (!initialCount || initialCount <= 0) continue;
    const survived = attackerRemaining[id] ?? 0;
    const lost = Math.max(0, initialCount - survived);
    if (lost <= 0) continue;

    const cost = getUnitCost(id);
    attackerLosses.metal += cost.metal * lost;
    attackerLosses.crystal += cost.crystal * lost;
    attackerLosses.deuterium += cost.deuterium * lost;

    if (!isDefenseId(id)) {
      debrisMetal += cost.metal * lost * safeDebrisFactor;
      debrisCrystal += cost.crystal * lost * safeDebrisFactor;
    }
  }

  // Calculate defender losses, ship debris, and 70% defense repair (defenses never add to debris)
  for (const [id, initialCount] of Object.entries(expandedDef.initialCounts) as [
    CombatUnitId,
    number | undefined,
  ][]) {
    if (!initialCount || initialCount <= 0) continue;
    const survived = defenderCombatRemaining[id] ?? 0;
    const lost = Math.max(0, initialCount - survived);
    if (lost <= 0) continue;

    const cost = getUnitCost(id);
    defenderLosses.metal += cost.metal * lost;
    defenderLosses.crystal += cost.crystal * lost;
    defenderLosses.deuterium += cost.deuterium * lost;

    if (isDefenseId(id)) {
      const repairRate = Math.min(0.95, Math.max(0, options?.defenseRepairRate ?? 0.7));
      let repaired = 0;
      if (lost <= 10000) {
        for (let i = 0; i < lost; i++) {
          if (rng() < repairRate) repaired++;
        }
      } else {
        const low = Math.max(0, repairRate - 0.05);
        repaired = Math.round(lost * (low + rng() * 0.1));
      }
      if (repaired > 0) {
        defenderRemaining[id] = (defenderRemaining[id] ?? 0) + repaired;
      }
    } else {
      debrisMetal += cost.metal * lost * safeDebrisFactor;
      debrisCrystal += cost.crystal * lost * safeDebrisFactor;
    }
  }

  const debrisCreated = {
    metal: Math.floor(debrisMetal),
    crystal: Math.floor(debrisCrystal),
  };

  const totalDebris = debrisCreated.metal + debrisCreated.crystal;
  const moonChance = Math.min(20, Math.floor(totalDebris / 100000));
  const moonCreated = moonChance > 0 && rng() * 100 < moonChance;

  let winner: 'attacker' | 'defender' | 'draw';
  if (defenderUnits.length === 0 && attackerUnits.length > 0) {
    winner = 'attacker';
  } else if (attackerUnits.length === 0 && defenderUnits.length > 0) {
    winner = 'defender';
  } else {
    winner = 'draw';
  }

  // Scale surviving cargo capacity proportionally from provided attackerCargoCapacity
  let loot: Resources = { metal: 0, crystal: 0, deuterium: 0 };
  if (winner === 'attacker') {
    const initialBaseCargo = getBaseShipCargo(expandedAtk.initialCounts);
    const survivingBaseCargo = getBaseShipCargo(attackerRemaining);
    const survivingCargoCapacity =
      initialBaseCargo > 0
        ? Math.floor(Math.max(0, attackerCargoCapacity) * (survivingBaseCargo / initialBaseCargo))
        : 0;
    loot = computeLoot(defenderResources, survivingCargoCapacity);
  }

  return {
    winner,
    rounds,
    attackerLosses,
    defenderLosses,
    attackerRemaining,
    defenderRemaining,
    debrisCreated,
    loot,
    moonChance,
    moonCreated,
  };
}

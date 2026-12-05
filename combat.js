// Shared authoritative combat rules for real matches and bot simulation.
function getCritChance(elapsedSeconds, timeLimitSeconds = 20) {
  const elapsed = Math.max(0, Number(elapsedSeconds) || 0);
  const timeLimit = Math.max(1, Number(timeLimitSeconds) || 20);
  // Once the visible answer timer reaches zero, crit is always exactly 0%.
  if (elapsed >= timeLimit) return 0;
  return Math.max(0, 100 - Math.floor(elapsed) * 5);
}

function applyAreaAttack(teams, attackerTeamId, reward, isCrit = false) {
  const attacker = teams.find(team => team.id === attackerTeamId);
  if (!attacker || attacker.hp <= 0 || !reward || !Number.isFinite(Number(reward.damage))) {
    return { damagePerTarget: 0, totalDamage: 0, targets: [] };
  }

  const damagePerTarget = Math.round(Number(reward.damage) * (isCrit ? 1.5 : 1));
  const targets = [];
  let totalDamage = 0;

  for (const target of teams) {
    if (target.id === attackerTeamId || target.hp <= 0) continue;
    const hpBefore = target.hp;
    target.hp = Math.max(0, target.hp - damagePerTarget);
    const damage = hpBefore - target.hp;
    totalDamage += damage;
    targets.push({
      teamId: target.id,
      teamName: target.name,
      damage,
      hpBefore,
      hpAfter: target.hp,
      sunk: target.hp <= 0
    });
  }

  attacker.totalDamage = (attacker.totalDamage || 0) + totalDamage;
  return { damagePerTarget, totalDamage, targets };
}

module.exports = { getCritChance, applyAreaAttack };

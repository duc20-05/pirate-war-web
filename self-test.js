const assert = require('node:assert/strict');
const { QUESTIONS } = require('./questions');
const { WEAPONS, makeSharedRewardDeck } = require('./game-data');
const { getCritChance, applyAreaAttack } = require('./combat');

assert.equal(QUESTIONS.length, 20, 'Question bank must have exactly 20 questions');
assert.deepEqual(QUESTIONS.map(q => q.id), Array.from({ length: 20 }, (_, i) => i + 1), 'Question IDs must be 1–20');
assert(QUESTIONS.every(q => q.options.length === 4 && q.answer >= 0 && q.answer <= 3), 'Every question must have four options and a valid answer');
assert.deepEqual(WEAPONS.map(w => [w.id, w.damage]), [
  ['molotov', 400], ['cannon', 500], ['bomb', 550], ['firework', 450], ['torpedo', 700],
  ['bow', 300], ['gun', 350], ['bazooka', 650], ['flamethrower', 550]
], 'Weapon damage must match the rules supplied by the user');
for (let run = 0; run < 20; run++) {
  const deck = makeSharedRewardDeck();
  const rewards = Object.values(deck);
  assert.equal(rewards.length, 20, 'Reward map must have 20 question IDs');
  assert.equal(rewards.filter(x => x.id === 'heal200').length, 1, '+200 heal must appear exactly once');
  assert.equal(rewards.filter(x => x.id === 'heal500').length, 1, '+500 heal must appear exactly once');
  for (const weapon of WEAPONS) assert.equal(rewards.filter(x => x.id === weapon.id).length, 2, `${weapon.name} must appear exactly twice`);
}

assert.equal(getCritChance(0, 20), 100);
assert.equal(getCritChance(1.1, 20), 95);
assert.equal(getCritChance(19.9, 20), 5);
assert.equal(getCritChance(20, 20), 0, 'Crit must be 0 as soon as timer expires');
assert.equal(getCritChance(45, 20), 0, 'Crit stays 0 while player waits after timeout');
assert.equal(getCritChance(15, 15), 0, 'Crit must be 0 at the selected timer boundary');

const fleet = [
  { id: 'red', name: 'Red', hp: 20000, maxHp: 20000, totalDamage: 0 },
  { id: 'gold', name: 'Gold', hp: 20000, maxHp: 20000, totalDamage: 0 },
  { id: 'pink', name: 'Pink', hp: 20000, maxHp: 20000, totalDamage: 0 }
];
const areaHit = applyAreaAttack(fleet, 'red', { id: 'molotov', damage: 400 }, false);
assert.equal(areaHit.targets.length, 2, 'One correct weapon answer must hit both enemy ships');
assert.deepEqual(areaHit.targets.map(t => t.damage), [400, 400]);
assert.equal(fleet[0].totalDamage, 800, "Attacking team damage total sums actual damage to both targets");
assert.equal(fleet[1].hp, 19600);
assert.equal(fleet[2].hp, 19600);

const critHit = applyAreaAttack(fleet, 'red', { id: 'torpedo', damage: 700 }, true);
assert.deepEqual(critHit.targets.map(t => t.damage), [1050, 1050], 'Crit damage is 1.5x for each enemy ship');

fleet[1].hp = 0;
const oneLeft = applyAreaAttack(fleet, 'red', { id: 'bomb', damage: 550 }, false);
assert.equal(oneLeft.targets.length, 1, 'A sunk enemy is skipped; the remaining enemy is still hit');
assert.equal(oneLeft.targets[0].teamId, 'pink');

fleet[0].hp = 0;
const sunkAttacker = applyAreaAttack(fleet, 'red', { id: 'bomb', damage: 550 }, false);
assert.equal(sunkAttacker.targets.length, 0, 'A sunk attacker cannot fire');

console.log('PIRATE WAR self-test passed: 20 questions, shared rewards, timeout/crit, area damage and sunk-ship rules are valid.');

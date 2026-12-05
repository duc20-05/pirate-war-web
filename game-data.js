const WEAPONS = [
  { id: 'molotov', name: 'Bom xăng', icon: '🧨', damage: 400 },
  { id: 'cannon', name: 'Đại bác', icon: '💣', damage: 500 },
  { id: 'bomb', name: 'Bom', icon: '💥', damage: 550 },
  { id: 'firework', name: 'Pháo nổ', icon: '🎆', damage: 450 },
  { id: 'torpedo', name: 'Ngư lôi', icon: '🚀', damage: 700 },
  { id: 'bow', name: 'Bắn cung', icon: '🏹', damage: 300 },
  { id: 'gun', name: 'Bắn súng', icon: '🔫', damage: 350 },
  { id: 'bazooka', name: 'Súng bazooka', icon: '🚀', damage: 650 },
  { id: 'flamethrower', name: 'Phun lửa', icon: '🔥', damage: 550 }
];

function shuffle(items) {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function makeSharedRewardDeck(questionIds = Array.from({ length: 20 }, (_, i) => i + 1)) {
  // 18 rewards: each of the 9 weapon types appears exactly twice.
  // Two unique healing rewards: +200 HP and +500 HP. Shuffle once and bind by question ID,
  // so every player receives the same reward for the same question even when their order differs.
  const attacks = WEAPONS.flatMap(w => [structuredClone(w), structuredClone(w)]);
  const rewards = shuffle([...attacks, { id: 'heal200', name: 'Hồi 200 máu', icon: '💚', heal: 200 }, { id: 'heal500', name: 'Hồi 500 máu', icon: '💚', heal: 500 }]);
  return Object.fromEntries(questionIds.map((questionId, index) => [questionId, rewards[index]]));
}

module.exports = { WEAPONS, shuffle, makeSharedRewardDeck };

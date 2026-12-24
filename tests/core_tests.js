'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');

// Load all core modules in order (same order as index.html)
const coreDir = path.join(__dirname, '..', 'js', 'core');
require(path.join(coreDir, 'rng.js'));
require(path.join(coreDir, 'types.js'));
require(path.join(coreDir, 'gameData.js'));
require(path.join(coreDir, 'worldMap.js'));
require(path.join(coreDir, 'economy.js'));
require(path.join(coreDir, 'combat.js'));
require(path.join(coreDir, 'aiController.js'));
require(path.join(coreDir, 'gameEngine.js'));
require(path.join(coreDir, 'serialization.js'));

const General = globalThis.General;

// 1. Test fair equal start on deterministic seed
const cfg = General.createGameConfig({
  playerNationName: 'TestRepublic',
  nationCount: 6,
  difficulty: General.Difficulty.Classic,
  seed: 421337,
  mapWidth: 40,
  mapHeight: 26,
});

const engine = new General.GameEngine(cfg);
assert.equal(engine.nations().length, 6);
const expectedLand = engine.nations()[0].land;
assert.ok(expectedLand > 10, `expectedLand should be > 10, got ${expectedLand}`);
for (const n of engine.nations()) {
  assert.equal(n.alive, true);
  assert.equal(n.land, expectedLand);
  assert.equal(General.nationAliveGeneralCount(n), 1);
}

// 2. Test science allocation normalization always sums to 100
engine.setScienceAllocation(0, 2, 60);
const sum = engine.playerNation().science.allocation.reduce((a, b) => a + b, 0);
assert.equal(sum, 100);

// 3. Test custom general hiring
const moneyBefore = engine.playerNation().money;
const hireRes = engine.hireCustomGeneral(0, {
  name: 'Alex Mercer',
  age: 22,
  skill: 50,
  speed: 55,
  intelligence: 50,
});
assert.equal(hireRes.ok, true);
assert.ok(engine.playerNation().money < moneyBefore);
assert.equal(General.nationAliveGeneralCount(engine.playerNation()), 2);

// 4. Test grain economy cycle over multiple turns (harvest doubling!)
engine.playerNation().plan.grainToSow = 500;
engine.playerNation().plan.grainDeltaMarket = 0;
engine.advanceTurn();
assert.equal(engine.turn(), 2);
assert.equal(engine.playerNation().grainSownLastTurn, 500);
engine.advanceTurn();
assert.equal(engine.turn(), 3);
assert.ok(engine.playerNation().lastHarvest >= 800, `lastHarvest=${engine.playerNation().lastHarvest}`);

// 5. Run 25 simulated turns and verify invariants (map cell counts match nation.land)
for (let i = 0; i < 25 && engine.status() === General.GameStatus.Running; i++) {
  engine.advanceTurn();
  for (const n of engine.nations()) {
    const mapCells = engine.map().countCells(n.id);
    assert.equal(mapCells, n.land, `Nation ${n.name} land mismatch`);
    if (!n.alive) assert.equal(n.land, 0);
  }
}

// 6. Test Save / Load round-trip
const savedJson = General.Serialization.toJsonString(engine);
const loaded = new General.GameEngine();
const loadRes = General.Serialization.fromJsonString(loaded, savedJson);
assert.equal(loadRes.ok, true);
assert.equal(loaded.turn(), engine.turn());
assert.equal(loaded.nations().length, engine.nations().length);
assert.equal(loaded.playerNation().land, engine.playerNation().land);
assert.deepEqual(loaded.map().rawCells(), engine.map().rawCells());

// 7. Test hidden god mode actions on a fresh campaign
const godEngine = new General.GameEngine(cfg);
godEngine.setGodModeEnabled(true);
godEngine.godSetInvincible(true);
const cashBefore = godEngine.playerNation().money;
godEngine.godAddResources(50000.0, 5000, 1000, 1000, 200);
assert.equal(godEngine.playerNation().money, cashBefore + 50000.0);
godEngine.godSpawnLegendGeneral();
assert.ok(
  godEngine.playerNation().generals.some((g) => g.skill === 99 && g.speed === 99 && g.intelligence === 99),
  'Legend general should exist'
);
const agBefore = godEngine.playerNation().science.level[General.ScienceTrack.Agriculture];
godEngine.godBoostScience(3);
assert.equal(godEngine.playerNation().science.level[General.ScienceTrack.Agriculture], agBefore + 3);

// Attack a neighbor with invincibility active -> must win with 0 losses
const nbrs = godEngine.map().neighborsOf(godEngine.playerNationId());
assert.ok(nbrs.length > 0);
const lead = godEngine.playerNation().generals[godEngine.playerNation().generals.length - 1];
lead.order.type = General.GeneralOrderType.Attack;
lead.order.targetNationId = nbrs[0];
lead.order.assignedSoldiers = 100;
const armyBefore = godEngine.playerNation().soldiers;
godEngine.advanceTurn();
assert.ok(godEngine.playerNation().soldiers >= armyBefore);
assert.ok(godEngine.playerNation().totalBattlesWon >= 1);

godEngine.godAnnexAllRivals();
assert.equal(godEngine.aliveNationCount(), 1);
assert.equal(godEngine.status(), General.GameStatus.PlayerVictory);

// 8. Determinism check on same seed
const detA = new General.GameEngine(cfg);
const detB = new General.GameEngine(cfg);
assert.deepEqual(detA.map().rawCells(), detB.map().rawCells());
for (let i = 0; i < 5; i++) {
  detA.advanceTurn();
  detB.advanceTurn();
}
assert.deepEqual(detA.map().rawCells(), detB.map().rawCells());
assert.equal(detA.grainPrice(), detB.grainPrice());

console.log(
  `All JS core simulation tests passed! (Final turn=${engine.turn()}, alive nations=${engine.aliveNationCount()})`
);

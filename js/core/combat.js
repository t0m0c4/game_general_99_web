(function (root) {
  'use strict';
  const General = (root.General = root.General || {});

  function healthBonus(n) {
    const lvl = n.science.level[General.ScienceTrack.ArmyHealth];
    return 1.0 + (lvl - 1) * 0.11;
  }

  function findGeneral(n, genId) {
    for (let i = 0; i < n.generals.length; i++) {
      if (n.generals[i].id === genId && n.generals[i].alive) return n.generals[i];
    }
    return null;
  }

  function pickBestDefender(n) {
    let best = null;
    let bestScore = -1.0;
    for (let i = 0; i < n.generals.length; i++) {
      const g = n.generals[i];
      if (!g.alive) continue;
      if (g.order.type === General.GeneralOrderType.Attack) continue;
      const bonus = g.order.type === General.GeneralOrderType.Defend ? 1.15 : 0.85;
      const score = (g.skill * 1.2 + g.morale * 0.8) * bonus;
      if (score > bestScore) {
        bestScore = score;
        best = g;
      }
    }
    return best;
  }

  function committedAttackers(n) {
    let sum = 0;
    for (let i = 0; i < n.generals.length; i++) {
      const g = n.generals[i];
      if (g.alive && g.order.type === General.GeneralOrderType.Attack) {
        sum += Math.max(0, g.order.assignedSoldiers);
      }
    }
    return sum;
  }

  const Combat = {
    resolveAllBattles(nations, map, rng, turn, logs) {
      const results = [];
      const attacks = [];

      // Collect valid attacks
      for (let ni = 0; ni < nations.length; ni++) {
        const n = nations[ni];
        if (!n.alive) continue;
        const totalCommitted = committedAttackers(n);
        const scale =
          totalCommitted > n.soldiers && totalCommitted > 0
            ? n.soldiers / totalCommitted
            : 1.0;

        for (let gi = 0; gi < n.generals.length; gi++) {
          const g = n.generals[gi];
          if (!g.alive || g.order.type !== General.GeneralOrderType.Attack) continue;
          const targetId = g.order.targetNationId;
          if (targetId < 0 || targetId >= nations.length || targetId === n.id) continue;
          if (!nations[targetId].alive) continue;
          if (!map.areNeighbors(n.id, targetId)) continue;

          const force = Math.floor(g.order.assignedSoldiers * scale);
          if (force <= 0) continue;

          attacks.push({
            attackerId: n.id,
            defenderId: targetId,
            generalId: g.id,
            soldiers: force,
            initiative: g.speed + rng.int(0, 15),
          });
        }
      }

      // Higher speed general strikes first
      attacks.sort((a, b) => b.initiative - a.initiative);

      for (let ai = 0; ai < attacks.length; ai++) {
        const atk = attacks[ai];
        const attacker = nations[atk.attackerId];
        const defender = nations[atk.defenderId];
        if (!attacker.alive || !defender.alive) continue;
        if (!map.areNeighbors(attacker.id, defender.id)) continue;

        const atkGen = findGeneral(attacker, atk.generalId);
        if (!atkGen) continue;

        const atkSoldiers = Math.min(atk.soldiers, attacker.soldiers);
        if (atkSoldiers <= 0) continue;

        const defGen = pickBestDefender(defender);

        const outOnAttack = committedAttackers(defender);
        let defSoldiers = Math.max(0, defender.soldiers - Math.trunc(outOnAttack * 0.5));
        defSoldiers = Math.min(defSoldiers, defender.soldiers);

        const atkMorale = 0.55 + (atkGen.morale / 100.0) * 0.65;
        const atkSkill = 0.75 + (atkGen.skill / 100.0) * 0.80;
        const atkSpeed = 0.90 + (atkGen.speed / 100.0) * 0.25;
        const atkHealth = healthBonus(attacker);
        const atkPower = atkSoldiers * atkMorale * atkSkill * atkSpeed * atkHealth * rng.real(0.86, 1.15);

        const defMorale = defGen
          ? 0.55 + (defGen.morale / 100.0) * 0.65
          : 0.50 + (defender.nationalMorale / 100.0) * 0.40;
        const defSkill = defGen ? 0.75 + (defGen.skill / 100.0) * 0.78 : 0.72;
        const defHealth = healthBonus(defender);
        const defPower = Math.max(1.0, defSoldiers * defMorale * defSkill * defHealth * 1.12 * rng.real(0.86, 1.15));

        const militiaPower = Math.max(5.0, defender.land * 0.35);
        const totalDefPower = defPower + militiaPower;

        const br = {
          attackerNationId: attacker.id,
          defenderNationId: defender.id,
          attackerGeneralId: atkGen.id,
          attackerGeneralName: atkGen.name,
          defenderGeneralName: defGen ? defGen.name : 'Local Garrison',
          attackingSoldiers: atkSoldiers,
          defendingSoldiers: defSoldiers,
          attackerLosses: 0,
          defenderLosses: 0,
          attackerWon: false,
          landCaptured: 0,
          defenderEliminated: false,
          attackerGeneralDied: false,
          defenderGeneralDied: false,
        };

        const ratio = attacker.godInvincible
          ? 10.0
          : defender.godInvincible
            ? 0.05
            : atkPower / Math.max(1.0, totalDefPower);
        br.attackerWon = ratio >= 1.0;

        if (br.attackerWon) {
          const defLossFrac = General.clamp(0.32 + (ratio - 1.0) * 0.28, 0.30, 0.82);
          const atkLossFrac = attacker.godInvincible
            ? 0.0
            : General.clamp(0.30 / Math.max(0.7, ratio), 0.08, 0.48);
          br.defenderLosses = Math.min(defender.soldiers, General.roundHalfAway(defSoldiers * defLossFrac));
          br.attackerLosses = Math.min(attacker.soldiers, General.roundHalfAway(atkSoldiers * atkLossFrac));

          attacker.soldiers -= br.attackerLosses;
          defender.soldiers -= br.defenderLosses;

          // Higher Speed captures more territory!
          const speedFactor = 0.22 + (atkGen.speed / 100.0) * 0.42;
          const marginFactor = General.clamp(0.55 + (ratio - 1.0) * 0.40, 0.55, 1.35);
          const desiredLand = Math.max(
            2,
            General.roundHalfAway(
              Math.min(
                defender.land,
                Math.max(3.0, defender.land * 0.16 * speedFactor * marginFactor + atkGen.speed / 12.0)
              )
            )
          );

          br.landCaptured = map.transferBorderCells(attacker.id, defender.id, desiredLand, rng);
          attacker.land = map.countCells(attacker.id);
          defender.land = map.countCells(defender.id);

          if (defender.land + br.landCaptured > 0) {
            const share = General.clamp(br.landCaptured / (defender.land + br.landCaptured), 0.0, 1.0);
            const lootGrain = General.roundHalfAway(defender.grain * share * 0.35);
            const lootMoney = Math.max(0.0, defender.money) * share * 0.25;
            const capturedCitizens = General.roundHalfAway(defender.citizens * share * 0.45);
            defender.grain = Math.max(0, defender.grain - lootGrain);
            attacker.grain += lootGrain;
            defender.money -= lootMoney;
            attacker.money += lootMoney;
            defender.citizens = Math.max(0, defender.citizens - capturedCitizens);
            attacker.citizens += capturedCitizens;
          }

          atkGen.battlesWon++;
          atkGen.landConquered += br.landCaptured;
          atkGen.morale = General.clamp(atkGen.morale - 3.0, 15.0, 100.0);
          if (atkGen.intelligence >= 35 && rng.nextFloat() < atkGen.intelligence / 180.0) {
            atkGen.skill = Math.min(100, atkGen.skill + 1);
          }
          if (defGen) {
            defGen.battlesLost++;
            defGen.morale = General.clamp(defGen.morale - 14.0, 10.0, 100.0);
            if (rng.nextFloat() < 0.04) {
              defGen.alive = false;
              br.defenderGeneralDied = true;
            }
          }

          attacker.totalBattlesWon++;
          defender.totalBattlesLost++;
          attacker.nationalMorale = Math.min(100.0, attacker.nationalMorale + 2.5);
          defender.nationalMorale = Math.max(15.0, defender.nationalMorale - 5.0);

          if (defender.land <= 0) {
            defender.alive = false;
            defender.eliminatedTurn = turn;
            defender.soldiers = 0;
            defender.scientists = 0;
            defender.citizens = 0;
            br.defenderEliminated = true;
          }

          logs.push({
            turn,
            year: General.kStartingYear + turn,
            category: General.LogCategory.Battle,
            nationId: attacker.id,
            text: `${attacker.name} (Gen. ${atkGen.name}, ${atkSoldiers} troops) defeated ${defender.name} (${defSoldiers} troops) — captured ${br.landCaptured} land (losses: ${br.attackerLosses} vs ${br.defenderLosses}).`,
          });

          if (br.defenderEliminated) {
            logs.push({
              turn,
              year: General.kStartingYear + turn,
              category: General.LogCategory.Eliminated,
              nationId: defender.id,
              text: `${defender.name} has been conquered and eliminated by ${attacker.name}!`,
            });
          }
        } else {
          const atkLossFrac = General.clamp(0.32 + (1.0 / Math.max(0.25, ratio) - 1.0) * 0.22, 0.28, 0.78);
          const defLossFrac = defender.godInvincible
            ? 0.0
            : General.clamp(0.28 * ratio, 0.06, 0.44);
          br.attackerLosses = Math.min(attacker.soldiers, General.roundHalfAway(atkSoldiers * atkLossFrac));
          br.defenderLosses = Math.min(defender.soldiers, General.roundHalfAway(defSoldiers * defLossFrac));

          attacker.soldiers -= br.attackerLosses;
          defender.soldiers -= br.defenderLosses;

          atkGen.battlesLost++;
          atkGen.morale = General.clamp(atkGen.morale - 18.0, 10.0, 100.0);
          if (rng.nextFloat() < 0.045) {
            atkGen.alive = false;
            br.attackerGeneralDied = true;
          }
          if (defGen) {
            defGen.battlesWon++;
            defGen.morale = General.clamp(defGen.morale, 20.0, 100.0);
            if (defGen.intelligence >= 40 && rng.nextFloat() < defGen.intelligence / 200.0) {
              defGen.skill = Math.min(100, defGen.skill + 1);
            }
          }

          attacker.totalBattlesLost++;
          defender.totalBattlesWon++;
          attacker.nationalMorale = Math.max(15.0, attacker.nationalMorale - 4.0);
          defender.nationalMorale = Math.min(100.0, defender.nationalMorale + 3.0);

          logs.push({
            turn,
            year: General.kStartingYear + turn,
            category: General.LogCategory.Battle,
            nationId: attacker.id,
            text: `${attacker.name} (Gen. ${atkGen.name}, ${atkSoldiers} troops) was repelled by ${defender.name} (${defSoldiers} troops) — losses: ${br.attackerLosses} vs ${br.defenderLosses}.`,
          });
        }

        if (br.attackerGeneralDied) {
          logs.push({
            turn,
            year: General.kStartingYear + turn,
            category: General.LogCategory.General,
            nationId: attacker.id,
            text: `Gen. ${atkGen.name} of ${attacker.name} fell in battle!`,
          });
        }
        if (br.defenderGeneralDied && defGen) {
          logs.push({
            turn,
            year: General.kStartingYear + turn,
            category: General.LogCategory.General,
            nationId: defender.id,
            text: `Gen. ${defGen.name} of ${defender.name} fell defending the homeland!`,
          });
        }

        results.push(br);
      }

      return results;
    },
  };

  General.Combat = Combat;
})(typeof globalThis !== 'undefined' ? globalThis : window);

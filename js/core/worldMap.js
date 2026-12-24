(function (root) {
  'use strict';
  const General = (root.General = root.General || {});

  const DX = [1, -1, 0, 0];
  const DY = [0, 0, 1, -1];

  class WorldMap {
    constructor(width = 0, height = 0) {
      this._width = width;
      this._height = height;
      this._cells = new Array(width * height).fill(-1);
    }

    width() { return this._width; }
    height() { return this._height; }

    isValid(x, y) {
      return x >= 0 && y >= 0 && x < this._width && y < this._height;
    }

    cellOwner(x, y) {
      if (!this.isValid(x, y)) return -1;
      return this._cells[y * this._width + x];
    }

    setCellOwner(x, y, ownerId) {
      if (!this.isValid(x, y)) return;
      this._cells[y * this._width + x] = ownerId;
    }

    generate(width, height, nationCount, rng) {
      this._width = Math.max(16, width);
      this._height = Math.max(12, height);
      this._cells = new Array(this._width * this._height).fill(-1);

      // Generate organic super-continent using radial noise
      const cx = (this._width - 1) * 0.5;
      const cy = (this._height - 1) * 0.5;
      const rx = this._width * 0.45;
      const ry = this._height * 0.44;
      const p1 = rng.real(0.0, 6.28318);
      const p2 = rng.real(0.0, 6.28318);

      let landCells = [];
      for (let y = 1; y < this._height - 1; y++) {
        for (let x = 1; x < this._width - 1; x++) {
          const dx = (x - cx) / rx;
          const dy = (y - cy) / ry;
          const dist = Math.sqrt(dx * dx + dy * dy);
          const angle = Math.atan2(dy, dx);
          const wobble = 0.08 * Math.sin(angle * 3.0 + p1) + 0.06 * Math.cos(angle * 5.0 + p2);
          if (dist <= 0.98 + wobble) {
            landCells.push({ x, y });
          }
        }
      }

      const minCellsNeeded = nationCount * 24;
      if (landCells.length < minCellsNeeded) {
        landCells = [];
        for (let y = 1; y < this._height - 1; y++) {
          for (let x = 1; x < this._width - 1; x++) {
            landCells.push({ x, y });
          }
        }
      }

      const cellsPerNation = Math.floor(landCells.length / nationCount);
      const targetTotal = cellsPerNation * nationCount;

      // Seed points using farthest-point sampling
      const seeds = [landCells[rng.int(0, landCells.length - 1)]];
      while (seeds.length < nationCount) {
        let bestScore = -1.0;
        let bestPoint = landCells[0];
        for (let attempt = 0; attempt < 180; attempt++) {
          const candidate = landCells[rng.int(0, landCells.length - 1)];
          let minDistSq = 1e18;
          for (let i = 0; i < seeds.length; i++) {
            const dx = candidate.x - seeds[i].x;
            const dy = candidate.y - seeds[i].y;
            const d2 = dx * dx + dy * dy;
            if (d2 < minDistSq) minDistSq = d2;
          }
          if (minDistSq > bestScore) {
            bestScore = minDistSq;
            bestPoint = candidate;
          }
        }
        seeds.push(bestPoint);
      }

      const isLand = new Uint8Array(this._width * this._height);
      for (let i = 0; i < landCells.length; i++) {
        isLand[landCells[i].y * this._width + landCells[i].x] = 1;
      }

      const frontiers = Array.from({ length: nationCount }, () => []);
      const owned = new Array(nationCount).fill(0);
      for (let i = 0; i < nationCount; i++) {
        const s = seeds[i];
        this.setCellOwner(s.x, s.y, i);
        owned[i] = 1;
        frontiers[i].push(s);
      }

      let totalAssigned = nationCount;
      let stagnantRounds = 0;
      const order = Array.from({ length: nationCount }, (_, i) => i);

      while (totalAssigned < targetTotal && stagnantRounds < 6) {
        let progressed = false;
        rng.shuffle(order);

        for (let oi = 0; oi < order.length; oi++) {
          const nid = order[oi];
          if (owned[nid] >= cellsPerNation) continue;
          let placed = false;
          while (frontiers[nid].length > 0 && !placed) {
            const idx = rng.int(0, frontiers[nid].length - 1);
            const p = frontiers[nid][idx];
            const openAdj = [];
            for (let d = 0; d < 4; d++) {
              const nx = p.x + DX[d];
              const ny = p.y + DY[d];
              if (this.isValid(nx, ny) && isLand[ny * this._width + nx] && this.cellOwner(nx, ny) === -1) {
                openAdj.push({ x: nx, y: ny });
              }
            }
            if (openAdj.length === 0) {
              frontiers[nid].splice(idx, 1);
              continue;
            }
            const pick = openAdj[rng.int(0, openAdj.length - 1)];
            this.setCellOwner(pick.x, pick.y, nid);
            frontiers[nid].push(pick);
            owned[nid]++;
            totalAssigned++;
            progressed = true;
            placed = true;
          }
        }

        if (!progressed) {
          for (let nid = 0; nid < nationCount; nid++) {
            if (owned[nid] >= cellsPerNation) continue;
            const centroid = this.nationCentroid(nid);
            let bestD = 1e18;
            let bestCell = null;
            for (let i = 0; i < landCells.length; i++) {
              const p = landCells[i];
              if (this.cellOwner(p.x, p.y) !== -1) continue;
              const dx = p.x - centroid.x;
              const dy = p.y - centroid.y;
              const d = dx * dx + dy * dy;
              if (d < bestD) {
                bestD = d;
                bestCell = p;
              }
            }
            if (bestCell) {
              this.setCellOwner(bestCell.x, bestCell.y, nid);
              frontiers[nid].push(bestCell);
              owned[nid]++;
              totalAssigned++;
              progressed = true;
            }
          }
          if (!progressed) break;
          stagnantRounds++;
        } else {
          stagnantRounds = 0;
        }
      }

      // Ensure exact equal starting counts by trimming any excess above minCount
      const counts = this.nationLandCounts(nationCount);
      let minCount = cellsPerNation;
      for (let i = 0; i < counts.length; i++) {
        if (counts[i] < minCount) minCount = counts[i];
      }

      for (let nid = 0; nid < nationCount; nid++) {
        let excess = this.countCells(nid) - minCount;
        while (excess > 0) {
          let trimmed = false;
          for (let y = 0; y < this._height && excess > 0; y++) {
            for (let x = 0; x < this._width && excess > 0; x++) {
              if (this.cellOwner(x, y) !== nid) continue;
              let sameNeighbors = 0;
              for (let d = 0; d < 4; d++) {
                if (this.cellOwner(x + DX[d], y + DY[d]) === nid) sameNeighbors++;
              }
              if (sameNeighbors <= 2) {
                this.setCellOwner(x, y, -1);
                excess--;
                trimmed = true;
              }
            }
          }
          if (!trimmed) break;
        }
      }
    }

    nationLandCounts(nationCount) {
      const counts = new Array(nationCount).fill(0);
      for (let i = 0; i < this._cells.length; i++) {
        const owner = this._cells[i];
        if (owner >= 0 && owner < nationCount) {
          counts[owner]++;
        }
      }
      return counts;
    }

    countCells(nationId) {
      let c = 0;
      for (let i = 0; i < this._cells.length; i++) {
        if (this._cells[i] === nationId) c++;
      }
      return c;
    }

    areNeighbors(nationA, nationB) {
      if (nationA === nationB || nationA < 0 || nationB < 0) return false;
      for (let y = 0; y < this._height; y++) {
        for (let x = 0; x < this._width; x++) {
          if (this.cellOwner(x, y) !== nationA) continue;
          if (x + 1 < this._width && this.cellOwner(x + 1, y) === nationB) return true;
          if (x - 1 >= 0 && this.cellOwner(x - 1, y) === nationB) return true;
          if (y + 1 < this._height && this.cellOwner(x, y + 1) === nationB) return true;
          if (y - 1 >= 0 && this.cellOwner(x, y - 1) === nationB) return true;
        }
      }
      return false;
    }

    neighborsOf(nationId) {
      const result = new Set();
      for (let y = 0; y < this._height; y++) {
        for (let x = 0; x < this._width; x++) {
          if (this.cellOwner(x, y) !== nationId) continue;
          for (let d = 0; d < 4; d++) {
            const other = this.cellOwner(x + DX[d], y + DY[d]);
            if (other >= 0 && other !== nationId) {
              result.add(other);
            }
          }
        }
      }
      return Array.from(result).sort((a, b) => a - b);
    }

    nationCentroid(nationId) {
      let sx = 0.0;
      let sy = 0.0;
      let count = 0;
      for (let y = 0; y < this._height; y++) {
        for (let x = 0; x < this._width; x++) {
          if (this.cellOwner(x, y) === nationId) {
            sx += x + 0.5;
            sy += y + 0.5;
            count++;
          }
        }
      }
      if (count === 0) return { x: this._width * 0.5, y: this._height * 0.5 };
      return { x: sx / count, y: sy / count };
    }

    transferBorderCells(winnerId, loserId, amount, rng) {
      if (amount <= 0 || winnerId < 0 || loserId < 0 || winnerId === loserId) return 0;

      let moved = 0;
      const winnerCenter = this.nationCentroid(winnerId);

      while (moved < amount) {
        const border = [];
        for (let y = 0; y < this._height; y++) {
          for (let x = 0; x < this._width; x++) {
            if (this.cellOwner(x, y) !== loserId) continue;
            let touchesWinner = false;
            for (let d = 0; d < 4; d++) {
              if (this.cellOwner(x + DX[d], y + DY[d]) === winnerId) {
                touchesWinner = true;
                break;
              }
            }
            if (touchesWinner) border.push({ x, y });
          }
        }

        if (border.length === 0) {
          let bestD = 1e18;
          let pick = null;
          for (let y = 0; y < this._height; y++) {
            for (let x = 0; x < this._width; x++) {
              if (this.cellOwner(x, y) !== loserId) continue;
              const dx = x - winnerCenter.x;
              const dy = y - winnerCenter.y;
              const d = dx * dx + dy * dy;
              if (d < bestD) {
                bestD = d;
                pick = { x, y };
              }
            }
          }
          if (!pick) break;
          this.setCellOwner(pick.x, pick.y, winnerId);
          moved++;
          continue;
        }

        const scored = border.map((pt) => ({
          score: Math.hypot(pt.x - winnerCenter.x, pt.y - winnerCenter.y) + rng.real(0.0, 2.2),
          pt,
        }));
        scored.sort((a, b) => a.score - b.score);

        const batch = Math.min(scored.length, amount - moved);
        for (let i = 0; i < batch; i++) {
          this.setCellOwner(scored[i].pt.x, scored[i].pt.y, winnerId);
          moved++;
        }
      }

      return moved;
    }

    rawCells() {
      return this._cells.slice();
    }

    setRawCells(width, height, cells) {
      this._width = width;
      this._height = height;
      this._cells = cells.slice();
    }
  }

  General.WorldMap = WorldMap;
})(typeof globalThis !== 'undefined' ? globalThis : window);

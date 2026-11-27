/**
 * 2048 规则内核（纯函数式状态 + 可预测随机）
 * ------------------------------------------------------------------
 * · 滑动时每个棋子在同一次移动中最多合并一次；
 * · 计分 = 合并后新棋子的数值（与原作一致）；
 * · 生成权重为 2 / 4 各 50%（原作 random > .5 ? 4 : 2）；
 * · 没有空格且任何相邻格都不同值 → 结束。
 *
 * 为了做出连贯的滑动动画，move() 同时返回 motions（每枚棋子的轨迹）
 * 与 merges（合并点）；渲染层不需要猜测棋子去了哪里。
 */

import { GAME_CONFIG } from "../../config/game.config.js";

const DIRS = ["left", "right", "up", "down"];

let idSeed = 1;

export function makeTile(value, row, col) {
  return { id: ++idSeed, value: Number(value), row, col };
}

function cloneTile(tile) {
  return tile ? { id: tile.id, value: tile.value, row: tile.row, col: tile.col } : null;
}

function emptyGrid(size) {
  return Array.from({ length: size }, () => Array.from({ length: size }, () => null));
}

function inBounds(size, r, c) {
  return r >= 0 && r < size && c >= 0 && c < size;
}

export class BoardRules {
  constructor(size = 4, rng = Math.random) {
    this.size = Number(size) || 4;
    this.rng = typeof rng === "function" ? rng : Math.random;
    this.grid = emptyGrid(this.size);
    this.score = 0;
    this.moves = 0;
    this.merges = 0;
  }

  reset(initialTiles = GAME_CONFIG.board.initialTiles) {
    this.grid = emptyGrid(this.size);
    this.score = 0;
    this.moves = 0;
    this.merges = 0;
    for (let i = 0; i < initialTiles; i++) this.spawn();
    return this;
  }

  emptyCells() {
    const out = [];
    for (let r = 0; r < this.size; r++) {
      for (let c = 0; c < this.size; c++) {
        if (!this.grid[r][c]) out.push({ row: r, col: c });
      }
    }
    return out;
  }

  spawn(value) {
    const empties = this.emptyCells();
    if (!empties.length) return null;
    const cell = empties[Math.floor(this.rng() * empties.length) % empties.length];
    let v = Number(value);
    if (!v) {
      const weights = GAME_CONFIG.board.spawnWeights || [0.5, 0.5];
      const values = GAME_CONFIG.board.spawnValues || [2, 4];
      v = this.rng() < (weights[0] == null ? 0.5 : weights[0]) ? values[0] : values[1];
    }
    const tile = makeTile(v, cell.row, cell.col);
    this.grid[cell.row][cell.col] = tile;
    return tile;
  }

  laneCells(dir, lane) {
    const n = this.size;
    const cells = [];
    if (dir === "left") for (let c = 0; c < n; c++) cells.push([lane, c]);
    else if (dir === "right") for (let c = n - 1; c >= 0; c--) cells.push([lane, c]);
    else if (dir === "up") for (let r = 0; r < n; r++) cells.push([r, lane]);
    else for (let r = n - 1; r >= 0; r--) cells.push([r, lane]);
    return cells;
  }

  /** 返回该方向的结果（不会修改 this.grid）。 */
  predict(dir) {
    if (!DIRS.includes(dir)) throw new Error("Bad direction: " + dir);
    const n = this.size;
    const next = emptyGrid(n);
    const motions = [];
    const merges = [];
    let gained = 0;
    let moved = false;
    let mergeCount = 0;

    for (let lane = 0; lane < n; lane++) {
      const coords = this.laneCells(dir, lane);
      const tiles = coords.map(([r, c]) => this.grid[r][c]).filter(Boolean);
      const out = [];

      for (const tile of tiles) {
        const last = out[out.length - 1];
        if (last && last.value === tile.value && !last.mergedThisMove) {
          const destIndex = out.length - 1;
          const dest = coords[destIndex];
          const newValue = last.value * 2;
          motions.push({
            id: tile.id,
            value: tile.value,
            from: { row: tile.row, col: tile.col },
            to: { row: dest[0], col: dest[1] },
            mergeInto: last.id
          });
          merges.push({
            row: dest[0],
            col: dest[1],
            value: newValue,
            survivorId: last.id,
            incomingId: tile.id
          });
          last.value = newValue;
          last.mergedThisMove = true;
          gained += newValue;
          moved = true;
          mergeCount++;
        } else {
          const destIndex = out.length;
          const dest = coords[destIndex];
          if (dest[0] !== tile.row || dest[1] !== tile.col) moved = true;
          motions.push({
            id: tile.id,
            value: tile.value,
            from: { row: tile.row, col: tile.col },
            to: { row: dest[0], col: dest[1] },
            mergeInto: null
          });
          out.push({
            id: tile.id,
            value: tile.value,
            mergedThisMove: false,
            sourceValue: tile.value
          });
        }
      }

      for (let i = 0; i < out.length; i++) {
        const spec = out[i];
        const [r, c] = coords[i];
        next[r][c] = {
          id: spec.id,
          value: spec.value,
          row: r,
          col: c,
          mergedThisMove: !!spec.mergedThisMove
        };
      }
    }

    return {
      dir,
      moved,
      gained,
      merges,
      mergeCount,
      motions,
      grid: next
    };
  }

  /**
   * 真正执行移动。不生成新棋子 —— 生成交给 Engine，在动画排程后触发。
   * 返回与 predict 相同的对象，额外带 before/after 网格。
   */
  move(dir) {
    const before = this.grid.map((row) => row.map(cloneTile));
    const result = this.predict(dir);
    if (!result.moved) {
      return Object.assign(result, { before, after: before, applied: false });
    }
    this.grid = result.grid.map((row) =>
      row.map((tile) => (tile ? cloneTile(tile) : null))
    );
    this.score += result.gained;
    this.moves += 1;
    this.merges += result.mergeCount;
    return Object.assign(result, { before, after: this.grid.map((row) => row.map(cloneTile)), applied: true });
  }

  highest() {
    let max = 0;
    for (const row of this.grid) {
      for (const tile of row) if (tile && tile.value > max) max = tile.value;
    }
    return max;
  }

  hasValueAtLeast(value) {
    return this.highest() >= Number(value);
  }

  canMove() {
    if (this.emptyCells().length > 0) return true;
    const n = this.size;
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        const value = this.grid[r][c] && this.grid[r][c].value;
        if (!value) return true;
        if (c + 1 < n && this.grid[r][c + 1] && this.grid[r][c + 1].value === value) return true;
        if (r + 1 < n && this.grid[r + 1][c] && this.grid[r + 1][c].value === value) return true;
      }
    }
    return false;
  }

  isGameOver() {
    return !this.canMove();
  }

  validDirections() {
    return DIRS.filter((dir) => this.predict(dir).moved);
  }

  adjacentMergePairs() {
    const n = this.size;
    const pairs = [];
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        const tile = this.grid[r][c];
        if (!tile) continue;
        if (c + 1 < n && this.grid[r][c + 1] && this.grid[r][c + 1].value === tile.value) {
          pairs.push([{ row: r, col: c }, { row: r, col: c + 1 }, tile.value * 2]);
        }
        if (r + 1 < n && this.grid[r + 1][c] && this.grid[r + 1][c].value === tile.value) {
          pairs.push([{ row: r, col: c }, { row: r + 1, col: c }, tile.value * 2]);
        }
      }
    }
    return pairs;
  }

  setGrid(rows) {
    const n = this.size;
    this.grid = emptyGrid(n);
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        const raw = rows[r] && rows[r][c];
        const val = typeof raw === "object" && raw ? raw.value : raw;
        if (val) this.grid[r][c] = makeTile(Number(val), r, c);
      }
    }
    return this;
  }

  snapshot() {
    return {
      grid: this.grid.map((row) => row.map(cloneTile)),
      score: this.score,
      moves: this.moves,
      merges: this.merges
    };
  }

  restore(snap) {
    if (!snap) return;
    this.grid = snap.grid.map((row) => row.map(cloneTile));
    this.score = snap.score;
    this.moves = snap.moves;
    this.merges = snap.merges;
  }

  clone() {
    const clone = new BoardRules(this.size, this.rng);
    clone.grid = this.grid.map((row) => row.map(cloneTile));
    clone.score = this.score;
    clone.moves = this.moves;
    clone.merges = this.merges;
    return clone;
  }
}

/* ----------------------------- 提示评估 ----------------------------- */

function emptyCount(grid) {
  let n = 0;
  for (const row of grid) for (const tile of row) if (!tile) n++;
  return n;
}

function monotonicity(grid) {
  const size = grid.length;
  let total = 0;
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const a = grid[r][c] ? Math.log2(grid[r][c].value) : 0;
      if (c + 1 < size) {
        const b = grid[r][c + 1] ? Math.log2(grid[r][c + 1].value) : 0;
        total -= Math.abs(a - b);
      }
      if (r + 1 < size) {
        const b = grid[r + 1][c] ? Math.log2(grid[r + 1][c].value) : 0;
        total -= Math.abs(a - b);
      }
    }
  }
  return total;
}

function smoothness(grid) {
  const size = grid.length;
  let total = 0;
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const t = grid[r][c];
      if (!t) continue;
      const a = Math.log2(t.value);
      if (c + 1 < size && grid[r][c + 1]) total -= Math.abs(a - Math.log2(grid[r][c + 1].value));
      if (r + 1 < size && grid[r + 1][c]) total -= Math.abs(a - Math.log2(grid[r + 1][c].value));
    }
  }
  return total;
}

function cornerBonus(grid) {
  const n = grid.length;
  const max = Math.max(
    grid[0][0] ? grid[0][0].value : 0,
    grid[0][n - 1] ? grid[0][n - 1].value : 0,
    grid[n - 1][0] ? grid[n - 1][0].value : 0,
    grid[n - 1][n - 1] ? grid[n - 1][n - 1].value : 0
  );
  return max ? Math.log2(max) * 1.8 : 0;
}

function scoreGrid(grid) {
  const empties = emptyCount(grid);
  let maxVal = 0;
  for (const row of grid) for (const tile of row) if (tile) maxVal = Math.max(maxVal, tile.value);
  return empties * 2.9 + monotonicity(grid) * 0.34 + smoothness(grid) * 0.2 +
    cornerBonus(grid) + Math.log2(Math.max(2, maxVal)) * 0.4;
}

/**
 * 寻找一条“温和”的路径：优先能立即融合的高值棋步，其次保留空格与
 * 单调性。返回 { dir, label, cells, mergeValue, expected }。
 */
export function findHint(board) {
  const candidates = [];
  for (const dir of DIRS) {
    const pred = board.predict(dir);
    if (!pred.moved) continue;
    const mergeValue = pred.merges.reduce((m, x) => Math.max(m, x.value), 0);
    const score = scoreGrid(pred.grid) + mergeValue * 0.014 + pred.mergeCount * 0.7;
    const cells = pred.merges.length
      ? pred.merges.map((m) => ({ row: m.row, col: m.col }))
      : pred.motions.slice(0, 3).map((m) => ({ row: m.to.row, col: m.to.col }));
    candidates.push({
      dir,
      score,
      cells,
      mergeValue,
      expected: pred.merges.length
        ? { kind: "merge", cells: pred.merges.map((m) => ({ row: m.row, col: m.col })) }
        : { kind: "slide", cells: cells.slice(0, 2) }
    });
  }
  if (!candidates.length) return null;
  candidates.sort((a, b) => b.score - a.score);
  const best = candidates[0];
  const pair = board.adjacentMergePairs()[0];
  if (pair) {
    best.readyPair = { a: pair[0], b: pair[1], value: pair[2] };
  }
  return best;
}

export { DIRS };
export default BoardRules;

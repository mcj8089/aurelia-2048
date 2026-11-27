/**
 * AURELIA · 游戏运行时
 * ------------------------------------------------------------------
 * 负责把纯规则 BoardRules 包装成一局有生命周期的游戏：
 *   开始 → 输入 → 滑动/融合动画 → 生成新宝石 → 胜利/结束 → 回响撤销
 * 不直接绘制、不直接操作 DOM；通过 events 通知 main/UI/渲染层。
 *
 * 事件：
 *   start    {size, target}
 *   slide    {dir}
 *   merge    {value,row,col,index,total}
 *   spawn    {value,row,col}
 *   invalid  {dir}
 *   win      {value,target}
 *   over     {score,highest}
 *   undo     {score,left}
 *   animEnd
 */

import { GAME_CONFIG } from "../../config/game.config.js";
import { BoardRules, findHint, DIRS } from "./rules.js";

function nowMs() {
  return (typeof performance !== "undefined" ? performance.now() : Date.now());
}

function cloneGrid(grid) {
  return grid.map((row) => row.map((tile) => (tile ? Object.assign({}, tile) : null)));
}

export class Game2048 {
  constructor(options = {}) {
    const o = options;
    this.size = Number(o.size) || 4;
    this.level = o.level || { size: this.size, target: 2048, id: "chamber-" + this.size };
    this.target = Number(o.target || this.level.target || 2048);
    this.rng = typeof o.rng === "function" ? o.rng : Math.random;
    this.config = Object.assign({}, GAME_CONFIG, o.config || {});
    this.handlers = {};
    this.playerName = o.name || "";

    this.undoMax = this.config.board.undoPerRun;
    this.undoLeft = this.undoMax;
    this.history = [];
    this.anim = null;
    this.status = "playing";
    this.winPending = false;
    this.winAcknowledged = false;
    this.reachedTarget = false;
    this.startedAt = 0;
    this.score = 0;
    this.moves = 0;
    this.mergeCount = 0;
    this.highest = 0;
    this.lastMoveDir = null;
    this.resultShown = false;
    this.resultKind = null;
    this._lastMergeAt = 0;
    this._combo = 0;

    this.rules = new BoardRules(this.size, this.rng);
    this.newGame();
  }

  on(name, fn) {
    if (!name || typeof fn !== "function") return this;
    this.handlers[name] = fn;
    return this;
  }

  emit(name, payload) {
    const fn = this.handlers[name];
    if (!fn) return;
    try {
      fn(payload || {}, this);
    } catch (e) {
      console.warn("[engine] event handler failed", name, e);
    }
  }

  newGame() {
    this.rules = new BoardRules(this.size, this.rng);
    this.rules.reset(this.config.board.initialTiles);
    this.score = 0;
    this.moves = 0;
    this.mergeCount = 0;
    this.highest = this.rules.highest();
    this.status = "playing";
    this.winPending = false;
    this.winAcknowledged = false;
    this.reachedTarget = false;
    this.history = [];
    this.undoLeft = this.undoMax;
    this.anim = null;
    this.resultShown = false;
    this.resultKind = null;
    this._lastMergeAt = 0;
    this._combo = 0;
    this.startedAt = nowMs();
    this.emit("start", { size: this.size, target: this.target, score: 0 });
    this.emit("state", this.getState());
    return this;
  }

  getState() {
    return {
      size: this.size,
      target: this.target,
      levelId: this.level.id,
      score: this.score,
      moves: this.moves,
      mergeCount: this.mergeCount,
      highest: this.highest,
      undoLeft: this.undoLeft,
      undoMax: this.undoMax,
      status: this.status,
      winPending: this.winPending,
      winAcknowledged: this.winAcknowledged,
      reachedTarget: this.reachedTarget,
      canUndo: this.undoLeft > 0 && this.history.length > 0,
      resultShown: this.resultShown,
      resultKind: this.resultKind,
      grid: this.gridValues(),
      animating: !!this.anim
    };
  }

  gridValues() {
    return this.rules.grid.map((row) => row.map((tile) => (tile ? tile.value : 0)));
  }

  gridTiles() {
    return this.rules.grid;
  }

  snapshotFrame() {
    return {
      grid: cloneGrid(this.rules.grid),
      anim: this.anim,
      score: this.score,
      highest: this.highest,
      undoLeft: this.undoLeft,
      status: this.status,
      winPending: this.winPending
    };
  }

  canAcceptInput() {
    return this.status === "playing" && !this.winPending;
  }

  /** 键盘、滑动与花瓣罗盘都从这里进入。 */
  move(dir) {
    if (!DIRS.includes(dir)) return { applied: false };
    if (!this.canAcceptInput()) {
      this.emit("blocked", { reason: this.winPending ? "win" : this.status, dir });
      return { applied: false, reason: "blocked" };
    }
    if (this.anim) this.finishAnimation();

    const beforeRules = this.rules.snapshot();
    const beforeGrid = cloneGrid(this.rules.grid);
    const result = this.rules.move(dir);
    if (!result.applied) {
      this.emit("invalid", { dir });
      return { applied: false, reason: "no-change" };
    }

    this.history.push({
      rules: beforeRules,
      score: this.score,
      moves: this.moves,
      mergeCount: this.mergeCount,
      highest: this.highest,
      winPending: this.winPending,
      winAcknowledged: this.winAcknowledged,
      status: this.status,
      reachedTarget: this.reachedTarget,
      beforeGrid
    });
    const limit = this.config.board.undoSnapshots || 3;
    while (this.history.length > limit) this.history.shift();

    this.score = this.rules.score;
    this.moves = this.rules.moves;
    this.mergeCount += result.mergeCount;
    this.lastMoveDir = dir;

    const spawned = this.rules.spawn();
    this.highest = Math.max(this.highest, this.rules.highest());

    const now = nowMs();
    if (now - this._lastMergeAt < 1000 && result.mergeCount > 0) this._combo++;
    else if (result.mergeCount > 0) this._combo = 1;
    if (result.mergeCount > 0) this._lastMergeAt = now;
    result.combo = result.mergeCount > 0 ? this._combo : 0;

    const slideMs = this.config.animation.slideMs;
    const settleMs = Math.max(
      this.config.animation.mergePopMs,
      spawned ? this.config.animation.spawnPopMs : 0
    );
    this.anim = {
      phase: "slide",
      elapsed: 0,
      slideMs,
      settleMs,
      prevGrid: beforeGrid,
      finalGrid: cloneGrid(this.rules.grid),
      motions: result.motions,
      merges: result.merges,
      spawned: spawned ? { id: spawned.id, value: spawned.value, row: spawned.row, col: spawned.col } : null,
      dir
    };

    this.emit("slide", { dir, combo: result.combo });
    result.merges.forEach((merge, index) => {
      this.emit("merge", {
        value: merge.value,
        row: merge.row,
        col: merge.col,
        index,
        total: result.merges.length,
        combo: result.combo
      });
    });
    if (spawned) {
      this.emit("spawn", { value: spawned.value, row: spawned.row, col: spawned.col });
    }

    if (!this.winAcknowledged && this.highest >= this.target && !this.reachedTarget) {
      this.reachedTarget = true;
      this.winPending = true;
      this.emit("win", { value: this.highest, target: this.target });
    }

    if (!this.rules.canMove()) {
      this.status = "over";
      this.emit("over", { score: this.score, highest: this.highest });
    }

    this.emit("state", this.getState());
    return result;
  }

  update(dt) {
    if (!this.anim) return;
    this.anim.elapsed += Math.max(0, Number(dt) || 0);
    if (this.anim.phase === "slide" && this.anim.elapsed >= this.anim.slideMs) {
      this.anim.phase = "settle";
      this.anim.elapsed = 0;
      this.emit("settled", this.anim);
    } else if (this.anim.phase === "settle" && this.anim.elapsed >= this.anim.settleMs) {
      this.anim = null;
      this.emit("animEnd", {});
    }
  }

  finishAnimation() {
    if (!this.anim) return;
    this.anim = null;
    this.emit("animEnd", { forced: true });
  }

  /**
   * 回响撤销。消耗一次机会，恢复走子前的完整局面（包括得分与胜利标记）。
   * 新宝石一同消失，符合“一步”的直觉。
   */
  undo() {
    if (this.status === "over" && !this.winPending) {
      // 结束后仍允许通过回响救回，这是有限资源的合理用法。
    }
    if (this.undoLeft <= 0) {
      this.emit("undo-blocked", { reason: "empty" });
      return false;
    }
    const snap = this.history.pop();
    if (!snap) {
      this.emit("undo-blocked", { reason: "none" });
      return false;
    }
    this.rules.restore(snap.rules);
    this.score = snap.score;
    this.moves = snap.moves;
    this.mergeCount = snap.mergeCount;
    this.highest = snap.highest;
    this.winPending = snap.winPending;
    this.winAcknowledged = snap.winAcknowledged;
    this.reachedTarget = snap.reachedTarget;
    this.status = snap.status === "over" ? "playing" : snap.status;
    this.undoLeft -= 1;
    this.anim = null;
    this.resultShown = false;
    this.resultKind = null;
    this.emit("undo", { score: this.score, left: this.undoLeft });
    this.emit("state", this.getState());
    return true;
  }

  acknowledgeWin() {
    this.winPending = false;
    this.winAcknowledged = true;
    this.emit("state", this.getState());
  }

  findHint() {
    return findHint(this.rules);
  }

  applyHintDirection(dir) {
    if (!DIRS.includes(dir)) return false;
    return this.move(dir).applied;
  }

  /* 测试 / 自动演示接口：直接步进动画，不依赖 rAF。 */
  advance(ms) {
    this.update(ms);
    return this.getState();
  }

  setGrid(rows, score = 0) {
    this.rules.setGrid(rows);
    this.rules.score = score;
    this.rules.moves = 0;
    this.rules.merges = 0;
    this.score = score;
    this.moves = 0;
    this.mergeCount = 0;
    this.highest = this.rules.highest();
    this.status = this.rules.canMove() ? "playing" : "over";
    this.winPending = false;
    this.winAcknowledged = false;
    this.reachedTarget = this.highest >= this.target;
    this.history = [];
    this.undoLeft = this.undoMax;
    this.anim = null;
    this.emit("state", this.getState());
    return this;
  }

  summary(kind) {
    const resultKind = kind || (this.reachedTarget ? "win" : "over");
    return {
      size: this.size,
      mode: this.level.id,
      levelId: this.level.id,
      score: this.score,
      best: 0,
      moves: this.moves,
      merges: this.mergeCount,
      highestValue: this.highest,
      target: this.target,
      won: this.reachedTarget,
      status: this.status,
      resultKind,
      undoLeft: this.undoLeft
    };
  }
}

export { DIRS };
export default Game2048;

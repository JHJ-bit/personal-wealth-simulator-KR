/* Contribution Rebalancing, Withdrawal, and Lock-Aware Weight Allocation */

/** Contribution rebalancing (buy under-weight assets first without selling) */
export function allocateBuy(
  vals: Float64Array,
  W: Float64Array,
  cash: number,
  defBuf: Float64Array,
  idxBuf: Int32Array,
): void {
  if (!(cash > 0)) return;
  const A = vals.length;
  let V = 0;
  for (let i = 0; i < A; i++) V += vals[i];
  const total = V + cash;
  let n = 0;
  for (let i = 0; i < A; i++) {
    const d = W[i] * total - vals[i];
    if (d > 1e-9) {
      defBuf[i] = d;
      let j = n++;
      while (j > 0 && defBuf[idxBuf[j - 1]] < d) {
        idxBuf[j] = idxBuf[j - 1];
        j--;
      }
      idxBuf[j] = i;
    }
  }
  let rem = cash;
  for (let k = 0; k < n && rem > 0; k++) {
    const i = idxBuf[k];
    const b = defBuf[i] < rem ? defBuf[i] : rem;
    vals[i] += b;
    rem -= b;
  }
  if (rem > 1e-7) {
    for (let i = 0; i < A; i++) vals[i] += rem * W[i];
  }
}

/** Withdraw cash proportionally; returns shortfall (>0) which becomes emergency debt (4.5% p.a.) */
export function withdrawPortfolio(vals: Float64Array, need: number): number {
  let V = 0;
  for (let i = 0; i < vals.length; i++) V += vals[i];
  if (V <= 1e-9) return need;
  if (V <= need) {
    for (let i = 0; i < vals.length; i++) vals[i] = 0;
    return need - V;
  }
  const f = (V - need) / V;
  for (let i = 0; i < vals.length; i++) vals[i] *= f;
  return 0;
}

/**
 * Lock-aware proportional integer rebalancing (mutates weights in place).
 * Preserves locked indices and ensures unlocked weights sum to (100 - lockedSum)
 * using largest-remainder distribution relative to the drag-start snapshot.
 */
export function rebalanceLocked(
  weights: number[],
  locks: readonly boolean[],
  snap: readonly number[],
  idx: number,
  rawVal: number,
): boolean {
  if (locks[idx]) return false;
  let lockedSum = 0;
  const unlockedOthers: number[] = [];
  for (let j = 0; j < weights.length; j++) {
    if (locks[j]) lockedSum += weights[j];
    else if (j !== idx) unlockedOthers.push(j);
  }
  const maxVal = Math.max(0, 100 - lockedSum);
  if (unlockedOthers.length === 0) {
    weights[idx] = maxVal;
    return false;
  }
  const v = Math.max(0, Math.min(maxVal, Math.round(rawVal)));
  weights[idx] = v;
  const rem = maxVal - v;

  let snapOtherSum = 0;
  unlockedOthers.forEach((j) => {
    snapOtherSum += snap[j];
  });

  if (snapOtherSum <= 0) {
    const base = Math.floor(rem / unlockedOthers.length);
    let left = rem - base * unlockedOthers.length;
    unlockedOthers.forEach((j) => {
      weights[j] = base + (left-- > 0 ? 1 : 0);
    });
    return true;
  }

  const parts: Array<{ j: number; fl: number; frac: number; orig: number }> = [];
  let floorSum = 0;
  unlockedOthers.forEach((j) => {
    const exact = rem * (snap[j] / snapOtherSum);
    const fl = Math.floor(exact);
    floorSum += fl;
    parts.push({ j, fl, frac: exact - fl, orig: snap[j] });
  });
  const leftover = rem - floorSum;
  parts.sort((a, b) => b.frac - a.frac || b.orig - a.orig);
  parts.forEach((p, k) => {
    weights[p.j] = p.fl + (k < leftover ? 1 : 0);
  });
  return true;
}

function distributeProportional(
  targetSum: number,
  current: readonly number[],
  fallbackRatio: readonly number[],
): number[] {
  if (targetSum <= 0) return current.map(() => 0);
  const curSum = current.reduce((a, b) => a + b, 0);
  const basis = curSum > 0 ? current : fallbackRatio;
  const basisSum = basis.reduce((a, b) => a + b, 0) || 1;
  const parts = basis.map((val, idx) => {
    const exact = targetSum * (val / basisSum);
    const fl = Math.floor(exact);
    return { idx, fl, frac: exact - fl, orig: val };
  });
  const leftover = targetSum - parts.reduce((s, p) => s + p.fl, 0);
  parts.sort((a, b) => b.frac - a.frac || b.orig - a.orig);
  const out = new Array<number>(current.length).fill(0);
  parts.forEach((p, k) => {
    out[p.idx] = p.fl + (k < leftover ? 1 : 0);
  });
  return out;
}

/**
 * Scale total equity allocation (US + KR, indices 0..1) vs defensive assets (TLT + SHY + CASH, indices 2..4)
 * preserving locked weights (when at least one equity & one defensive asset are unlocked), sub-group ratios,
 * and guaranteeing integer weights summing strictly to 100%.
 */
export function scaleTotalEquityWeight(
  topWeights: readonly [number, number, number, number, number],
  nextEquityPct: number,
  topLocks?: readonly [boolean, boolean, boolean, boolean, boolean],
): { weights: [number, number, number, number, number]; locksReleased: boolean } {
  const eqIndices = [0, 1];
  const defIndices = [2, 3, 4];

  if (topLocks) {
    const unlockedEq = eqIndices.filter((i) => !topLocks[i]);
    const unlockedDef = defIndices.filter((i) => !topLocks[i]);

    if (unlockedEq.length > 0 && unlockedDef.length > 0) {
      const lockedEqSum = eqIndices.reduce((s, i) => s + (topLocks[i] ? topWeights[i] : 0), 0);
      const lockedDefSum = defIndices.reduce((s, i) => s + (topLocks[i] ? topWeights[i] : 0), 0);
      const minEq = lockedEqSum;
      const maxEq = 100 - lockedDefSum;
      const clampedEq = Math.max(minEq, Math.min(maxEq, Math.round(nextEquityPct)));

      const targetUnlockedEq = clampedEq - lockedEqSum;
      const targetUnlockedDef = 100 - clampedEq - lockedDefSum;

      const eqFallback: number[] = unlockedEq.includes(0)
        ? unlockedEq.map((i) => (i === 0 ? 1 : 0))
        : unlockedEq.map(() => 1);
      const defFallback = unlockedDef.map((i) => (i === 2 ? 1 : 2));

      const eqDist = distributeProportional(
        targetUnlockedEq,
        unlockedEq.map((i) => topWeights[i]),
        eqFallback,
      );
      const defDist = distributeProportional(
        targetUnlockedDef,
        unlockedDef.map((i) => topWeights[i]),
        defFallback,
      );

      const out = topWeights.slice() as [number, number, number, number, number];
      unlockedEq.forEach((idx, k) => {
        out[idx] = eqDist[k];
      });
      unlockedDef.forEach((idx, k) => {
        out[idx] = defDist[k];
      });
      return { weights: out, locksReleased: false };
    }
  }

  const eqTarget = Math.max(0, Math.min(100, Math.round(nextEquityPct)));
  const defTarget = 100 - eqTarget;
  const [us, kr] = distributeProportional(eqTarget, [topWeights[0], topWeights[1]], [1, 0]);
  const [lt, st, cash] = distributeProportional(
    defTarget,
    [topWeights[2], topWeights[3], topWeights[4]],
    [1, 2, 2],
  );
  return { weights: [us, kr, lt, st, cash], locksReleased: Boolean(topLocks?.some(Boolean)) };
}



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

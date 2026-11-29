// Vector math for the on-device vector store.
// Vectors are either dense number[] (Qwen embeddings) or sparse
// { [dimensionIndex]: weight } maps (local TF-IDF fallback).
// Pure TypeScript — no React Native / Expo imports.

export type Vector = number[] | { [index: number]: number };

function isDense(v: Vector): v is number[] {
  return Array.isArray(v);
}

export function dotProduct(a: Vector, b: Vector): number {
  if (isDense(a) && isDense(b)) {
    let sum = 0;
    const n = Math.min(a.length, b.length);
    for (let i = 0; i < n; i++) sum += a[i] * b[i];
    return sum;
  }
  if (!isDense(a) && !isDense(b)) {
    let sum = 0;
    for (const key of Object.keys(a)) {
      const bv = b[Number(key)];
      if (bv !== undefined) sum += a[Number(key)] * bv;
    }
    return sum;
  }
  // Mixed dense/sparse: iterate the sparse side's keys.
  if (isDense(a)) {
    let sum = 0;
    const sparse = b as { [index: number]: number };
    for (const key of Object.keys(sparse)) {
      const i = Number(key);
      if (i < a.length) sum += sparse[i] * a[i];
    }
    return sum;
  }
  let sum = 0;
  const sparse = a as { [index: number]: number };
  const denseB = b as number[];
  for (const key of Object.keys(sparse)) {
    const i = Number(key);
    if (i < denseB.length) sum += sparse[i] * denseB[i];
  }
  return sum;
}

export function magnitude(v: Vector): number {
  if (isDense(v)) {
    let sum = 0;
    for (const x of v) sum += x * x;
    return Math.sqrt(sum);
  }
  let sum = 0;
  for (const key of Object.keys(v)) sum += v[Number(key)] * v[Number(key)];
  return Math.sqrt(sum);
}

export function cosineSimilarity(a: Vector, b: Vector): number {
  const ma = magnitude(a);
  const mb = magnitude(b);
  if (ma === 0 || mb === 0) return 0;
  return dotProduct(a, b) / (ma * mb);
}

/** Return the `topK` items of `scored` sorted by descending score. */
export function topK<T extends { score: number }>(scored: T[], topK: number): T[] {
  return [...scored].sort((x, y) => y.score - x.score).slice(0, topK);
}

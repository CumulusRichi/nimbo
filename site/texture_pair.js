export function replacePair(old, ka, kb, create) {
  const find = (k) => (old && old.ka === k ? old.a : old && old.kb === k ? old.b : null);
  const a = find(ka) || create(ka),
    b = kb === ka ? a : find(kb) || create(kb);
  if (old) for (const tex of new Set([old.a, old.b])) if (tex !== a && tex !== b) tex.dispose();
  return { a, b, ka, kb };
}

// Per-layer look-ahead. Never dispose a texture still owned by the visible pair.
// At most the missing members of ONE future pair are allocated here.
export function createPairStager() {
  const pending = new Map();
  const live = (old, k) => (old && old.ka === k ? old.a : old && old.kb === k ? old.b : null);
  function clear() {
    for (const t of pending.values()) t.dispose();
    pending.clear();
  }
  function warm(old, ka, kb, create, renderer) {
    const wanted = new Set([ka, kb]);
    for (const [k, t] of pending)
      if (!wanted.has(k) || live(old, k)) {
        t.dispose();
        pending.delete(k);
      }
    try {
      for (const k of wanted)
        if (!live(old, k) && !pending.has(k)) {
          const t = create(k);
          pending.set(k, t);
          renderer.initTexture(t);
        }
      const a = live(old, ka) || pending.get(ka),
        b = live(old, kb) || pending.get(kb);
      return { a, b, ka, kb };
    } catch (e) {
      clear();
      throw e;
    }
  }
  function replace(old, ka, kb, create) {
    const used = new Set();
    try {
      const pair = replacePair(old, ka, kb, (k) => {
        if (pending.has(k)) {
          used.add(k);
          return pending.get(k);
        }
        return create(k);
      });
      for (const k of used) pending.delete(k);
      clear();
      return pair;
    } catch (e) {
      clear();
      throw e;
    }
  }
  return { warm, replace, clear };
}

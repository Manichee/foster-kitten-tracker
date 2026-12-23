// Three-way merge for the tracker's data, used when two phones save at once.
// base = the last copy both sides agreed on (what this phone last got from the server),
// mine = this phone's copy, theirs = what the server has now.
// Rules: a side that didn't change something takes the other side's value; objects merge key by key;
// lists of records (kittens, weights, health records) merge record by record, so additions from both
// phones are kept and a deletion on one phone sticks. If both phones changed the same field, this phone wins.
// An edit beats a deletion, so a record is only dropped when the other phone left it untouched.
(function (root) {
  const isObj = v => v !== null && typeof v === "object" && !Array.isArray(v);
  function same(a, b) {
    if (a === b) return true;
    if (Array.isArray(a)) return Array.isArray(b) && a.length === b.length && a.every((x, i) => same(x, b[i]));
    if (isObj(a) && isObj(b)) {
      const ka = Object.keys(a).filter(k => a[k] !== undefined), kb = Object.keys(b).filter(k => b[k] !== undefined);
      return ka.length === kb.length && ka.every(k => same(a[k], b[k]));
    }
    return false;
  }
  // Records are matched by id; weights ({t, g}) by their timestamp; anything else by its full contents.
  const keyOf = e => isObj(e) ? (e.id != null ? "id:" + e.id : ("t" in e && "g" in e) ? "w:" + e.t : "j:" + JSON.stringify(e)) : null;
  const isRecordList = a => Array.isArray(a) && a.every(isObj);

  function mergeList(base, mine, theirs) {
    const bm = new Map(), mm = new Map(), tm = new Map();
    (base || []).forEach(e => bm.set(keyOf(e), e));
    mine.forEach(e => mm.set(keyOf(e), e));
    theirs.forEach(e => tm.set(keyOf(e), e));
    const out = [];
    const add = k => { const v = merge3(bm.get(k), mm.get(k), tm.get(k)); if (v !== undefined) out.push(v); };
    tm.forEach((_, k) => add(k));                         // keep the server's order
    mm.forEach((_, k) => { if (!tm.has(k)) add(k); });    // then this phone's new records
    return out;
  }

  function merge3(base, mine, theirs) {
    if (same(mine, theirs)) return mine;
    if (same(mine, base)) return theirs;
    if (same(theirs, base)) return mine;
    if (mine === undefined) return theirs;                // deleted here, edited there: keep the edit
    if (theirs === undefined) return mine;
    if (isObj(mine) && isObj(theirs)) {
      const b = isObj(base) ? base : {}, out = {};
      new Set([...Object.keys(theirs), ...Object.keys(mine)]).forEach(k => {
        const v = merge3(b[k], mine[k], theirs[k]);
        if (v !== undefined) out[k] = v;
      });
      return out;
    }
    if (isRecordList(mine) && isRecordList(theirs)) return mergeList(isRecordList(base) ? base : [], mine, theirs);
    return mine;                                          // both changed the same value: this phone wins
  }

  const api = { merge3, same };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.KTMerge = api;
})(this);

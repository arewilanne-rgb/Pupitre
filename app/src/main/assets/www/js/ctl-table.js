// 3.26.16 : tables de traduction des boutons Decent (« x,y;x,y »), normalisées sur la course du bouton (0…1).
export function parseTable(s) { return String(s || '').split(';').map(q => q.split(',').map(z => parseFloat(z))).filter(q => q.length === 2 && q.every(Number.isFinite)).sort((a, b) => a[0] - b[0]); }
export function evalTable(t, x) {
  if (!t?.length) return NaN;
  if (x <= t[0][0]) return t[0][1];
  if (x >= t[t.length - 1][0]) return t[t.length - 1][1];
  for (let k = 1; k < t.length; k++) if (x <= t[k][0]) { const [x0, y0] = t[k - 1], [x1, y1] = t[k]; return y0 + (y1 - y0) * ((x - x0) / ((x1 - x0) || 1)); }
  return t[t.length - 1][1];
}
// position (0…1) qui donne une valeur : la plus proche par dichotomie sur une table croissante, sinon balayage
export function invertTable(t, y) { let best = 0, err = Infinity; for (let i = 0; i <= 1000; i++) { const x = i / 1000, e = Math.abs(evalTable(t, x) - y); if (e < err) { err = e; best = x; } } return best; }
export const tableText = t => t.map(([x, y]) => +x.toFixed(5) + ',' + +y.toFixed(4)).join(';');
export const validTable = t => Array.isArray(t) && t.length >= 1 && t.length <= 32 && t.every(p => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite) && Math.abs(p[0]) <= 1e4 && Math.abs(p[1]) <= 1e6);



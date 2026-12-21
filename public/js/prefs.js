// Kept in this browser only: each person can have their own account size.
const KEY = 'desk.prefs';
let prefs = { account: null, riskPercent: 0.5 };
try {
  prefs = { ...prefs, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') };
} catch { /* unreadable or blocked storage: defaults are fine */ }

export const getPrefs = () => prefs;
export function setPrefs(patch) {
  prefs = { ...prefs, ...patch };
  try {
    localStorage.setItem(KEY, JSON.stringify(prefs));
  } catch { /* private mode: lasts until the page closes */ }
  document.dispatchEvent(new Event('prefs'));
}

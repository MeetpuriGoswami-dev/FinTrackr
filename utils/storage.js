// Storage utilities
export function getData(key, defaultValue) {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return defaultValue;
    const parsed = JSON.parse(raw);
    return parsed ?? defaultValue;
  } catch {
    return defaultValue;
  }
}

export function setData(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (e) { /* quota */ }
}

export function clearAll() {
  ["financeData","tasksData","goalsData","notesData","settings","activityLog"].forEach(k => localStorage.removeItem(k));
}

const ACTIVITY_KEY = "activityLog";
const ACTIVITY_CAP = 50;

export function logActivity(kind, message) {
  const list = getData(ACTIVITY_KEY, []);
  const next = [{
    id: crypto.randomUUID(),
    kind, message,
    timestamp: Date.now()
  }, ...list].slice(0, ACTIVITY_CAP);
  setData(ACTIVITY_KEY, next);
}

export function getSettings() {
  return getData("settings", { theme: "system", dailyAlertThreshold: 1000 });
}

export function setSettings(patch) {
  const next = { ...getSettings(), ...patch };
  setData("settings", next);
  return next;
}

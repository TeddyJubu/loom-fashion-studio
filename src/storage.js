let scope = "guest";
let scopeReady = false;
let preferences = { drafts: true, theme: true };
export function setStorageScope(value) {
  scopeReady = true;
  scope = value || "guest";
  preferences = { drafts: true, theme: true };
  try {
    preferences = {
      drafts: true,
      theme: true,
      ...JSON.parse(localStorage.getItem(`bloom:${scope}:privacy`) || "{}"),
    };
  } catch {}
}
export const getStorageScope = () => (scopeReady ? scope : null);
const allowed = (key) =>
  key.includes("theme") ? preferences.theme : preferences.drafts;
export const studioStorage = {
  getItem(key) {
    if (!allowed(key)) return null;
    try {
      return (
        localStorage.getItem(`bloom:${scope}:${key}`) ??
        (scope === "guest" ? localStorage.getItem(key) : null)
      );
    } catch {
      return null;
    }
  },
  setItem(key, value) {
    if (allowed(key))
      try {
        localStorage.setItem(`bloom:${scope}:${key}`, value);
      } catch {}
  },
  removeItem(key) {
    try {
      localStorage.removeItem(`bloom:${scope}:${key}`);
      if (scope === "guest") localStorage.removeItem(key);
    } catch {}
  },
};
export const getPrivacy = () => ({ ...preferences });
export function savePrivacy(value) {
  preferences = { ...value };
  try {
    localStorage.setItem(`bloom:${scope}:privacy`, JSON.stringify(preferences));
    const keys = Array.from({ length: localStorage.length }, (_, i) =>
      localStorage.key(i),
    );
    for (const key of keys) {
      if (
        key?.startsWith(`bloom:${scope}:`) &&
        !key.endsWith(":privacy") &&
        !allowed(key)
      )
        localStorage.removeItem(key);
      if (
        scope === "guest" &&
        /^(bloom|loom)-(studio-draft|draft|theme|techpack)/.test(key || "") &&
        !allowed(key)
      )
        localStorage.removeItem(key);
    }
  } catch {}
}

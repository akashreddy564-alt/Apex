// Signing out goes to a fresh page by itself, so the account watcher in the bar shouldn't reload this one meanwhile.
let on = false;
export const leaving = { start: () => void (on = true), stop: () => void (on = false), now: () => on };

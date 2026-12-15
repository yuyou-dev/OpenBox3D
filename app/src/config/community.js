export function groupState(settings, now = Date.now()) {
  if (!settings?.enabled) return 'disabled';
  const {updated, validBefore, sha256} = settings;
  if (!validDate(updated) || !/^[a-f0-9]{64}$/.test(sha256)) return 'invalid';
  if (validBefore !== null && (!validDate(validBefore) || updated >= validBefore)) return 'invalid';
  if (now < startOfDay(updated)) return 'pending';
  if (validBefore && now >= startOfDay(validBefore)) return 'expired';
  return 'active';
}
export const startOfDay = day => Date.parse(day + 'T00:00:00+08:00');

function validDate(day) {
  return /^\d{4}-\d\d-\d\d$/.test(day) && Number.isFinite(startOfDay(day))
    && new Date(day).toISOString().startsWith(day);
}

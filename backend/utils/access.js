export function isPlatformPassActive(user, now = new Date()) {
  if (!user?.accessPaid) return false;
  return !user.accessExpiresAt || user.accessExpiresAt > now;
}

export function getPlatformPassExpiry(startDate, durationDays) {
  return new Date(startDate.getTime() + durationDays * 24 * 60 * 60 * 1000);
}

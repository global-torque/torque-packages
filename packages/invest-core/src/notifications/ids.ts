/**
 * Notification ID rules shared by the inbox formatter and the native push parser,
 * so both entry points read the same record the same way.
 */

/** A positive safe integer or its canonical decimal string. Anything else is not an ID. */
export function toNotificationId(value: unknown): number | undefined {
  if (typeof value === 'number') return Number.isSafeInteger(value) && value > 0 ? value : undefined;
  if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value)) return undefined;
  const id = Number(value);
  return Number.isSafeInteger(id) ? id : undefined;
}

/** An empty value as the backend sends it: missing, null, zero or an empty string. */
export function isEmptyNotificationId(value: unknown): boolean {
  return value === undefined || value === null || value === 0 || value === '' || value === '0';
}

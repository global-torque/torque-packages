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

/**
 * The record's object ID from `data.object_id` and `data.fields.object_id`. `undefined` means
 * that both are empty. `null` means that one is malformed or that they differ, so nobody can
 * tell what the record is about.
 */
export function readNotificationObjectId(dataValue: unknown, fieldsValue: unknown): number | null | undefined {
  const values = [fieldsValue, dataValue].filter(value => !isEmptyNotificationId(value));
  const ids = values.map(toNotificationId);
  if (ids.includes(undefined) || new Set(ids).size > 1) return null;
  return ids[0];
}

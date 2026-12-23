/**
 * iOS saves widget timelines and Live Activity content as property lists,
 * which can't hold null: one null field and the whole save fails, leaving
 * the widget blank. Widgets read a missing field the same as null.
 */
export function plistSafe<T extends object>(props: T): T {
  return Object.fromEntries(Object.entries(props).filter(([, v]) => v != null)) as T;
}

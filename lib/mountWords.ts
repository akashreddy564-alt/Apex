/**
 * "mt" and "mt." spelled out as "mount", and "mtn" as "mountain", so "mt si"
 * finds Mount Si and "mount daniel" finds Mt. Daniel. A last "mt" is Montana
 * ("Helena, MT") and stays. For comparing names, never for showing them. The
 * same as apex_private.spell_mount in the database.
 */
export function spellMount(text: string): string {
  return text.replace(/\bmtn\b\.?/gi, 'mountain').replace(/\bmt\b\.?\s*(?=[a-z0-9À-ɏ])/gi, 'mount ');
}

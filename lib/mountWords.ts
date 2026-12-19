// Whole words only. \b alone would see "mt" in "mté", because it takes é for a space.
const MTN = /(?<![\wÀ-ɏ])mtn(?![\wÀ-ɏ])\.?/gi;
const MT = /(?<![\wÀ-ɏ])mt(?![\wÀ-ɏ])\.?\s*(?=[a-z0-9À-ɏ])/gi;

/**
 * "mt" and "mt." spelled out as "mount", and "mtn" as "mountain", so "mt si"
 * finds Mount Si and "mount daniel" finds Mt. Daniel. A last "mt" is Montana
 * ("Helena, MT") and stays. For comparing names, never for showing them. The
 * same as apex_private.spell_mount in the database: scripts/search/fixtures/mountWords.json
 * tests both.
 */
export function spellMount(text: string): string {
  return text.replace(MTN, 'mountain').replace(MT, 'mount ');
}

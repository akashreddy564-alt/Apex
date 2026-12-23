/** The off-trail warning in words, shared by the banner and the notification. Pure. */
export interface OffTrail {
  distanceM: number;
  toward: string;
}

/** Feet to the nearest 10, then tenths of a mile. */
export function offDistance(metres: number): string {
  const feet = metres * 3.28084;
  return feet < 1000 ? `${Math.max(10, Math.round(feet / 10) * 10)} ft` : `${Math.max(0.2, feet / 5280).toFixed(1)} mi`;
}

export function offTrailText(off: OffTrail): { title: string; body: string } {
  return {
    title: `You’re ${offDistance(off.distanceM)} off the trail`,
    body: off.toward ? `The trail is ${off.toward} of you.` : 'Check the map for the way back.',
  };
}

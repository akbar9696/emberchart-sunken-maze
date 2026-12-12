// The eight charting expeditions. Each level grows for a stated reason:
// bigger halls, then locked doors, then patrolling sentries, then both.
export const LEVELS = [
  { name: "First Sketch",      cols: 13, rows: 9,  braid: 0.10, gates: 0, coins: 5,  sentries: 0, sentrySpeed: 0,   compass: 3, hammers: 1, flares: 2, parTime: 45,  parSteps: 55 },
  { name: "Lantern Steps",     cols: 15, rows: 11, braid: 0.12, gates: 0, coins: 7,  sentries: 0, sentrySpeed: 0,   compass: 3, hammers: 1, flares: 2, parTime: 60,  parSteps: 75 },
  { name: "The Sunken Gallery", cols: 17, rows: 11, braid: 0.12, gates: 1, coins: 8,  sentries: 0, sentrySpeed: 0,   compass: 3, hammers: 1, flares: 2, parTime: 85,  parSteps: 105 },
  { name: "Gate of Embers",    cols: 19, rows: 13, braid: 0.14, gates: 1, coins: 9,  sentries: 1, sentrySpeed: 1.5, compass: 3, hammers: 1, flares: 2, parTime: 105, parSteps: 130 },
  { name: "Sentry Halls",      cols: 21, rows: 13, braid: 0.15, gates: 1, coins: 10, sentries: 2, sentrySpeed: 1.7, compass: 3, hammers: 2, flares: 2, parTime: 125, parSteps: 155 },
  { name: "Twin Locks",        cols: 23, rows: 15, braid: 0.16, gates: 2, coins: 11, sentries: 2, sentrySpeed: 1.9, compass: 3, hammers: 2, flares: 3, parTime: 155, parSteps: 190 },
  { name: "The Drowned Archive", cols: 25, rows: 15, braid: 0.18, gates: 2, coins: 12, sentries: 3, sentrySpeed: 2.1, compass: 4, hammers: 2, flares: 3, parTime: 185, parSteps: 225 },
  { name: "Heart of the Deep", cols: 27, rows: 17, braid: 0.20, gates: 2, coins: 14, sentries: 4, sentrySpeed: 2.3, compass: 4, hammers: 3, flares: 3, parTime: 220, parSteps: 270 },
];

export function levelLabel(index) {
  return "Level " + (index + 1) + " · " + LEVELS[index].name;
}

export function formatClock(seconds) {
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return m + ":" + (s < 10 ? "0" : "") + s.toFixed(1);
}

// Stars reward a clean run: beat par time and par steps for three.
export function starRating(level, seconds, steps, coinsGot, coinsTotal) {
  let stars = 1;
  if (seconds <= level.parTime * 1.25 && steps <= level.parSteps * 1.3) stars = 2;
  if (seconds <= level.parTime && steps <= level.parSteps) stars = 3;
  if (stars === 2 && coinsTotal > 0 && coinsGot === coinsTotal && seconds <= level.parTime * 1.1) stars = 3;
  return stars;
}

export function runScore(level, seconds, steps, coinsGot) {
  return Math.max(50, Math.round(1200 + coinsGot * 60 - seconds * 3 - steps * 2));
}

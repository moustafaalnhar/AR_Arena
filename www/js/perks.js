// Boosts the player picks after every third wave of a Solo run. They stack, and end with the run.
// show: what the card promises, in numbers that need no translation.
export const PERKS = {
  dmg:      { max: 4, show: '+20%', icon: 'M4 16h14l6-5v10l-6-5M24 16h5M9 12v8M13 12v8' }, rate: { max: 3, show: '+12%', icon: 'M5 9h9M5 16h13M5 23h9M20 7l8 9-8 9' }, mag: { max: 3, show: '+35%', icon: 'M9 4h9l3 24H10zM11 10h7M11.500 15h7.500M12 20h7.500' },
  quick:    { max: 2, show: '-20%', icon: 'M26 16a10 10 0 1 1-3-7M24 2v8h-8' }, crit: { max: 3, show: '+35%', icon: 'M16 6a10 10 0 1 0 0 20 10 10 0 0 0 0-20zM16 2v7M16 23v7M2 16h7M23 16h7' }, leech: { max: 3, show: '+3', icon: 'M16 27S4 19 4 11a6 6 0 0 1 12-2 6 6 0 0 1 12 2c0 8-12 16-12 16z' },
  plate:    { max: 3, show: '-14%', icon: 'M16 3l11 4v8c0 7-5 12-11 14C10 27 5 22 5 15V7z' }, luck: { max: 2, show: '+1', icon: 'M6 13h20v14H6zM4 8h24v5H4zM16 8v19M16 8C10 8 8 3 12 3s4 5 4 5 0-5 4-5 2 5-4 5z' }, ricochet: { max: 2, show: '45%', icon: 'M4 6l11 11L28 8M22 7h7v7M15 17l-5 10' },
  boom:     { max: 3, show: '20%', icon: 'M16 2l3 8 8-3-3 8 7 4-8 2 1 8-6-5-6 5 1-8-8-2 7-4-3-8 8 3z' }, calm: { max: 2, show: '-18%', icon: 'M8 4h16v3l-6 9 6 9v3H8v-3l6-9-6-9z' }, cool: { max: 2, show: '-25%', icon: 'M16 5a11 11 0 1 0 0 22 11 11 0 0 0 0-22zM16 9v7l5 3' },
  bond:     { max: 3, show: '+50%', icon: 'M6 8a3 3 0 1 0 0 .1M26 8a3 3 0 1 0 0 .1M6 24a3 3 0 1 0 0 .1M26 24a3 3 0 1 0 0 .1M8 10l5 4M24 10l-5 4M8 22l5-4M24 22l-5-4M13 13h6v6h-6z' },
};
/** Three different cards the player can still take. mate: they have a companion */
export function deal(have, mate, rnd = Math.random) { const l = Object.keys(PERKS).filter(k => (have[k] || 0) < PERKS[k].max && (k !== 'bond' || mate)); for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l.slice(0, 3); }
/** Weapon numbers with the boosts of this run on top */
export const boosted = (s, h) => ({ ...s, dmg: s.dmg * (1 + .2 * (h.dmg || 0)), cd: s.cd / (1 + .12 * (h.rate || 0)), mag: Math.round(s.mag * (1 + .35 * (h.mag || 0))), reload: Math.round(s.reload * .8 ** (h.quick || 0)) });
/* The pace of a Solo run. It begins calmly, one drone after the other, and every wave closes the gap and raises the pressure.
   gap: ms between two drones. field: how many at once. size: the budget of the wave. dmg and hp: how hard they hit and how much they take. heal: health back after a wave. */
export const pace = n => ({ gap: Math.max(300, Math.round(2800 * .84 ** (n - 1))), field: Math.min(10, 2.5 + n * .55), size: Math.min(60, 9 + n * 3), dmg: Math.min(1.7, .42 + n * .09), hp: 1 + Math.max(0, n - 4) * .06, heal: Math.max(10, 40 - n * 3) });
export const LEVELS = { easy: { dmg: .55, hp: .8, heat: .8, score: .8 }, normal: { dmg: 1, hp: 1, heat: 1, score: 1 }, hard: { dmg: 1.45, hp: 1.25, heat: 1.3, score: 1.3 } }, HELP = { off: .3, normal: 1, strong: 2 };

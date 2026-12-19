# Lantern Sky

[![make.fun · best-flight-game-20261219-1200](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/MuhammadRidhaRezeki/lantern-sky/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/MuhammadRidhaRezeki/lantern-sky/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)

Entered in the [make.fun best flight game bounty](https://make.fun/bounty/best-flight-game-20261219-1200).

The evening courier of the Serai Archipelago. You fly *Matahari*, the Serai
Air Post's cream-and-teal seaplane, through six sorties over one hand-built
island chain: thread the golden rings, drop the cargo under its parachute to
a harbour village, mind the fuel and the weather — and land her home on the
lit grass strip before dark.

## The six sorties

1. **Morning Post** (dawn) — a gentle first route over the home lagoon.
2. **Lantern Run** (sunset) — golden hour; every harbour is waiting to glow.
3. **Fever Medicine** (midday) — high, fast and precise.
4. **Squall Line** (storm) — low cloud, honest wind, a lighthouse to save.
5. **Night Mail** (night) — lanterns, moonlight and the lit runway home.
6. **Regatta Final** (golden) — the whole archipelago, against the clock.

Every sortie is rings, a cargo drop and a landing, scored on ring accuracy,
drop distance, time against par, fuel and hull kept, and the quality of the
touchdown — up to three stars, saved between visits.

## Flying her

- **Mouse** steers; **W A S D** is the stick (pull back to climb, bank to turn)
- **Shift / Ctrl** throttle, **1 2 3** power settings, **B** air brake
- **Space** drops the cargo, **C** cycles chase / cockpit / wingtip / harbour cameras
- **H** harbour autopilot, **P** pause, **M** mute

The flight model is arcade-honest: throttle and pitch trade speed for height,
banking turns you, controls go soft when slow, she stalls and shakes below
58 knots, wind pushes, fuel burns faster at full power, and a seaplane that
sets down on the lagoon can always take off again.

## Built from code

No assets at all. The archipelago is displaced low-poly terrain with painted
vertices, a shader sea and sky, instanced forests and villages with lit
windows, a lighthouse, windmills and sailboats. The seaplane is modelled from
primitives — lathe fuselage, glass canopy with a pilot who leans into the
turns, moving ailerons, twin floats, a spinning prop. Every sound is
synthesised live with WebAudio: a radial engine that follows the throttle,
slipstream that follows the airspeed, and ring chimes that climb a scale.

Source, one job per file: `missions.js` (the sorties), `world.js` (the
archipelago), `aircraft.js` (the seaplane and trails), `flight.js` (physics
and input), `hud.js` (instruments and chart), `audio.js` (synthesised sound),
`main.js` (the sortie loop). Three.js is vendored under `game/vendor/`.

Serve `game/` with any static server and open it in a desktop browser; it
plays offline with no network request. `node main.ts` hands the entry in.

MIT licensed.

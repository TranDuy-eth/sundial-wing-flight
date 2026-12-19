# Sundial Wing — Skyward Postal & Rescue Corps

[![make.fun](https://make.fun/badge/bounty/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)
[![entry](https://make.fun/badge/entry/best-flight-game-20261219-1200/TranDuy-eth/sundial-wing-flight.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)
[![author](https://make.fun/badge/user/tranduy-eth.svg)](https://make.fun/@tranduy-eth)

An original offline 3D desktop browser flight game built for [make.fun `best-flight-game-20261219-1200`](https://make.fun/bounty/best-flight-game-20261219-1200).

- **3D Bush-Plane Flight & Physics (`flight-physics.js`, `aircraft-model.js`, `world-terrain.js`):** Pilot the twin-boom *Aurelia Kestrel MK-IV* across a 6,400 m × 6,400 m alpine fjord archipelago with 3 runways (PAPI glide-slope lights, piano-key thresholds, windsocks, rotating tower beacons), ridge thermals, coordinated bank turns, flaps, retractable landing gear, WEP boost, fuel burn, and airframe integrity.
- **3 Distinct Sorties (`missions.js`):**
  1. **Sortie I — Halcyon Fjord Mail Circuit:** 6 coastal rings onto Cragwatch Mesa Strip 14.
  2. **Sortie II — Gorge Gale Rescue Drop:** 4 canyon rings + 2 parachute supply canister drops (`[Space]`) in 16 kt crosswinds onto Solstice Atoll Causeway 36.
  3. **Sortie III — Solstice Ridge Thermal Trial:** 30% fuel ration — ride golden alpine ridge thermals to climb through 6 mountain rings and land at Port Halcyon RWY 09.
- **2x HiDPI Lit Cockpit Instruments & Collimated HUD (`cockpit-hud.js`):** Chase & Cockpit views (`[C]`) with 5 backlit analog dials, compass tape, airspeed/altitude/VSI tapes, pitch ladder, FPV, and 3D-projected objective reticle.
- **Zero External Requests & Pure Web Audio (`flight-audio.js`):** Offline static delivery with vendored `three.module.min.js` and bespoke painted gouache/oil assets.

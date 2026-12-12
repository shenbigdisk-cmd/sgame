# Neon District: Melbourne

A single-player top-down pixel-art driving sandbox set in a **game-adapted Melbourne CBD and immediate surrounds**. The Hoddle Grid is straightened for controls and uses the real major street order. Bundled City of Melbourne building footprints, selected Victorian road/laneway centrelines, and the Vicmap Hydro Yarra polygon supply additional geographic detail; landmark sprites are hand-placed around the grid. The river shape and its collision boundaries follow the transformed source polygon, with a small set of gameplay bridge corridors.

The world is **not a survey-accurate or complete Melbourne**: geographic data is cropped, rescaled differently along each axis, simplified, and reconciled with game blocks. Some Little streets are partial or obstructed by authored buildings; the GPS and AI use the major road network only. Many buildings, road widths, bridge approaches and the surrounding suburbs are approximate. Route 35 trams stop for signals and vehicles; the tram route is a game approximation. The original and Melbourne-themed art assets remain included. See [data attribution](data/ATTRIBUTION.md) for sources, licence and transformations. Open `gta/index.html` directly, or serve the game from the repository root:

```sh
python3 -m http.server 8000 --directory gta
```

Visit `http://localhost:8000/`. No installation, build, or external asset server is needed. Progress and settings are saved in browser storage when available. The top-down Melbourne survey revision uses its own save slot; the isometric revision save is preserved separately. Use the same browser and address to continue a game.

## Play

Press **E** beside a vehicle to enter or mount it (and **E** again to exit or dismount). Press **E** beside the red coupe, then hold **W** to drive east. On foot, movement keys and the touch stick follow the screen directions. Your first stop is the garage. Gold markers track jobs, and a manually placed map pin overrides the route in cyan. Clear it on the map or reach it to restore job directions.

| Action | On foot | Driving |
| --- | --- | --- |
| WASD or arrows | Move | W/S accelerate or brake into reverse, A/D steer |
| Shift | Sprint | Boost while accelerating |
| Space | Punch | Handbrake / drift |
| E | Take a nearby car | Get out |
| F | Visit a shop | Use a garage or take a fare in a stopped taxi |
| Click the street | Aim a punch | Honk (also H) |
| M / Esc | Map / pause | Map / pause |

Touch controls appear automatically on touch devices and can be toggled in Settings. Tap the minimap to navigate. **Pause → Restart job** returns you to Southbank without losing completed jobs or upgrades.

Cyan rings mark temporary street opportunities. Stop nearby and press **F** (or tap the service button): take a timed coffee run, tourist trip or market delivery in any car, or help a stranded driver. The story resumes afterward. Active delivery jobs are saved; unattended opportunities expire. Taxi fares remain available separately.

Find the postcard icons at Melbourne landmarks for a collection bonus. Cyan ride icons on the map mark discoverable cars, shared motorcycles and bicycles; the parked shared two-wheelers can be mounted without a wanted level. Cyclists and motorcyclists also ride through traffic: approach one and press E to hijack it (this attracts police). Bicycle side-job deliveries earn a $150 bonus. Discover the Laneway Coupe and Delivery Utility, and visit a garage for the new all-weather tyre upgrade. Rain periodically reduces grip; traffic slows during rush hour. Route 35 trams stop for traffic and signals and can obstruct the player. At three wanted stars, watch for temporary patrol-car roadblocks. All of these systems are gameplay approximations, not real-time Melbourne data.

You can leave the route to explore. Lose pursuing patrols to clear your wanted stars, hit pink ramps at speed, look for cash stashes, and visit markets, motels and diners on foot. After the fifth story job you can keep playing courier runs.

## Checks

Run the simulation tests from the repository root with Node.js 18 or newer:

```sh
node --test gta/tests/game.test.cjs
```

`city.js` and `simulation.js` run without the browser. Rendering lives in `scenery.js`, `actors.js` and `view.js`; scenery is cached and moving actors are depth-sorted; `sound.js` synthesizes the music and effects. `main.js` handles controls, menus, saves and the fixed-step loop. The locally bundled Jersey 10 font is distributed under the license in `fonts/`.

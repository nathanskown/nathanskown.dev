# Dingers under the lights

Release prepared on `feature/dingers-night`, based on `1dccfad6c`.

## Visual review

The baseline already contains the procedural player heads, skin and facial hair options, hand placement and pitching rig, three-dimensional spectators, minor league park tiers, broadcast camera system and ten Career sets. This pass works with those assets. It does not replace the skeleton, introduce downloaded models or change the game simulation.

| View | Issue in the baseline | Change to review |
| --- | --- | --- |
| Batting | The battery can cover the bottom of the zone during selection. | Hide the catcher and umpire immediately when looking through them. Retain the catch at the end of a taken pitch. The plate lens, input area and timing are unchanged. |
| Portraits | Bright eyes and a busy background compete with the face. | Darker iris edges, softer shadows around the eyes and jaw, lower three-quarter framing, stronger background defocus and no fading crew behind the batter portrait. Reset focus when cutting to gameplay. |
| Equipment | Hard highlights make leather and protective gear look alike. | Glove grain and polished leather highlights, helmet reflections, finer uniform detailing. |
| Field | Saturated turf and heavy corner darkening distract from play. | Cooler greens, mower marks, less vignette, dusk color near the horizon and warmer key lighting against cool fill. |
| Ballpark | Distant seats merge into bands. The wide celebration could lose the field behind a placard. | Adjust distant shading, stair lights, fan colors and timing, raise the celebration camera, anchor light towers and add big-park fascia accents. Wide-angle seat distortion is still visible at the sides. |
| Broadcast | Warm-up shots leave space around the pitcher. Graphics lack contrast over busy backgrounds. | Tighter mound view, higher-contrast score and count, name graphics and result presentation. |
| Motion | Waiting players can look synchronized. | Individual fielders shift weight and glance around. The pitcher breathes into the set. Pitcher breathing ends by 15% of the windup. The idle bat waggle eases out before release. A rounded elbow contour softens the forearm transition. Reduced motion suppresses the added movement. |
| Career | The new pick can obscure the draft text. An office chair intersects a standing pose. | Revised name wall, separate club caption and conditional chair. Lateral camera drift on eligible wides and light particles in selected interiors. Existing scene duration and skip controls remain intact. |
| Navigation | The Career action competes with the hero art. | Darker backdrop, clearer gold action, selected tab treatment, quote and decision styles, compact spacing on short screens. |

## Keeping the game stable

The simulation, scoring, daily seed, opponent data, save format, career economy and progression are untouched. The new shader detail is procedural. Leather grain and scene particles skip the economy path. The renderer defers the sky until after opaque geometry and before transparent draws, allowing the depth buffer to reject hidden sky pixels. The eight changed CSS and JavaScript files total 209,679 bytes under individual gzip compression compared with 206,047 before, a 3,632 byte increase. This measures transfer size only.

### Repeatable checks

Run from the repository root with Node, Chromium and Python Playwright installed.

```sh
node tools/dingers-test.cjs
node tools/dingers-career-audit.cjs
node tools/dingers-career-cohort.cjs
node tools/dingers-journey-test.cjs
node tools/dingers-graphics-test.cjs
python tools/dingers-browser.py
python tools/dingers-journey-browser.py
python tools/dingers-journey-browser.py --webgl
python tools/dingers-visual.py /tmp/dingers-review --sets --pitch
```

The graphics test covers 870 setups in ten locations and the placement of 42 story cards. It checks the delivery against the original release pose with both handednesses and both runner states. Geometry checks cannot establish that every possible costume and pose combination is free of clipping.

The browser layout check opens Player, Club, Stats, Feed, More and Home in a seeded Career. It checks for horizontal overflow at 320×568, 375×812, 390×844, 430×932, 740×360, 768×1024, 1366×768 and 1920×1080. These are emulated viewports. The capture tool runs a local game with an isolated browser profile, takes two phone screenshots, then hides the interface for full-frame camera studies. The optional pitch samples the delivery at explicit intervals. Frame readback takes place on the CPU renderer and includes shader startup and synchronization. It does not predict a device frame rate. The isolated game server does not serve the parent site's favicon or highlights script.

## Priorities before public release

1. Check consecutive cold and warm pitches on a physical iPhone and midrange Android. Measure frame times through ball release and contact, heat over a full game, and recovery after backgrounding. Use a real GPU for this decision.
2. Watch the upper-deck edges on celebration and orbit cameras. The remaining elongated distant spectators are most apparent when the camera looks along a seating section. The release extends the existing low-detail 3D tier into wide shots without increasing the vertex budget. Economy mode retains its previous cutoff.
3. Inspect swinging hands, shoulder seams and facial hair at the extremes of player height and build. The close camera can expose faceted joints. Check both batter sides.
4. Compare Rookie through MLB entrances, postseason celebrations and the busiest fireworks with reduced motion and low graphics enabled, then check the integrated website shell and cached asset versions.

## Results

The gameplay suite, Career audit, cohort simulation, journey suite, graphics checks and both fallback browser suites passed. On Chromium with SwiftShader the WebGL journey check timed out twice on the reload after a pitch at the default 45 seconds. A temporary copy with a 180-second allowance passed the same assertions, including a single saved pitch after reload and all seven results after simulation. The repository retains the original timeout. Software renders shared two CPU cores and took seconds per frame with synchronous readback. Do not use them to infer a performance improvement or real-time mobile readiness.

The separate offline review gallery passed image loading and selection checks for all 12 pairs at 320 and 1366 pixels wide. The motion sample uses 15 rendered poses at eight samples per second and holds the last frame.

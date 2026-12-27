# SKYFORGE · 苍穹铸翼

[简体中文](./README.md) | English

A **3D carrier-borne dogfight and fighter-design game** built with nothing but HTML, CSS and vanilla JavaScript: design your own jet in the hangar, launch from an aircraft carrier at sea, climb through the cloud layer and dogfight enemy squadrons above the clouds. It ships with a **detection radar, one-key automatic enemy search that slews the nose / guns onto the target, and a Cobra manoeuvre that breaks enemy gun locks**, plus day / night modes, three difficulties, critical-part hit rules, independent hit / kill records, local history statistics and one-click sharing.

- **Open locally and play**: double-click `index.html` — no server, no build step, no network needed.
- **Repository**: <https://github.com/flyfox-game/plane> (the GitHub icon in the top bar and the link at the bottom of the main menu open it in a new tab).
- **Zero dependencies**: no third-party libraries, no CDN, no npm packages, no image / audio / model assets. Every 3D frame is produced by a custom Canvas 2D software renderer, every sound and piece of background music is synthesised live with Web Audio, and fonts are embedded as base64 in `styles.css`.
- **Design documents**: see [ARCHITECTURE.md](./ARCHITECTURE.md) (English) and [ARCHITECTURE.zh-CN.md](./ARCHITECTURE.zh-CN.md) (Chinese).

![SKYFORGE main combat screen](./plane-game-page.png)

![Main menu · day](./assets/screenshots/menu-day.png)

![Main menu · night](./assets/screenshots/menu-night.png)

## Table of Contents

- [Quick Start](#quick-start)
- [Controls](#controls)
- [Original Requirements](#original-requirements)
- [Requirements Traceability](#requirements-traceability)
- [Gameplay Rules](#gameplay-rules)
- [Aircraft Design: Three Airframes and Four Liveries](#aircraft-design-three-airframes-and-four-liveries)
- [Three Difficulties and Enemy Counts](#three-difficulties-and-enemy-counts)
- [Launch Sequence: Carrier → Clouds → Dogfight](#launch-sequence-carrier--clouds--dogfight)
- [Detection Radar, One-Key Auto-Find and Cobra Manoeuvre](#detection-radar-one-key-auto-find-and-cobra-manoeuvre)
- [Day / Night Modes and Visual Design](#day--night-modes-and-visual-design)
- [Audio Design](#audio-design)
- [3D Rendering Implementation](#3d-rendering-implementation)
- [History Statistics and Sharing](#history-statistics-and-sharing)
- [File Structure and Architecture](#file-structure-and-architecture)
- [Automated Tests](#automated-tests)
- [Local Data, Clearing and Privacy](#local-data-clearing-and-privacy)
- [Fonts, Assets and Licences](#fonts-assets-and-licences)
- [Development Rules](#development-rules)

## Quick Start

1. Double-click **`index.html`** (or drag it into a browser window). Keep `styles.css` and `game.js` next to it. Desktop Edge / Chrome are recommended; touch devices are supported as well.
2. In the hangar panel choose an airframe, a livery and a difficulty, then press `Enter` or click **LAUNCH**.
3. Your fighter rolls down the carrier deck, lifts off, climbs into the cloud bank and breaks out above it after about 4.15 seconds. The detection radar immediately provides bearings and turn guidance to every hostile.
4. Press `F` or click **ONE-KEY FIND** on the HUD to let the aircraft find the nearest enemy and slew its nose / gun line and reticle onto it; once locked, hold the left mouse button or `Space` to fire. When an enemy has a firing solution, press `C` or click **COBRA** to break every enemy lock and evade incoming shells.

- Playing **does not** require Node.js, npm, any package or an internet connection. `index.html` references only `styles.css` and `game.js`; fonts are embedded so `file://` works without CORS issues.
- Browser autoplay policies require one click or key press before sound starts (clicking the canvas, a difficulty card, the day / night switch or LAUNCH all work). After unlocking, **background music** runs throughout the menu, carrier launch, cloud climb, dogfight, pause and result screens.
- Any static file server also works (for example `python -m http.server 8000`).

## Controls

| Input | Action |
| --- | --- |
| Move the mouse / drag on touch | Move the reticle and steer the nose: moving the cursor away from the screen centre turns harder. Bring the reticle near an enemy to auto-lock it and reveal the `◆` lead marker |
| Arrow keys or `W` `A` `S` `D` | Keyboard aiming and steering (reticle follows the key offset) |
| Hold left mouse button / `Space` | Fire the nose cannon continuously; shells converge along the reticle line with muzzle flash, tracers and sound |
| `F` or HUD **ONE-KEY FIND** button | **One-key auto-find and aim**: selects the nearest (or currently locked) enemy, turns the nose / guns and reticle onto it, and keeps lock. It never fires automatically. When the target is destroyed it automatically switches to the next nearest enemy; press `F` again, click the button again, press any steering key or drag on touch to return to manual control |
| `C` or HUD **COBRA** button | **Cobra manoeuvre**: pitches the nose sharply upward to almost vertical, bleeds speed, breaks every enemy gun lock and clears all enemy shells in flight; recovers automatically after 1.45 seconds, 5-second cooldown. Auto-find is cancelled first if active |
| `P` / `Esc` | Pause / resume. The pause dialog also lists the full control guide; arrow keys cycle its buttons, `Enter` confirms |
| `N` or Day / Night switch | Toggle **day / night** mode; sky, sun / moon, stars, sea, clouds, carrier lights, HUD and music arrangement transition smoothly |
| `M` or Sound button | Mute / unmute everything. Muting only closes the master gain; music scheduling keeps running |
| `L` or HUD **LOG** button | Open the **Flight Log** (statistics, leaderboard, history list, clear records, share career). Pressing `L` in combat pauses first and opens the log; closing it leaves you on the pause dialog |
| `H`, top-bar **Help** (说明) button or the menu **Flight Manual** link | Open the **Flight Manual** dialog with four quick-reference groups: hangar keys, dogfight controls, global keys and rules. Opening it lowers the background music automatically and pauses the game when in combat; close with `Esc` / `H`, a backdrop click or **Got it** to restore the volume and return to the screen underneath (the pause dialog in combat) |
| Main menu `←` `→` or `1` `2` `3` | Select **Easy / Medium / Complex** difficulty |
| Main menu `Q` / `E`, `C` | Cycle airframes and liveries (`C` cycles liveries in the menu and triggers the Cobra manoeuvre in combat) |
| `Enter` | Start from the menu; resume from pause; activate the focused button on result dialogs (default "Fight Again") |
| Arrow keys on result / pause dialogs | `←` `→` (and `↑` `↓`) cycle focus through the bottom buttons with a clear outline; `Enter` or `Space` activates the focused button; on the result dialog `R` starts another sortie and `Esc` returns to the hangar; on the pause dialog `P` / `Esc` resumes |
| Menu footer guide | The hangar panel ends with an in-game guide grouped as Hangar / Dogfight / Global (plus a touch row on phones); the combat HUD keeps a key quick reference and `H` (or the top-bar Help button) opens the full Flight Manual dialog at any time |
| Touch | Drag on the scene to aim; round **COBRA** and **FIRE** buttons at the lower right |
| GitHub icon / menu footer link | Opens <https://github.com/flyfox-game/plane> in a new tab |

## Original Requirements

The initial brief, kept verbatim in Chinese (formatted as a list):

在当前目录下生成一个单机网页版的飞机设计游戏，要求如下：

1. 有白天模式与黑夜模式
2. 不需要额外依赖，在浏览器中即可直接运行
3. 有简单、中等、复杂三种难度，不同难度的地方飞机数量不一样
4. 本机分数默认值为100，击中飞行员、座舱或燃油系统后，游戏立即结束，击中其他部分后分数值减少50
5. 分数值减到0后游戏结束
6. 本地击落或击中其他飞机后，单独记录其击中飞机数量信息，不与分数值绑定
7. 本地飞机一开始从海上的航母起飞，飞入云层后遇见敌机
8. 从飞机机头发射炮火，发射子弹、击中其他飞机时、本机被击中时都要有相关提示音效
9. 游戏全程要有背景音乐
10. 页面上要有github链接，指向 <https://github.com/flyfox-game/plane>
11. 要能统计与分享历史记录
12. 要以3D或4D视角展示格斗场面，同时本机要具有瞄准功能
13. 仿照同级目录下的shooting添加中英文版的设计文档与说明文档
14. 不能主动提交并推送代码，除非用户手工要求

English translation — build a single-player browser-based aircraft design game in the current directory, with the following requirements:

1. Day mode and night mode.
2. No extra dependencies; runs directly in a browser.
3. Three difficulties — Easy, Medium and Complex — with a different number of enemy aircraft in each.
4. The player's score starts at 100. Hitting the pilot, cockpit or fuel system ends the game immediately; hitting any other part reduces the score by 50.
5. The game ends when the score reaches 0.
6. Hits and shoot-downs of other aircraft are recorded separately as a hit count, independent of the score.
7. The player's aircraft starts by taking off from an aircraft carrier at sea, flies into a cloud layer and then meets enemy aircraft.
8. Fire is emitted from the aircraft nose; firing, hitting other aircraft and being hit all have sound cues.
9. Background music plays throughout the game.
10. The page contains a GitHub link pointing to <https://github.com/flyfox-game/plane>.
11. History records can be summarised and shared.
12. The dogfight is shown in a 3D / 4D view and the player aircraft has an aiming function.
13. Add Chinese and English design and readme documents modelled on the sibling `shooting` project.
14. Do not proactively commit or push code unless the user explicitly asks.

Additional requirements added after the initial brief (all implemented; see [Requirements Traceability](#requirements-traceability)):

- Add a detection system that guides the player and shows where enemies are, so the aircraft never flies blindly.
- Add an enemy-finding feature to stop the player flying blindly.
- Add a one-key feature that automatically finds an enemy and points the gun nose at it.
- Bottom buttons of the score-depleted dialog must be switchable with the arrow keys.
- Add a Cobra manoeuvre to evade enemy gun locks.
- Reshape the player aircraft into more realistic fighter-jet styles.
- Adjust the background music (currently a fast 150 BPM driving arrangement).

## Requirements Traceability

| # | Requirement | Implementation |
| --- | --- | --- |
| 1 | Day mode and night mode | Top-bar segmented button or `N`; sky, sun / moon, stars, sea, clouds, carrier lights, exhaust, HUD, dialogs and music arrangement all switch together; the 3D palette cross-fades over ~0.85 s and the choice persists |
| 2 | No extra dependencies, runs directly in a browser | Pure native HTML / CSS / classic JavaScript (no ES modules, no fetched assets); double-click `index.html`. Tests assert zero external network requests |
| 3 | Easy / Medium / Complex difficulties with different enemy counts | Total enemies are **4 / 8 / 12**; simultaneous caps are 2 / 3 / 4; agility, fire rate, spread and critical-hit weights also increase |
| 4 | Own score starts at 100; hitting pilot, cockpit or fuel system ends the game immediately; other parts −50 | Every run starts with `START_SCORE = 100`. `pilot` / `cockpit` / `fuel` are critical: an immediate "AIRFRAME LOST" result with no −50. `wing` / `engine` / `tail` / `fuselage` deduct 50 points with HUD, effects and alerts |
| 5 | Game ends when the score reaches 0 | First non-critical hit takes 100 → 50, the second takes 50 → 0 and immediately ends with "SCORE DEPLETED". `applyPlayerHit` is the single entry point for damage |
| 6 | Hits / shoot-downs of other aircraft are recorded separately and not tied to the score | Every bullet hit increments `hits`; a destruction also increments `kills`. Neither changes the score. Both are shown separately in the HUD, result dialog, history records, statistics and share text / poster |
| 7 | Player launches from an aircraft carrier at sea, flies into clouds and then meets enemies | A 3D carrier floats on the ocean: deck roll (0–1.8 s) → lift-off and climb (1.8–2.72 s) → cloud entry / white-out (2.72–4.15 s) → break out and meet enemy formations. No enemy exists before the cloud phase ends |
| 8 | Nose gun fire, with sounds for firing, hitting enemies and being hit | Bullets spawn at each airframe's nose muzzle coordinates (`muzzles`, local z > 4.3) with muzzle flash and tracers. `fire`, `hitEnemy` (with kill explosion layers) and `playerHit` (with critical shatter / depletion layers) are synthesised independently |
| 9 | Background music throughout the game | After the first interaction a fast 150 BPM, 16-step real-time sequencer (8-bar theme loop) keeps scheduling in menu, launch, dogfight, paused (ducked) and result states, changing harmony, melody and filtering with scene and day / night; muting does not stop scheduling |
| 10 | GitHub link to https://github.com/flyfox-game/plane | The top-bar `.github-link`, the menu footer, share text and poster footer all point to that exact URL; the top-bar link uses `target="_blank" rel="noopener noreferrer"` |
| 11 | Statistics and sharing of history records | Up to 50 records are stored locally. The Flight Log shows six aggregate statistics, a local TOP 5 leaderboard and the history list. Run or career posters (1080×1440 PNG), share text, PNG download, clipboard copy and native share are all produced locally |
| 12 | 3D / 4D dogfight view and player aiming | A custom Canvas 2D software 3D pipeline (perspective projection, near-plane clipping, back-face culling, lighting, fog, depth sorting, billboard clouds, tracers), a chase camera banking with the aircraft, reticle, auto lock brackets, lead marker `◆`, off-screen direction arrows and the detection radar |
| 13 | Chinese and English design and readme documents modelled after `shooting` | `README.md` / `README.en.md` and `ARCHITECTURE.zh-CN.md` / `ARCHITECTURE.md` mirror the sibling `shooting` project and cover every added feature |
| 14 | Never commit or push unless the user explicitly asks | No `git init`, `git commit` or `git push` was run during development; commits / pushes only happen when the user explicitly requests them (see [Development Rules](#development-rules)) |
| Added | Detection system that tells the player where enemies are so they never fly blind | Bottom-centre detection radar: nose-up, R 260 m, sweep, range rings, heading triangles for hostiles, highlighted locked / nearest target, plus text such as "front-right 79 m / turn right 17° · high +140 m". Off-screen hostiles get bearing arrows with distance and the guide target is highlighted. The radar is also active on standby during launch |
| Added | One-key automatic enemy search that points the guns at the target | `F` or HUD **ONE-KEY FIND**: picks the nearest / locked hostile, maps its projected position onto the reticle and lets the flight model steer the nose / guns onto it; turns at full deflection when the target is off-screen or behind. Keeps tracking, switches to the next target after a kill, returns to manual on steering keys / `F` / button / touch drag, and never fires automatically |
| Added | Cobra manoeuvre to evade enemy gun locks | `C`, HUD **COBRA** button or touch button: over 1.45 s the nose pitches up to about +0.98 rad while speed drops to 32%, gliding along the original momentum vector with white wingtip vortices. Triggering clears all enemy shells in flight, cancels every enemy burst and delays re-acquisition (fire timers ≥ 1.75–2.5 s, global burst cooldown ≥ 1.65 s); enemies cannot start bursts or locks while it runs. 5-second cooldown; the button shows "Manoeuvring / Cooldown x.xs" |
| Added | Arrow-key navigation of the bottom buttons on the score-depleted dialog | Result dialogs (including "SCORE DEPLETED") manage focus explicitly: opening focuses "Fight Again"; `←` `→` `↑` `↓` (and `A/D/W/S`) cycle through the bottom buttons with a high-contrast outline and wrap around; `Enter` natively activates the focused button. A key hint is shown on the dialog, and the pause dialog uses the same navigation |

## Gameplay Rules

- **Hull score**: starts at **100** each run and never goes below 0. Only enemy shell hits change it; hitting or destroying enemies never awards or removes score.
- **Critical parts**: `pilot`, `cockpit` and `fuel system`. Any hit on one of them **ends the run immediately** with "AIRFRAME LOST"; the −50 penalty is not applied and the score stays at its pre-hit value.
- **Other parts**: `wing`, `engine`, `tail`, `fuselage`. A hit deducts **−50** and triggers a red damage flash, score shake, alert and hit sound. 100 → 50 continues the fight; a second non-critical hit reaches 0, which **ends the game** with "SCORE DEPLETED".
- **Player part roll**: when an enemy shell hits the player, the hit part is rolled from the difficulty's weight table (see [Three Difficulties](#three-difficulties-and-enemy-counts)). Enemy aim includes random dispersion, so manoeuvring, one-key find jinks and especially the Cobra manoeuvre reduce the chance of being hit. During a Cobra all in-flight shells are cleared and enemies cannot fire, so no damage can occur.
- **Hits and kills**: every player shell that hits an enemy adds 1 **hit** (`hits`); if it strikes a critical part or consumes the last of the enemy's 2 structure points it also adds 1 **kill** (`kills`). Both are fully decoupled from the score and displayed separately in the HUD, result dialog, history and share poster.
- **Enemy part classification**: the first surface contact point of the bullet segment with the enemy sphere is transformed into enemy local space — central front (`z > 2.25`) is cockpit, top (`y > 1.0`) is pilot, belly (`y < −1.25`) is fuel system (all critical: instant shoot-down); wings, tail, engine and fuselage are non-critical and consume 1 of 2 structure points. Head-on cockpit hits are often one-shot kills; dead-astern shots hit the tail and usually need two hits.
- **No collisions**: enemy aircraft do not ram the player; all damage comes from enemy cannon shells. Being painted by an enemy raises a red "Locked · press C for Cobra" warning with an audible alert.
- **Victory / defeat**: destroying every hostile immediately wins ("ALL HOSTILES DOWN"); a critical hit or zero score ends the mission. Each finished run is appended to local history with its leaderboard rank and new-record flag.
- **Pause**: `P` / `Esc` or the pause button freezes game time, enemies, shells, cooldowns and effects; music is ducked but scheduling continues. Hiding the tab pauses automatically.
- **Dialogs**: pause offers Resume, Restart, Flight Log and Hangar; the result dialog offers Fight Again, Share, Flight Log and Hangar, all reachable with arrow keys and `Enter`.

## Aircraft Design: Three Airframes and Four Liveries

The hanagar panel offers three airframes and four liveries; choices are saved immediately and the 3D showcase rebuilds its mesh and colours live. All three were rebuilt as modern fighter silhouettes: smooth 10-sided fuselage with a dark radome and dorsal spine, framed bubble canopy, shaped intakes with dark openings and lips, blended LERX strakes, swept / delta wings split into main skin and coloured flaps with tip identification bands, pylons with modelled air-to-air missiles, engine nozzles with glowing cores, and undercarriage.

| Airframe | Role | Speed | Agility | Fire interval | Hit radius | Design features |
| --- | --- | --- | --- | --- | --- | --- |
| **FALCON 隼式** | Balanced multirole | 56 | 1.00 | 0.125 s | 4.5 | Single-engine lightweight fighter: chin intake, bubble canopy, cropped-delta wing, single tall tail, nose pitot probe, wingtip and underwing missiles, centreline drop tank |
| **ARROW 箭式** | Light interceptor | 59.5 | 1.16 | 0.115 s | 4.2 | Single-engine canard delta: forward bubble canopy, IRST sensor ball, twin side intakes, canards, large delta wing, tall swept single tail, ventral fins, wingtip / underwing missiles |
| **TITAN 雷式** | Heavy gun platform | 53 | 0.88 | 0.105 s | 5.0 | Twin-engine heavy fighter: twin intakes, twin engine nacelles and 12-sided nozzles, broad wing, twin canted tails, IRST ball, four heavy underwing missiles |

| Livery | Colours | Notes |
| --- | --- | --- |
| AZURE 海隼蓝 | Pale silver / navy / signal orange | Default carrier fighter scheme |
| CRIMSON 赤焰红 | Ivory / crimson / amber gold | Warm high-visibility scheme |
| AURORA 极光青 | Ice white / deep teal / yellow | Cool technology scheme |
| OBSIDIAN 曜石黑 | Graphite / midnight / fluorescent orange | Low-visibility scheme, striking at night |

- Every difference is real: speed feeds movement and lead computation, agility scales turn rates, fire interval sets cannon cadence, and hit radius participates in enemy shell collision. All airframes start at 100 points on every difficulty.
- `Q` / `E` cycle airframes; `C` cycles liveries in the menu; clicking cards works too. Preferences persist across reloads.

## Three Difficulties and Enemy Counts

| Difficulty | Total enemies | Max active | Enemy speed | Turn rate | Burst interval | Spread | Shell speed | Respawn delay | Critical weight |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **Easy ROOKIE 简单** | **4** | 2 | 29 | 0.80 | 2.6–3.6 s | 0.145 rad | 178 | 1.70 s | 14% |
| **Medium VETERAN 中等** | **8** | 3 | 33 | 0.96 | 2.2–3.05 s | 0.125 rad | 190 | 1.40 s | 18% |
| **Complex ACE 复杂** | **12** | 4 | 36 | 1.12 | 1.85–2.65 s | 0.125 rad | 202 | 1.00 s | 22% |

- **Enemy counts differ by difficulty**: Easy 4, Medium 8, Complex 12. The HUD "HOSTILES x / total" counter and pip strip always reflect the remaining aircraft. Destroyed aircraft are replaced after the respawn delay until every enemy has spawned and been destroyed.
- **Formation**: same-wave enemies are spread laterally by slot (Easy ±24, Medium −48/0/+48, Complex −64.5/−21.5/+21.5/+64.5) and staggered in altitude, appearing 108–176 units ahead. Later slots start firing about 0.62 s later and a 0.52 s global burst cooldown prevents alpha strikes.
- **Player hit-part weights** (`PLAYER_HIT_TABLES`):

| Difficulty | Pilot | Cockpit | Fuel | Wing | Engine | Tail | Fuselage |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Easy | 3.5% | 5% | 5.5% | 28% | 16% | 18% | 24% |
| Medium | 4.5% | 6% | 7.5% | 25% | 16% | 18% | 23% |
| Complex | 6% | 7.5% | 8.5% | 23% | 16% | 17% | 22% |

- Every difficulty keeps the same rule structure: one non-critical hit is survivable, a second ends the run, and any critical hit ends it immediately. Difficulty scales enemy quantity, simultaneous pressure, fire density, accuracy and critical-hit odds.

## Launch Sequence: Carrier → Clouds → Dogfight

| Phase | Time | Scene and behaviour | HUD / radar |
| --- | --- | --- | --- |
| `carrier` deck roll | 0 – 1.8 s | The fighter starts at the stern of the carrier deck (height 10.8, z = −34) with gear down and accelerates toward the bow; the chase camera shows the island, mast, deck-edge lights, parked jets, wake and ocean | "CARRIER LAUNCH" · radar "shipborne radar standby" |
| `climb` lift-off | 1.8 – 2.72 s | Gear retracts, the jet climbs and accelerates along a smooth S-curve while the carrier falls behind; a cloud wall approaches ahead | "CLIMBING" · radar "searching above clouds" |
| `clouds` cloud transit | 2.72 – 4.15 s | Enters the 70–168 altitude cloud band; cloud sprites plus altitude-driven white veil fill the view with a whoosh; no enemies exist yet | "THROUGH CLOUDS" · radar "cloud transit, scanning" |
| `combat` above the clouds | ≥ 4.15 s | At altitude 212 the jet breaks out, the first enemy formation spawns immediately, music switches to the combat arrangement and control passes to the player | "DOGFIGHT" · radar lights up with contacts, bearings, distances and turn guidance |

- Timing constants live in `INTRO` (`rollEnd: 1.8`, `climbEnd: 4.6`, `cloudStart: 2.72`, `cloudEnd: 4.12`, `combatStart: 4.15`); `cloudDensityAtAltitude(y)` fades in over 70–104 and out over 136–168.
- `_spawnEnemy()` is never called before the cloud phase, so tests can assert that no enemy exists before entering the clouds and that enemies appear only after breaking out.
- Every new run or restart replays the complete carrier launch → climb → cloud sequence.
- Combat arena: centre `(0, 212, 430)`, soft horizontal radius 330 (hard limit 520 pulls the jet back), altitude 176–366.

## Detection Radar, One-Key Auto-Find and Cobra Manoeuvre

### Detection Radar

- Bottom-centre HUD canvas, always **heading-up**, range 260 m: sweep trail, range rings, crosshair, bearing ticks, forward field-of-view wedge, player triangle, enemy heading triangles.
- **Guide target**: the currently auto-locked enemy if any, otherwise the nearest hostile. It gets a pulsing ring, dashed line and the theme highlight colour (amber by day, cyan by night); contacts outside 260 m clamp to the rim at reduced opacity.
- **Text guidance**: region (`ahead / front-left / front-right / rear-left / rear-right / left / right / behind`) and distance; turn instruction (`hold course`, `turn right 34°`, `turn left 118°`, `turn around 156°`); altitude difference (`high +140 m`, `low −80 m`, `altitude close`); locked / finding text (`locked · 96 m`, `follow ◆ lead and fire`, `find · locked 80 m`) and Cobra text (`Cobra 1.4 s / evading · enemy lock broken`).
- **Off-screen arrows**: every hostile outside the viewport gets a canvas direction arrow and distance; while unlocked the nearest hostile uses a larger theme-coloured arrow labelled "GUIDE xxx m" with a pulsing ring.
- The radar is active from launch, showing standby / searching text so players learn to use it immediately.

### One-Key Auto-Find and Aim (`F` / HUD button)

- Click **ONE-KEY FIND F** on the radar panel or press `F`: the button highlights as "FINDING", and the radar, reticle and alert react.
- Target choice: the currently manually locked enemy if present, otherwise the nearest living enemy; when a target is destroyed it automatically switches to the next nearest hostile until the sky is clear or the player cancels.
- Steering and aiming:
  1. When the target is in front of the camera, its screen projection is converted to a reticle offset `(nx, ny)`. The normal flight controller turns reticle offset into yaw / pitch rates and roll, so the nose and guns slew onto the target, the reticle stays on it and auto-lock engages (`FIND · LOCKED · VULTURE 01 · 96 m`).
  2. When the target is behind or outside the view, the controller applies full-deflection yaw and pitch from the `atan2` bearing / elevation error until the target enters view and switches back to projection tracking.
  3. The player still fires manually with left mouse / `Space`; auto-find never fires for you and never alters hit or damage rules.
- Cancellation: press `F` again, click the button again, press any steering key / `WASD` (immediate manual control with the previous mouse reticle restored), drag on a touch screen, trigger the Cobra, pause, finish the sortie or run out of hostiles.

### Cobra Manoeuvre (`C` / HUD button)

- Over 1.45 s analytic curves drive the aircraft:
  - **Pitch**: rises quickly to about +0.98 rad during 0–0.26 (above the normal flight limit), holds through 0.26–0.62 and returns smoothly to the pre-manoeuvre pitch by the end; yaw stays fixed, roll wobbles slightly.
  - **Speed**: drops from cruise speed to 32% (about 17.9) over the first 42%, holds until 72% and recovers by the end.
  - **Trajectory**: moves along the momentum vector captured at trigger time instead of the nose direction, producing the classic “nose high, airframe carried forward” Cobra; white wingtip vortices trail throughout.
- **Evasion mechanics**: at trigger time every in-flight enemy shell is cleared, every unfinished enemy burst is cancelled (`burstLeft = 0`) and enemy fire timers are pushed to at least 1.75–2.5 s (global burst cooldown ≥ 1.65 s). While the Cobra is active enemies cannot start bursts or locks; even injected debug shells are cleared in the same frame without collision. Auto-find is cancelled first, the reticle hides, and the HUD button shows "Manoeuvring x.xs".
- **Cooldown**: 5.0 s from trigger. After recovery the button shows "Cooldown x.xs" and is disabled until zero. Pressing `C` or the button during cooldown reports the remaining time.
- **Sound**: the `cobra` cue layers an upward band-passed airflow sweep, a sawtooth engine drop and recovery, and a two-note lock-break chirp.

### Arrow-Key Navigation on Result Dialogs

- Whenever a result dialog (victory, airframe lost or score depleted) opens, "Fight Again" receives focus and a high-contrast outline. `←` `→` `↑` `↓` (also `A/D/W/S`) wrap focus through the four bottom buttons with a 3 px theme-coloured outline and glow. `Enter` or `Space` triggers the focused button natively — for example, focus "Share" and press `Enter` to open the share modal, or focus "Flight Log" and press `Enter` to open the archive.
- The pause dialog uses the same navigation and focuses "Resume" by default; `P` / `Esc` still resume directly.
- A hint above the buttons states `← → arrow keys switch bottom buttons · Enter to confirm`. Clicking with a mouse clears the keyboard focus marker and restores native behaviour.

## Day / Night Modes and Visual Design

The visual direction is **aviation poster × telemetry cockpit**: day is a clear blue sky and sea with a warm horizon and ivory / signal-orange hangar cards; night becomes a deep indigo sky with stars, a cool moon, ion-cyan exhaust and carrier runway lights.

| Element | Day | Night |
| --- | --- | --- |
| Sky | Blue → cyan → warm apricot horizon gradient, large warm sun halo and disc | Deep indigo gradient, 190 rotating 3D twinkling stars, cratered cool moon with halo |
| Sea | Light-blue distance → deep-teal foreground, sun glitter column, world-space scrolling waves and near crease highlights | Dark blue sea, moon glitter column, same 3D waves |
| Clouds | Warm white tops with blue-grey shade, multi-lobe volumetric puffs (3 cached variants interpolated by theme) | Cool blue-grey cloud puffs; the launch corridor adds dense white veil |
| Carrier | Light-grey hull, segmented deck, pale / yellow markings, window bands and emissive deck lights, foam wake | Cold tones with halos on deck-edge lights, runway lights, island windows and mast beacons |
| Player jet | Bright livery, orange afterburner, red / green navigation lights | Cold-lit livery, cyan ion exhaust, stronger navigation halos |
| UI | Navy glass panels, signal orange `#ff7b36`, sky cyan `#72dcff`, Barlow Condensed numerals | Near-black blue panels `#020617`, ion cyan `#57e3ff`, amber `#ffbf5e`, deeper vignette |
| Music | `C – G – Am – F │ C – G – F – G`, 150 BPM four-on-the-floor drive, bright synth-brass lead, bell-pluck 16th arpeggios and syncopated chord stabs | `Em – C – G – D │ Em – C – Am – B`, same fast drive, lower filter cutoff, darker register, 8th-note groove arpeggios and muted brass |

- Theme switching interpolates every palette channel in `THEME_DATA` through `buildPalette(mix)`; `World.update()` moves `themeMix` to the target over ~0.85 s while CSS variables switch via `html[data-theme]`.
- The sun and moon have separate 3D directions (`sunDir` / `moonDir`) projected correctly with yaw, pitch and roll. The sea polygon extends along the normal of the tilted horizon so no sky gap appears during hard banks.
- Responsive layout: ≥ 1021 px uses a two-column menu and three-zone HUD; ≤ 1020 px switches the menu to a scrollable single column; ≤ 860 px collapses the top bar to icons and compresses hangar cards; ≤ 620 px (portrait phones) moves the radar to the lower left, lifts the Cobra button above it and exposes touch buttons.

## Audio Design

All sound is synthesised at runtime with the Web Audio API; **there are no audio files**. The first click or key press unlocks the `AudioContext`. Main graph: `master(0.86) → DynamicsCompressor → Analyser → destination`; muting only ramps `master.gain` to 0.

### Background Music and Ambience

- **Live sequencer**: 150 BPM high-energy drive, 16 steps per bar (0.1 s per step), 8-bar theme loop (128 steps, about 19.2 s per cycle); `setInterval 45 ms` schedules 0.2 s ahead; the first step starts within 0.08 s of unlocking. Each theme is theme A (bars 1–4) + chorus B (bars 5–8) and carries a complete 8-bar synth-brass melody.
- **Voices and timbres**:
  - Drums: tight sine-sweep kick (156→46 Hz, 0.14 s) + high-pass click, band-pass noise + triangle snare (ghost note on the last beat of every other bar), 16th-note high-pass hats (open off-beats; by day a bright 7200 Hz open hat, by night closed hits), 16th shaker — all hit lengths shortened to match the faster tempo.
  - Bass: saw + half-frequency square through a 720→240 Hz low-pass; 8th-note groove in combat (root → octave → fifth → octave) with 16th pickups on steps 3 / 11, driving 8ths + 16th pickups during launch, sustained root + fifth pickup in menu / result.
  - Bell pluck: triangle fundamental + octave sine shimmer; by day a detuned saw overtone darkens from 2300→560 Hz, by night an octave-down triangle bed plays an 8th-note groove; sent to delay and reverb.
  - Pad: detuned saw triad (±6 cent) at each bar start with a slow 620–1500 Hz low-pass opening.
  - Synth-brass lead `_lead`: detuned saw + triangle through a dynamic low-pass envelope (up to 4.2× fundamental, closing as the note decays), stacked with an octave sine shimmer, with delay / reverb sends.
  - Syncopated brass stab `_stab`: accent on step 6 of every combat bar plus step 14 of odd bars, and in the chorus half and late launch (saw + square through a 1950→820 Hz low-pass).
- **Harmony and day / night**: day `C – G – Am – F │ C – G – F – G` — the lead moves between C major and A minor with 16th arpeggios and open hats; night `Em – C – G – D │ Em – C – Am – B` — E minor, 8th-note groove arpeggios, a 72% lower filter cutoff and lead volume ×0.86.
- **Scenes**: `menu` (bouncy kick on steps 0 / 4 / 8 / 10 + very light snare on 4 / 12, 8th hats and shaker, 8th arpeggio, lead cycles theme A and the tail of B), `intro` (four-on-the-floor kick building bar by bar plus a step-14 push in the last two bars, snare entering in bar 2, 16th hats and shaker, driving bass, arpeggio and lead thickening to 16ths during launch / climb / clouds, chorus stabs from bar 5), `combat` (six kicks per bar on 0 / 4 / 7 / 8 / 12 / 14, snare with ghost note, 16th hats and shaker, 8th groove bass with 16th pickups, 16th arpeggio, full brass lead and stabs), `paused` (scheduler keeps running, gain about 29% and cutoff 560 Hz, long pad and a single bell note only), `over` (half-time kick on 0 / 8 + snare on 8, sustained lead and sparse arpeggio, about 62% gain). Every scene continuously produces background music.
- **Ambience**: two-oscillator low-pass engine whose pitch follows roll, climb, combat and steering, plus band-passed wind noise that rises in clouds and fades in pause / crash.
- **Effects sends**: dotted-eighth delay (3 steps, feedback 0.26) and a 2.1 s procedural impulse-response convolution reverb for the lead, bell arpeggios and stabs.
- **Ducking while the Flight Manual is open**: opening the help dialog (`H` / top-bar Help / menu link) calls `setHelpDuck(true)`, multiplying the music gain of the current scene by `HELP_MUSIC_DUCK = 0.4` (menu 0.44 → 0.176, paused 0.17 → 0.068) and darkening the low-pass cutoff to ×0.7, smoothed over 0.16 s; scheduling and the scene arrangement keep running, and closing the dialog restores the original level.

### Cue Sounds (multi-layer synthesis with pitch / pan randomisation)

| Cue | Trigger | Layers |
| --- | --- | --- |
| `fire` | every player shot | Saw 720→170 Hz band-pass + square 1380→420 Hz high-pass + band-pass noise transient + 165→68 Hz thump |
| `hitEnemy` | every player bullet hit | Metallic square ping 1760→980 Hz + sine 560→220 Hz + high-pass shards + 190→58 Hz thud; critical adds two high chimes; kill adds a 0.58 s low-pass explosion, 128→30 Hz sub, saw sweep and four random crackles |
| `playerHit` | every enemy shell hitting the player | 156→27 Hz sub + 1700→90 Hz explosion noise + saw 96→44 Hz tear + two-tone cockpit alarm; critical adds glass shatter noise, six random shards, 920→210 Hz descending siren and a second explosion; depletion adds a power-down sweep and impact |
| `cobra` | Cobra trigger | Rising airflow band-pass noise, low-pass wake, saw 190→56 Hz drop then 64→142 Hz recovery, 980→520 / 720→420 Hz lock-break chirps |
| `lockOn` / `warning` | new lock / enemy aiming at the player | Triangle 980→1480 Hz double chirp; 760 / 580 Hz square warning beeps repeating every 0.74 s |
| `enemyFire` | enemy burst | Low saw + band-pass noise panned by relative lateral position |
| `start` / `takeoff` / `cloud` | launch, roll, cloud entry | Rising whoosh + thrust + triplets; 1.7 s building airflow and engine; 1.25 s cloud noise sweep |
| `victory` / `defeat` / `radio` | result and comms | Six-note major fanfare / sub explosion + four-note descending motif; short radio squelch + square blip |
| `lockTick` / `click` / `select` / `toast` | UI feedback | Short triangle / sine cues |

- `AudioEngine.sfx(name, opts)` always records `cueCounts` and the latest 60 `sfxLog` entries even before unlock, so tests can verify that fire, hit, player-hit, Cobra and other cues were triggered; after unlocking the tests also read `AnalyserNode` RMS to prove real audio output in every scene.

## 3D Rendering Implementation

No Three.js or any 3D library is used; a software 3D pipeline runs on Canvas 2D (`src/20-render.js`):

- **Coordinates and camera**: world `+X` right, `+Y` up, `+Z` forward; aircraft local `+X` right wing, `+Y` canopy up, `+Z` nose. `makeBasis(pos, yaw, pitch, roll)` builds the local-to-world basis. The chase camera sits behind and above the jet looking along the nose pitch and follows 42% of the roll, leaving about 58% visible bank relative to the frame; it supports FOV changes, hit shake and a HUD offset for the menu showcase.
- **Projection and clipping**: perspective divide; polygons and segments crossing the near plane (0.55) are clipped in camera space with Sutherland–Hodgman; off-screen and sub-pixel faces are culled.
- **Visibility and shading**: back-face culling from camera-space normals (double-sided faces flip); world-normal Y drives hemisphere ambient light plus directional Lambert; emissive faces (nav lights, nozzle cores, window bands) skip lighting and take reduced fog; smooth distance fog blends toward the fog colour, and during cloud transit fog start / end / colour are driven by cloud density.
- **Unified depth sorting**: polygons, billboard sprites (clouds, exhaust, explosions, smoke, glows), 3D line segments (tracers, sparks, shock rings) and decals are sorted far-to-near by camera depth. Larger polygons get a same-colour thin stroke to hide antialiasing seams. The carrier deck top is subdivided into 1.5-unit tiles along Z, with markings submitted as decals with a 1.15 depth bias so the painter's algorithm stays correct.
- **Procedural texture cache**: glow textures cached by (rgb, core); cloud textures cached by quantised theme mix and three lobe variants built from four Gaussian-like radial gradients; smoke textures cached by colour.
- **Direct sky and sea layer**: horizon computed from the camera's horizontal forward and right vectors at infinity so it tilts with any roll; sky gradient, stars, sun / moon halos and discs, sea gradient, horizon-tilted haze, sun / moon glitter columns, world-space wave lines and near crease dashes. The cloud veil and moving wisps are layered on top.
- **World content**: 8 cloud clusters forming the launch corridor, two layers of low cloud sea plus scattered clusters, 9 towering cumulus near combat altitude and 9 far cloud walls. The carrier is assembled from hull, red anti-fouling bottom, tapered bow, deck tiles, island, window bands, funnel, mast and yardarms, radar, close-in weapon mounts, parked aircraft, 30 edge / runway lights and foam wake.
- **Fighter models**: each player jet combines a 10-sided lofted fuselage, dark radome, dorsal spine, framed 8-sided bubble canopy, 6-sided shaped intakes with dark openings, lofted wing / flap / tip-band plates, canards / LERX / stabilators, vertical tails (and ventral fins on Arrow), 12-sided engine nozzles with emissive cores, pylon-mounted missiles with cross fins, drop tank, IRST ball and pitot probe — roughly 500–700 faces per airframe. Two enemy types (Vulture swept-wing single-tail, Shrike delta with wingtip fins) keep their own geometry. Landing gear appears only during the carrier roll.
- **Effects**: `Effects` manages up to about 520 particles — fireballs, smoke, fast sparks, shock rings, muzzle flashes, contrails and Cobra wingtip vortices.
- **Performance budget**: Canvas DPR is capped at 1.5 (1.25 on ultrawide); the renderer culls faces and sprites outside the view and skips far cloud clusters.

## History Statistics and Sharing

- **Automatic records**: every finished run stores timestamp, difficulty, airframe, livery, theme, final score, hits, kills, enemy total, shots, accuracy, duration, result and hit part. Up to 50 records are kept newest-first in `localStorage`.
- **Local leaderboard**: `compareRecords` sorts by **kills descending → hits descending → remaining score descending → earlier date first**. The Flight Log shows TOP 5 with that rule in its heading; the result dialog shows the run's rank and a "NEW BEST" badge (the first run counts when it has any hit or kill).
- **Flight Log (`L` / top-bar Log / menu "View Flight Log")**:
  - Six summary tiles: sorties, total kills, total hits, accuracy, missions cleared (with win rate) and best single-run kills.
  - Local TOP 5 leaderboard: rank tile, difficulty and result, date, hits / score, kills; the current run is outlined and tagged "THIS RUN".
  - Recent sorties: date, airframe and livery, difficulty / result tags, hits / kills / accuracy / time, score on the right.
  - Share Career generates the career poster; Clear Records requires two clicks (the label changes to "Click again to confirm" and resets after 3.2 s).
- **Share Run / Career**:
  - The modal shows a live 1080×1440 Canvas 2D poster preview on the left and, on the right, a Run / Career scope switch, the same share text and Save Poster Image, Copy Text and (when supported) System Share buttons.
  - **Run poster**: embeds a snapshot of the 3D scene taken when the modal opens, tinted with the active day / night theme; shows result title and description, huge final score, new-record / rank / TOP 3 pills, airframe, six statistics (hits, kills, accuracy, duration, airframe, sorties), a career totals panel, date and `github.com/flyfox-game/plane`.
  - **Career poster**: radar rings and a jet emblem as the hero, total kills as the main number, six statistics (sorties, total hits, accuracy, clears, best kills, win rate) and the latest three sorties as a list. Career sharing is disabled when there are no records.
  - Switching theme with `N` while the modal is open redraws the poster and regenerates the PNG. Share text includes difficulty, result, score, hits, kills, duration, airframe, rank / new record, career totals and repository URL.
  - **Save image**: `canvas.toBlob('image/png')` downloaded as `skyforge-run-score<score>-<kills>kill-<YYYYMMDD>.png` or `skyforge-career-<totalKills>kill-<YYYYMMDD>.png`; tests decode the real PNG and verify 1080×1440.
  - **Copy text**: `navigator.clipboard.writeText`, then a temporary read-only `textarea` + `document.execCommand('copy')`, then selecting the `pre` text and asking the user to copy manually; the temporary node is always removed.
  - **Native share**: `navigator.share({ title, text, url, files })` with the PNG file when `navigator.canShare` accepts files; user cancellation (`AbortError`) is silent; a failure with files retries text-only; a text failure falls back to copying.
  - Key isolation: while open, `Enter` does not restart and `L` does not stack the log; `Esc`, close button or backdrop closes. Closing a share opened from the log returns to the log; closing one opened from the result returns to the result. Everything stays on the local machine.

## File Structure and Architecture

```text
plane/
├── index.html                     # Double-click entry page (menu / HUD / dialogs / share canvas)
├── styles.css                     # Built stylesheet with embedded fonts
├── game.js                        # Built classic script (no modules, no third-party dependencies)
├── README.md                      # Chinese readme
├── README.en.md                   # English readme (this file)
├── ARCHITECTURE.zh-CN.md          # Chinese architecture / design document
├── ARCHITECTURE.md                # English architecture / design document
├── plane-game-page.png            # Main combat screenshot
├── assets/
│   ├── fonts/                     # Smiley Sans, Barlow Condensed weights and licence
│   └── screenshots/               # Menu, launch, clouds, day / night combat, results, sharing
├── src/                           # Source files (numeric order is bundle order)
│   ├── 00-config.js               # Constants, difficulties, airframes / liveries, hit tables, palettes, pure helpers
│   ├── 10-audio.js                # Web Audio synth, live music sequencer, ambience and all cues
│   ├── 20-render.js               # Software 3D renderer: projection, clipping, lighting, fog, depth sort
│   ├── 30-models.js               # Procedural meshes: three fighters, two enemies, landing gear and carrier
│   ├── 40-world.js                # Sky / stars / sun / moon / sea, volumetric clouds, carrier and wake
│   ├── 50-effects.js              # Particles, explosions, muzzle flashes, smoke and shock rings
│   ├── 60-game.js                 # State machine, launch sequence, flight / aiming, enemy AI, radar find, Cobra
│   ├── 65-share.js                # Share text builder and 1080×1440 poster renderer
│   ├── 70-ui.js                   # HUD, input mapping, dialogs, arrow-key focus, log and share flows
│   ├── 80-main.js                 # Boot, main loop, resize handling and window.__SKY__ debug API
│   └── styles.css                 # Stylesheet source (font placeholders)
├── tools/
│   └── build.mjs                  # Zero-dependency bundler: src → game.js / styles.css
└── tests/
    └── game.test.mjs              # Zero-dependency end-to-end tests (Node built-ins + DevTools protocol)
```

**Data flow**: `80-main.js` creates `Renderer3D → World → Effects → AudioEngine → Game → UI`, then each frame calls `game.frame(dt)` (state machine, launch sequence, flight control, one-key find / Cobra, enemy AI, collisions, scoring) → `game.render(dt)` (camera, sky / sea, clouds / carrier / entities, effects, sorted flush, lock brackets and off-screen arrows) → `ui.update(dt)` (HUD, reticle, detection radar and button states).

**State machine**: `menu → playing ⇄ paused`, `playing → gameover → playing / menu`, `paused → menu`; within `playing`: `carrier → climb → clouds → combat`. `cobra` and `findAssist` are sub-states layered on combat.

**Build**: `node tools/build.mjs` uses only Node built-ins to wrap `src/00-config.js … 80-main.js` in one IIFE (`game.js`) and inline five fonts as base64 data URIs (`styles.css`). The runtime needs no build.

**Debug API**: `window.__SKY__` exposes `game / renderer / world / effects / audio / ui / logic / share / models` and helpers `getState()`, `startRun(cfg)`, `skipIntro()`, `advance(sec)`, `addTarget(opts)`, `clearEnemies()`, `freezeSpawns(on)`, `setNoEnemyFire(on)`, `aimAtEnemy(id)`, `setAim(nx, ny)`, `toggleFind(on)`, `triggerCobra()`, `hitPlayer(part)`, `spawnEnemyBullet(opts)`, `setScore(v)`, `forceVictory()`, `pause()`, `resume()`, `toMenu()`, `openHistory()`, `openShare(scope)`, `audioRms()` and more. `getState()` reports phase, score, hits / kills, enemies, player pose, camera, aim, lock, find-assist, Cobra, overlays, audio stats and renderer stats.

See [ARCHITECTURE.md](./ARCHITECTURE.md) for layered views, frame timing, formulas, geometry details, audio recipes, UI state and test design.

## Automated Tests

The game itself needs no Node.js; running tests or rebuilding only needs **Node.js 22+** (`node:test`, built-in `fetch` and `WebSocket`) plus a local Edge or Chrome (override with `BROWSER_PATH`). No Playwright or npm packages are used.

```bash
node --test tests/game.test.mjs
```

The suite launches headless Edge / Chrome through the DevTools protocol, opens `file://…/index.html` and drives the real game through 18 end-to-end scenarios:

1. **Offline load and main menu**: zero external requests, embedded fonts, non-blank Canvas, defaults, 4 / 8 / 12 enemy counts in the DOM, GitHub link attributes in top bar and footer, audio locked before first interaction.
2. **Day / night modes**: button and `N` transitions, palette interpolation, theme-color / aria / audio theme sync, persistence and immediate night restore on reload.
3. **Aircraft design**: 12 airframe-livery meshes with face counts and nose muzzle positions, card clicks, `Q/E/C` hotkeys, `1/2/3/←→` difficulty keys and persistence.
4. **Three difficulties**: 4 / 8 / 12 totals, 2 / 3 / 4 active limits, formations ahead, complete wave clears with a real-cannon auto-aim bot and consistent records / cues.
5. **Launch sequence**: starts on the carrier deck with gear down and chase camera; phases strictly `carrier → climb → clouds → combat`; cloud density peak > 0.75; no enemies before cloud exit; enemies spawn at ≥ 4.1 s; radar text changes per phase.
6. **Score and critical rules**: weight sums; first non-critical hit 100 → 50 with HUD, delta, pips, alert and cue; second hit ends as depleted; pilot, cockpit and fuel each end immediately without −50 while score stays 100; non-critical then critical keeps 50; real `spawnEnemyBullet` collision pipeline.
6b. **Arrow-key navigation on result dialogs**: the score-depleted dialog focuses "Fight Again"; `→` cycles Share → Flight Log → Hangar → wrap and `←` / `↑` reverse; focused buttons receive a visible outline; `Enter` on Share opens the share modal and `Enter` on Fight Again starts a new run; the pause dialog supports the same navigation.
7. **Nose cannon and independent statistics**: direct fire verifies the initial bullet position in nose-muzzle local coordinates (z > 4.2); front target locks, loses cockpit on a single critical hit with `hits=1 / kills=1 / score=100`; rear target first loses tail (hit +1, hp 1, no kill), the second hit destroys it; score stays 100 throughout.
8. **Detection radar and one-key find**: non-blank radar pixels, contact count, bearing / turn / elevation text and screen guide; pressing real `F` auto-turns, locks, updates reticle / radar / button text without manual aim; firing destroys the target and ends the assist when no enemies remain; steering keys cancel, HUD button toggles; a target directly behind is found and locked after an automatic turn-around.
8b. **Cobra manoeuvre**: constructs a locked-under-fire state with shells in flight and presses real `C`; verifies shells cleared, burst interrupted, auto-find exited, cues and HUD / radar text; peak pitch > 0.85 rad, minimum speed < 22, enemies trying to fire still deal zero damage, injected shells vanish, score stays 100; pitch and speed recover after 1.45 s and cooldown begins; pressing `C` during cooldown is rejected with a toast; ready again after cooldown; the HUD button triggers it too.
9. **Pause / resume / mute**: `P`, `Esc` and the button, frozen time and enemy positions, muted `advance`; `M` key mute state and labels; pause → log → pause → restart; pause → hangar.
10. **Real Web Audio output**: real mouse click unlock; `musicStepsScheduled` grows and `AnalyserNode` RMS > 0.0004 in menu, launch, combat, paused and result; fire / hit / player-hit / critical / defeat cues; paused music is ducked while scheduling continues; mute closes the master gain and unmute restores it.
11. **History records**: empty-log hints, three different runs auto-recorded, six statistics and DOM tiles, TOP 5 order and "this run" highlight, `L` from the result dialog, reload persistence, best badge, two-step clear, corrupted JSON tolerance, dirty-data sanitising and sorting, `compareRecords` tie rules.
12. **Run share**: 1080×1440 non-blank poster, share text, scope switch, theme redraw, `Enter` / `L` isolation, `N` recolour, clipboard and `execCommand` success / failure fallbacks with no leftover nodes, saved PNG intercepted and decoded to 1080×1440, `navigator.share` with PNG file / cancel silent / failure fallback to copy, closing returns to result, starting a new run closes the modal.
13. **Career share**: career poster and 1080×1440 PNG file name, theme redraw, closing returns to the log, disabled with no records.
14. **Responsive layout**: no horizontal overflow at 390×844 phone and 1024×768 narrow desktop; menu button visible; HUD score / hostiles / radar / flight / aim panels / find and Cobra buttons all fit and do not overlap.
15. **Pure logic, models and documentation**: eight local-hit samples, `segmentSphere` entry point, cloud density, `resultMeta`, difficulty configuration, Chinese / English documentation keywords and file presence.
16. **No uncaught exceptions and no external requests** for the whole session.

## Local Data, Clearing and Privacy

Only two non-sensitive `localStorage` keys are used (`file://` failures fall back silently):

| Key | Content |
| --- | --- |
| `skyforge-prefs-v1` | Last theme, difficulty, airframe and livery, e.g. `{"theme":"night","difficulty":"complex","airframe":"arrow","livery":"aurora"}` |
| `skyforge-history-v1` | Local history array (max 50), e.g. `[{"id":"r…","date":1798262400000,"difficulty":"easy","airframe":"falcon","livery":"azure","theme":"day","score":100,"hits":4,"kills":4,"shots":4,"enemyTotal":4,"result":"victory","part":null,"duration":12.3,"accuracy":100}]` |

To clear: click **Clear Records** twice in the Flight Log, run `localStorage.clear()` in the console and reload, or clear site data in the browser. Posters, text and statistics are produced locally; sharing happens only through browser download, clipboard or the system share sheet.

## Fonts, Assets and Licences

- Chinese display font: [Smiley Sans 得意黑](https://github.com/atelier-anchor/smiley-sans) (Atelier Anchor), SIL Open Font License 1.1; the full woff2 is kept in `assets/fonts/` and embedded as base64 in `styles.css`, so the poster Canvas uses the same font.
- Numerals and Latin: [Barlow Condensed](https://github.com/jpt/barlow) (Jeremy Tribby), SIL Open Font License 1.1; weights 500 / 600 / 700 / 800 are embedded.
- Licence text: `assets/fonts/LICENSE.txt`. All other code, 3D models, visuals, music, sound effects and poster drawing are original and generated at runtime; there are no third-party runtime dependencies.

## Development Rules

- **Do not commit or push unless explicitly asked**: per requirement #14, never run `git commit`, `git push` or any history-rewriting operation unless the user manually requests it. This directory was not initialised as a repository and nothing was committed or pushed during development.
- After editing `src/`, run `node tools/build.mjs` to regenerate `game.js` and `styles.css`, then run `node --test tests/game.test.mjs`.
- Keep `README.md`, `README.en.md`, `ARCHITECTURE.zh-CN.md` and `ARCHITECTURE.md` in sync with the implementation.

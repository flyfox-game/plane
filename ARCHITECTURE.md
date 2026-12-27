# SKYFORGE · 苍穹铸翼 — Architecture & Design Document

> Matches the current working tree (no git commit has been made).
> Companion readmes: [README.en.md](./README.en.md) (English), [README.md](./README.md) (Chinese).

## 1. Overview

### 1.1 Goals

SKYFORGE is a purely client-side, offline **3D carrier-borne dogfight and fighter-design game**. Its core loop:

```text
Main menu: design a fighter (3 airframes × 4 liveries × 3 difficulties)
  → steam-catapult roll along the carrier deck
  → lift-off and climb
  → cloud entry (white-out)
  → break out above the clouds, detection radar comes alive
  → 3D dogfight: aiming / auto-lock / nose cannon / one-key auto-find & aim / Cobra evasion
  → victory "ALL HOSTILES DOWN" / critical hit "AIRFRAME LOST" / score zero "SCORE DEPLETED"
  → result dialog (arrow-key button navigation) → local statistics / leaderboard / run or career poster sharing
```

There are no third-party libraries, remote assets, build tools or backends; `index.html` runs by double-clicking, including over `file://`, offline, and on desktop mouse + keyboard as well as touch screens.

### 1.2 Constraints and Trade-offs

| Constraint | Trade-off |
| --- | --- |
| Zero dependencies and direct double-click start | Classic `<script src="game.js">` (no ES modules, avoiding `file://` CORS issues); all JS is bundled into one IIFE |
| 3D / 4D dogfight presentation | No Three.js; a custom Canvas 2D software 3D pipeline, low-poly realistic look and procedural textures (glows, clouds, smoke) |
| Fighter design feel and realism | Modern fighter layouts (single-engine multirole, canard delta interceptor, twin-engine heavy air-superiority fighter) built from 10-sided lofted fuselages, radomes, framed bubble canopies, shaped intakes, LERX strakes, split wing skin with flaps, pylon-mounted missiles, twin tails and 12-sided nozzles — all generated in code |
| Full-time music and rich cues without audio files | All Web Audio API: a 16-step music sequencer, engine / wind ambience and 25 cue sounds |
| Strictly testable rules | Score, hit weights, segment-sphere entry points, launch timeline, cloud density and enemy counts are pure functions or explicit constants; `window.__SKY__` exposes debug controls |
| Statistics and sharing without a backend | `localStorage` keeps preferences and up to 50 records; posters, text, PNG download, clipboard and native share stay on-device |
| No unsolicited commit / push | No `git init`, `git commit` or `git push` is executed unless the user explicitly asks |

### 1.3 Requirements Traceability

| Requirement | Main implementation | Verification (`tests/game.test.mjs`) |
| --- | --- | --- |
| 1 Day / night modes | `THEME_DATA` / `buildPalette`; `40-world.js`; CSS variables; `AudioEngine.setTheme` | Subtest 2: buttons / `N`, `themeMix`, palette, meta, aria, persisted prefs |
| 2 No dependencies, direct browser run | `index.html`, `tools/build.mjs`, zero fetched assets | Subtests 1 / 16: resource list, scripts / styles, no external requests, no exceptions |
| 3 Three difficulties with different enemy counts | `DIFFICULTIES` (4 / 8 / 12, `maxActive` 2 / 3 / 4); `_spawnEnemy` / `_updateSpawning` | Subtests 3 / 4: config, initial active counts, formations and full wave clears |
| 4 Score starts at 100; critical hit ends; other parts −50 | `START_SCORE`, `NONCRITICAL_DAMAGE`, `PARTS`, `applyPlayerHit` | Subtest 6: one non-critical hit, two-hit depletion, each critical part, non-critical then critical, real shell collision |
| 5 Score 0 ends the game | `depleted = score <= 0 → finishRun('depleted')` | Subtests 6 / 6b |
| 6 Hits / kills recorded separately from score | `Game.hits` / `Game.kills`, `_handleEnemyHit`, separate HUD / records / poster fields | Subtest 7: front and rear targets, `hits/kills/score` combinations |
| 7 Carrier launch → clouds → enemies | `INTRO`, `_updateIntro`, `_enterCombat`, `_fillInitialWave`, `cloudDensityAtAltitude` | Subtest 5: phase trace, deck pose, cloud peak, no enemies before cloud exit, combat spawns |
| 8 Nose gun fire with firing / hit / player-hit cues | `mesh.muzzles` (local z > 4.3), `_firePlayerBullet`, `_cueFire / _cueHitEnemy / _cuePlayerHit` | Subtest 7 (muzzle local coordinates, `fire` / `hitEnemy` counts); subtest 10 (real RMS and `cueCounts`) |
| 9 Background music throughout | `AudioEngine._scheduler / _scheduleStep / setMode` | Subtest 10: scheduled steps and RMS in menu / launch / combat / paused / result |
| 10 GitHub link | Top-bar `.github-link`, footer, `GITHUB_URL`, poster footer | Subtest 1: exact href, target, rel, icon, size, footer link |
| 11 Statistics and sharing of history | `history`, `getHistoryStats`, `getLeaderboard`, `65-share.js`, UI log / share modals | Subtests 11 / 12 / 13 |
| 12 3D / 4D view and aiming | `20-render.js`, `30-models.js`, `40-world.js`, camera and lock, reticle / lead / off-screen arrows / radar | Subtests 1 (non-blank canvas and face / sprite stats), 5, 7, 8, 8b, 14 |
| 13 Chinese and English docs modelled after `shooting` | `README.md`, `README.en.md`, `ARCHITECTURE.zh-CN.md`, `ARCHITECTURE.md` | Subtest 15: presence, length and keywords |
| 14 No unsolicited commit / push | Workflow rule | Nothing was committed or pushed; documented in the Development Rules section |
| Added: detection / enemy guidance | `UI._updateRadar`, off-screen guide arrow in `_updateLockAndOverlays`, radar standby during launch | Subtests 5 and 8 |
| Added: one-key auto-find and aim | `setFindAssist / toggleFindAssist / _readSteer` find branch, `#findBtn`, `F` key | Subtest 8: real `F`, auto-turn and lock, firing while finding, cancel, target behind |
| Added: Cobra manoeuvre | `triggerCobra / _updateCobra`, enemy fire / shell guards, `_cueCobra`, HUD and touch buttons, `C` key | Subtest 8b |
| Added: arrow-key navigation on result dialogs | `_navDialogButtons / _markBtnFocus / _clearBtnFocus`, pause focus in `_syncState`, `.btn.is-focus` | Subtest 6b |

## 2. System Architecture

### 2.1 Layers

```text
┌──────────────────────────────────────────────────────────────────────────────┐
│ Presentation  index.html + styles.css + 70-ui.js (UI)                         │
│  top bar / hangar menu / HUD (score, independent hits-kills, phase, hostiles, │
│  flight data, radar, aim, Cobra) / reticle / floats / alerts / dialogs        │
└───────────────▲───────────────────────────────────────────────┬──────────────┘
                │ emit(evt)                                     │ input writer API
┌───────────────┴───────────────────────────────────────────────▼──────────────┐
│ Gameplay  60-game.js (Game)                                                   │
│  state machine / launch timeline / flight model / aiming & lock / cannon /    │
│  enemy AI / waves / hit logic / radar find / Cobra / camera / history         │
└───────┬────────────────────┬──────────────────────┬──────────────────────────┘
        │                    │                      │
┌───────▼─────────┐ ┌────────▼─────────┐ ┌──────────▼───────────┐ ┌─────────────┐
│ World 40-world  │ │ Effects 50       │ │ Audio 10-audio.js     │ │ 65-share.js │
│ sky/sea/clouds  │ │ particles/fx     │ │ music/ambience/cues   │ │ text/poster │
│ carrier/wake    │ │                  │ │                       │ │             │
└───────┬─────────┘ └────────┬─────────┘ └──────────────────────┘ └─────────────┘
        │                    │
┌───────▼────────────────────▼──────────────────────────────────────────────────┐
│ Rendering  20-render.js (Renderer3D) + 30-models.js + pure helpers in config   │
└───────────────────────────────────────────────────────────────────────────────┘
```

All files are concatenated into one IIFE (`game.js`), so top-level declarations share a single scope in numeric file order.

### 2.2 Frame Order

```text
frame(now):
  dt = clamp(now - last, 1/60 floor, 0.1 ceiling)
  1. game.frame(dt)
       menu     : world.update / effects.update / menu showcase camera / ambient
       paused   : world.update / keep camera / ambient
       gameover : world.update / effects.update / updateGameOver / ambient
       playing  : elapsed += dt
         phase != combat: introTime += dt → _updateIntro(dt); at introTime ≥ 4.15 → _enterCombat()
         phase == combat: _updatePlayerControl → _updatePlayerBullets → _updateEnemies
                          → _updateEnemyBullets → _updateSpawning → _checkVictory
         cloudDensity / world.update / effects.update / updateCamera / ambient
  2. game.render(dt)
       renderer.beginFrame(cam + lighting / fog env) → world.renderBackdrop
       → world.collect → _submitEntities → effects.render → renderer.flush
       → _updateLockAndOverlays → _renderCloudVeil if cloud density > 0.012
  3. ui.update(dt): state sync / reticle / warning / HUD / detection radar / Cobra controls
```

### 2.3 Modules

| File | Responsibility | Key exports |
| --- | --- | --- |
| `src/00-config.js` | Constants, airframes / liveries / difficulties / parts, palettes, math and pure helpers | `GITHUB_URL`, `INTRO`, `ARENA`, `GAMEPLAY`, `DIFFICULTIES`, `AIRFRAMES`, `LIVERIES`, `PARTS`, `PLAYER_HIT_TABLES`, `classifyEnemyHit`, `rollWeightedPart`, `segmentSphere`, `makeBasis`, `localToWorld`, `worldToLocal`, `buildPalette`, `cloudDensityAtAltitude`, `compareRecords`, `resultMeta` |
| `src/10-audio.js` | Web Audio graph, sequencer, ambience, cues and debug state | `AudioEngine`, `AUDIO_BPM`, `DAY_CHORDS`, `NIGHT_CHORDS` |
| `src/20-render.js` | Software 3D renderer | `Renderer3D`, `NEAR_PLANE` |
| `src/30-models.js` | Procedural models and caches | `addHull`, `addPlate`, `addFin`, `addWingSurface`, `addIntake`, `addMissile`, `buildFalcon`, `buildArrow`, `buildTitan`, `buildEnemyVulture`, `buildEnemyShrike`, `buildGearMesh`, `buildCarrierMesh`, `getModels` |
| `src/40-world.js` | Sky / sea direct layer, clouds, carrier, wake, day / night blend | `World` |
| `src/50-effects.js` | Particle pools and explosions | `Effects` |
| `src/60-game.js` | Game core | `Game`, `makeLookAtCamera` |
| `src/65-share.js` | Share text and 1080×1440 poster | `buildShareText`, `renderShareCard`, `SHARE_CARD` |
| `src/70-ui.js` | DOM UI, inputs, dialogs, focus, log and sharing | `UI`, `escHtml`, `PHASE_LABELS` |
| `src/80-main.js` | Boot, main loop, `window.__SKY__` | — |

### 2.4 Build and Delivery

`tools/build.mjs` sorts files matching `/^\d+-.*\.js$/` (`00 → 10 → 20 → 30 → 40 → 50 → 60 → 65 → 70 → 80`), wraps them as `banner + (function () { 'use strict'; ... })();` into `game.js`, and replaces five font tokens in `src/styles.css` with `data:font/woff2;base64,…` into `styles.css`. The page loads only those two files. The inline script in `index.html` merely restores `data-theme="night"` from `skyforge-prefs-v1` before first paint.

### 2.5 Coordinates and Units

- World: `+X` right, `+Y` up, `+Z` forward. Local aircraft frame: `+X` right wing, `+Y` canopy up, `+Z` nose.
- `makeBasis(pos, yaw, pitch, roll)`:
  - `forward = (sin yaw cos pitch, sin pitch, cos yaw cos pitch)`
  - `right0 = (cos yaw, 0, −sin yaw)`, `up0 = forward × right0`
  - `right = right0 cos r − up0 sin r`, `up = up0 cos r + right0 sin r` (positive roll = right wing down).
- HUD units: airspeed `round(speed × 18)` km/h; altitude `round(y × 10)` m; heading = yaw degrees 0–359.
- Near plane 0.55; radar range 260; cloud band 70–168; arena centre `(0, 212, 430)`, soft radius 330, hard radius 520, altitude 176–366.

## 3. Configuration and Numbers (`src/00-config.js`)

### 3.1 Core Constants

`START_SCORE = 100`, `NONCRITICAL_DAMAGE = 50`, `GITHUB_URL = SITE_URL = https://github.com/flyfox-game/plane`, `SHARE_CARD = 1080×1440`, storage keys `skyforge-prefs-v1` / `skyforge-history-v1`, `MAX_HISTORY = 50`, `GAMEPLAY = { bulletSpeed 340, playerBulletLife 1.5, enemyBulletLife 2.4, enemyRadius 4.7, enemyVisualScale 1.28, lockRadius 78, lockRadiusMin 46 }`.

### 3.2 Difficulties

| Field | Easy 简单 | Medium 中等 | Complex 复杂 |
| --- | --- | --- | --- |
| `enemies` (total aircraft) | 4 | 8 | 12 |
| `maxActive` | 2 | 3 | 4 |
| `enemySpeed` | 29 | 33 | 36 |
| `enemyTurn` / `enemyPitch` | 0.80 / 0.66 | 0.96 / 0.80 | 1.12 / 0.92 |
| `fireMin`–`fireMax` | 2.6–3.6 s | 2.2–3.05 s | 1.85–2.65 s |
| `burst` | 2 | 2 | 2 |
| `spread` (rad) | 0.145 | 0.125 | 0.125 |
| `bulletSpeed` | 178 | 190 | 202 |
| `spawnDelay` | 1.70 s | 1.40 s | 1.00 s |
| `enemyHp` | 2 | 2 | 2 |

Spawn formula (`_spawnEnemy`):

```text
slot    = spawnedIndex mod maxActive
spacing = maxActive >= 4 ? 43 : 48
fwdD    = 108 + slot × 7 + rng × 30
lat     = (slot − (maxActive−1)/2) × spacing + (rng×2−1) × 12
yLift   = [5, −8, 2, 11][slot] + (rng×2−1) × 4
yaw     = atan2(player − pos) + (rng×2−1) × 0.2
fireTimer = 2.0 + slot × 0.62 + rng × 0.85
```

A global `enemyBurstCooldown` of 0.52 s after each burst start prevents simultaneous alpha strikes; the Cobra raises it to at least 1.65 s. Enemy shells deviate randomly inside a disk perpendicular to the shot direction of radius `spread × sqrt(rng) × 1.12`; lead prediction aims at `player.pos + player.vel × tLead × 0.88`.

### 3.3 Airframes and Liveries

| Field | Falcon 隼式 | Arrow 箭式 | Titan 雷式 |
| --- | --- | --- | --- |
| Role / code | Balanced multirole `F-01` | Light interceptor `A-02` | Heavy gun platform `T-03` |
| `speed` | 56 | 59.5 | 53 |
| `agility` | 1.00 | 1.16 | 0.88 |
| `fireInterval` | 0.125 s | 0.115 s | 0.105 s |
| `hitRadius` | 4.5 | 4.2 | 5.0 |
| `scale` (camera distance) | 1.0 | 0.94 | 1.07 |
| Rating bars (speed / agility / fire) | 78 / 76 / 74 | 86 / 95 / 82 | 68 / 60 / 92 |

Steering: `targetYawRate = sx × 1.12 × agility`, `targetPitchRate = −sy × 0.94 × agility` after a 0.06 dead zone; rates smooth with `1 − exp(−9 dt)`; roll target `clamp(sx × 0.82 + yawRate × 0.16, ±1.02)` smooths with `1 − exp(−7.5 dt)`. Four liveries (`azure`, `crimson`, `aurora`, `obsidian`) each supply `primary / secondary / accent / canopy / dark / metal / trim`.

### 3.4 Parts, Classification and Weights

- Parts: `pilot`, `cockpit`, `fuel` are critical; `wing`, `engine`, `tail`, `fuselage` are non-critical.
- `classifyEnemyHit(local)`:

```text
ax > 1.45                               → wing
lz < −2.55                              → tail
lz > 2.25                               → cockpit
ly > 1.0 and lz > −0.4                  → pilot
lz < −1.15 and ly < 0.9: ax > 0.72 ? engine : fuel
ly < −1.25 and |lz| < 1.6               → fuel
otherwise                               → fuselage
```

- Player part rolls use `PLAYER_HIT_TABLES[difficulty]` (critical totals 14% / 18% / 22%, each table summing to 1).
- `segmentSphere(prev, next, center, radius)` returns the **first surface entry point**: `t = 0` if the start is inside, otherwise the smaller quadratic root `(−b − sqrt(disc)) / 2a` clamped to `[0, 1]`. This stops fast shells from penetrating to the centre before classification (a head-on hit stays a cockpit hit instead of becoming fuselage).

### 3.5 Launch Timeline and Clouds

`INTRO = { rollEnd: 1.8, climbEnd: 4.6, cloudStart: 2.72, cloudEnd: 4.12, combatStart: 4.15, deckY: 9.2, startY: 10.8, startX: −1.4, rollZ0: −34, rollZ1: 30, combatAlt: 212, speed: 55 }`.

- Deck roll: `u = t / 1.8`; `z = −34 + 64 u^1.7`; `x = −1.4(1 − smootherstep(u))`; the last 0.34 s pitches up by 0.09 rad and lifts 0.32; `speed = 18 + 44u` (HUD / audio); gear down.
- Climb: `u = (t − 1.8) / 2.8`, `s = smootherstep(u)`; `y = lerp(11.12, 212, s)`; `z = 30 + 55(t − 1.8)`; `pitch = atan2(vy, 55) × 0.82`, eased to zero after `u > 0.84`; gear up after `t ≥ 2.22`.
- Phase labels: `climb` until 2.72 s, `clouds` until 4.15 s; `frame()` calls `_enterCombat()` at `introTime ≥ 4.15`.
- `cloudDensityAtAltitude(y) = smoothstep(70, 104, y) × (1 − smoothstep(136, 168, y))`; used for fog (`fogStart = lerp(250, 5, d)`, `fogEnd = lerp(1050×nightMul, 125, d)`, fog colour mixed toward `cloudBlank`) and the cloud veil (`alpha = d × 0.9` plus six drifting wisps).

### 3.6 Theme Palettes

`THEME_DATA.day` / `.night` hold `skyTop / skyMid / skyHorizon`, `sunCore / sunGlow / sunDir / moonDir`, `sunAlpha / moonAlpha / starAlpha`, `seaFar / seaMid / seaNear / seaGlint`, `cloudLit / cloudShade / cloudBlank / cloudOpacity`, `fog / haze`, `ambient / hemiSky / hemiGround / lightColor / lightDir`, `plume / plumeCore`, `tracer / enemyTracer`. `buildPalette(mix)` linearly interpolates every channel and normalises directions; `World.update` approaches the target at `1 / 0.85` per second.

## 4. Game Loop and State Machine (`src/60-game.js`)

### 4.1 States and Sub-states

`menu → playing ⇄ paused`, `playing → gameover → playing / menu`, `paused → menu`. Inside `playing`: `phase: carrier → climb → clouds → combat`. Overlaid combat sub-states: `findAssist { active, targetId, targetName, savedMouseNx, savedMouseNy }`, `cobra { active, t, duration 1.45, cooldown 0…5.0, cooldownMax 5.0, startPitch, startYaw, startRoll, baseSpeed, dir, vaporTimer }`, and `input { nx, ny, mouseNx, mouseNy, usingKeys, keys, mouseDown, keyFire, touchFire, debugFire, findActive }`.

### 4.2 Input API

`setAimNorm(nx, ny)`, `setKey(code, down)`, `setMouseFire / setKeyFire / setTouchFire / setDebugFire`, `setFindAssist / toggleFindAssist`, `triggerCobra`, `pause / resume / togglePause / toMenu / startRun`. In `_readSteer()` the find-assist branch wins while active; otherwise keys (normalised to 0.8) or the mouse offset feed `nx / ny`. Mouse mapping: `nx = clamp((clientX − cx) / (w × 0.42), −1, 1)`; reticle screen position `sx = W/2 + nx × 0.42W`.

### 4.3 Launch Flow

- `startRun()` resets score / hits / kills / shots, times, bullets, enemies, spawn counters, `cobra`, `findAssist`; places the jet at the stern with gear down; seeds a PRNG from `Date.now() ^ 0x51f15e3d`; plays `start` + `takeoff`; `audio.setMode('intro')`; emits `runStart` and alerts.
- `_enterCombat()` places the player at `(0, 212, 159.25)`, sets `phase = 'combat'`, `enemyBurstCooldown = 0.8`, `spawnTimer = diff.spawnDelay`, fills the initial wave (`maxActive` enemies) when spawning is not frozen, switches `audio.setMode('combat')`, plays `radio` and emits the alert "break out · N hostile signals detected · follow the radar".

### 4.4 Flight and Aiming

`_updatePlayerControl(dt)`: decrement Cobra cooldown → if `cobra.active` run `_updateCobra` and return (no manual steering, no firing, no find) → `_readSteer` → dead zone → smooth yaw / pitch rates and integrate → soft horizontal arena return (`rad > 330`) → soft altitude return (`y < 198` / `> 344`) → pitch clamp `[−0.70, 0.72]` → smooth roll → integrate along forward → hard clamps (`y ∈ [174, 370]`, horizontal `556`) → rebuild basis / velocity → `thrust = 0.95 + 0.12|sx|` → fire cooldown and `_firePlayerBullet`.

Aim ray (`_computeAimRay` / `_firePlayerBullet`):

```text
rayDir = normalize((reticleX − W/2)/focal, −(reticleY − H/2)/focal, 1) in camera frame → world
depth  = 170, or for a living locked enemy:
         dot(enemy.pos − cam.pos, camForward) / max(0.2, dot(rayDir, camForward)), clamped 18…460
aimPoint = cam.pos + rayDir × depth
muzzle   = localToWorld(player.basis, mesh.muzzles[muzzleIndex++ % 2])   // nose guns at local z > 4.3
bullet.vel = normalize(aimPoint − muzzle) × 340
```

This convergence removes parallax between the chase camera, the nose muzzle and the target, so placing the reticle on an enemy makes nose shells pass through its depth.

Lock (`_updateLockAndOverlays`, after the flush): project each living enemy, `screenR = 4.7 × scale`, threshold `clamp(screenR × 1.75 + 20, 46, 118)`; the nearest enemy within threshold of the reticle becomes `lockedEnemy` (`lockOn` cue on change). `lockInfo` stores `id / name / callsignZh / callsignEn / distance / screen / screenR / threshold / leadScreen / screenDist / leadDist`. Lead: `t = dist / 340`, iterated twice as `t = |enemy.pos + enemy.vel t − player.pos| / 340`; `leadScreen` is its projection. The overlay draws pulsing lock brackets, the `◆` lead diamond with `LEAD`, a dashed link, and arrows on an ellipse for off-screen enemies; while nothing is locked, the nearest off-screen enemy receives a larger theme-coloured arrow labelled `GUIDE xxx m` with a pulsing ring.

### 4.5 Player Shells and Enemy Hits

`_updatePlayerBullets` sweeps each shell segment against living enemies with `segmentSphere(..., 4.7)`. `_handleEnemyHit(e, point)`:

```text
local = worldToLocal(e.basis, point); partKey = classifyEnemyHit(local); critical = PARTS[partKey].critical
hits += 1; e.hp -= 1; killed = critical || e.hp <= 0
effects.hitSpark; audio.sfx('hitEnemy', { killed, critical, part: partKey }); emit 'hitEnemy'
if killed: e.alive = false; kills += 1; effects.explosion(e.pos, 1.08, palette);
           remove from enemies; clear lock if it was locked; spawnTimer = min(spawnTimer, 0.6); emit 'killEnemy'
else:      emit 'damageEnemy'; damaged enemies emit smoke every 0.12 s
```

`hits` and `kills` never touch `score`.

### 4.6 Enemy AI and Waves

For each non-dummy enemy: predicted point `player.pos + player.vel × clamp(dist / bulletSpeed, 0, 0.85) × 0.62`; break away when `dist < 44` (`0.65 away + orbitDir × 0.95 tangent`) or weave `sin(combatTime × 1.15 + phase) × (dist < 120 ? 0.14 : 0.26) × orbitDir`; altitude bias below 190 / above 305; arena-centre bias beyond 420; turn yaw / pitch at `turnRate × dt` (pitch × 0.78) with limits ±0.74; roll toward `clamp(dyaw × 1.9 + 0.12 sin(...), ±0.95)`; move forward at `speed`; clamp altitude 181–325.

Burst scheduling: while `cobraNow` (the Cobra is active) bursts are paused, no new burst starts and no incoming warning is raised. An active burst fires every 0.118 s. A new burst starts when `fireTimer ≤ 0 && !cobraNow && !debugNoEnemyFire && burstLeft == 0 && enemyBurstCooldown ≤ 0 && 42 < dist < 330 && facing > 0.962`; it sets `burstLeft = diff.burst`, `fireTimer = lerp(fireMin, fireMax, rng) × (0.88 + 0.24 rng)` and `enemyBurstCooldown = 0.52`. If any enemy has `fireTimer < 0.5 && facing > 0.955 && dist < 285`, `incoming = true`, a `warning` cue repeats every 0.74 s and the UI shows the red warning bar.

`_fireEnemyBullet(e, diff)` starts at the enemy's visual-scaled muzzle (`mz × 1.28`), aims at `player.pos + player.vel × tLead × 0.88`, applies the random perpendicular offset and fires at `diff.bulletSpeed` (life 2.4 s), with a panned `enemyFire` cue. `_spawnEnemy` / `_fillInitialWave` / `_updateSpawning` manage totals of 4 / 8 / 12 with active caps 2 / 3 / 4 and respawn after `spawnDelay`.

### 4.7 Enemy Shells and Player Damage

`_updateEnemyBullets`: if `cobra.active`, clear `enemyBullets` and return. Otherwise sweep each shell against `player.pos` with `airframe.hitRadius`; on hit remove it and call `applyPlayerHit(b.forcedPart || null, hit.point)`.

```text
key = valid partKey || rollWeightedPart(PLAYER_HIT_TABLES[difficulty], rng); critical = PARTS[key].critical
critical:  hitSpark(true); audio.sfx('playerHit', { critical: true, part: key }); emit 'playerHit' + alert;
           finishRun('critical', key)  // score unchanged
else:      score = max(0, score − 50); depleted = score <= 0
           hitSpark(false); audio.sfx('playerHit', { critical: false, depleted, part: key })
           emit 'playerHit' (UI flashes red and syncs HUD immediately) + 'scoreDelta' { delta: −50, score }
           if depleted: emit alert; finishRun('depleted', key)
           else:        emit alert "xxx hit · score −50 (50 left)"
```

Consequences: the score can only be 100, 50 or 0; critical hits never deduct points; exactly one non-critical hit can be survived.

### 4.8 Cobra Manoeuvre

`triggerCobra()` succeeds only while `playing`, `phase === 'combat'`, not active and cooldown is 0:

1. Cancel find assist (`setFindAssist(false)`) if active.
2. Record `startPitch / startYaw / startRoll / baseSpeed`, `dir = normalize(player.vel)`, `cooldown = 5.0`, `t = 0`.
3. For every non-dummy enemy: count and clear `burstLeft / burstTimer`; push `fireTimer` to `max(fireTimer, 1.75 + rng × 0.75)`.
4. `broken += enemyBullets.length`; clear `enemyBullets`; `enemyBurstCooldown = max(…, 1.65)`; `incomingFiring = false`; `warnBeepTimer = 0.35`; `fireCooldown = max(fireCooldown, 0.9 × duration)`.
5. Play the `cobra` cue and emit `cobra { phase: 'start', broken, cooldown }`.

`_updateCobra(dt)` with `u = t / 1.45`:

| Segment | `u` | Pitch factor `k` | Speed factor `sk` |
| --- | --- | --- | --- |
| Pull-up | 0 – 0.26 | `smootherstep(u / 0.26)` | `1 − 0.68 smootherstep(u / 0.42)` (runs to 0.42) |
| Hold | 0.26 – 0.62 | 1 | 0.32 (0.42 – 0.72) |
| Recovery | 0.62 – 1.0 | `1 − smootherstep((u − 0.62) / 0.38)` | `0.32 + 0.68 smootherstep((u − 0.72) / 0.28)` |

```text
peak = clamp(max(0.98, startPitch + 0.92), 0, 1.03)
pitch = startPitch + (peak − startPitch) k;  yaw = startYaw
roll = startRoll (1 − k) + sin(3πu) × 0.16 k;  speed = baseSpeed × sk
pos += dir × speed × dt            // momentum glide rather than nose direction
vel  = dir × speed
wingtip smoke trails every 0.05 s
at u ≥ 1: active = false; restore startPitch / startYaw / startRoll × 0.6 / baseSpeed;
          rebuild basis and velocity along the nose; emit cobra { phase: 'end' }
```

Enemy guards: `_updateEnemies` checks `cobraNow` before advancing bursts, starting bursts or raising `incoming`; `_updateEnemyBullets` clears all shells while active. Therefore no damage is possible during the 1.45 s window. Pausing freezes Cobra time and cooldown; `finishRun / toMenu / startRun` clear it.

### 4.9 One-Key Auto-Find and Aim

`setFindAssist(true)` requires combat with living enemies: saves mouse offsets; preselects `lockedEnemy` if it is alive and still in the list; plays `lockOn`; emits `findAssist { active: true }`. Turning it off clears target state, restores saved mouse offsets and emits `findAssist { active: false }`.

`_readSteer()` find branch:

```text
target = enemy matching targetId and alive, else nearest living enemy
if target changes: update targetId / targetName, emit findTarget, alert on later switches
sp = renderer.projectPoint(target.pos)       // previous frame camera (renderer.cam updated on render)
if sp exists and is within [−0.6W, 1.6W] × [−0.6H, 1.6H]:
    nx = clamp((sp.x − W/2) / (0.42W), −1, 1); ny = clamp((sp.y − H/2) / (0.42H), −1, 1)
    |nx|, |ny| < 0.035 → 0
else (behind / out of view):
    desiredYaw = atan2(dx, dz); desiredPitch = atan2(dy, max(1, hypot(dx, dz)))
    nx = clamp(angleDelta(yaw, desiredYaw) × 1.7, −1, 1)
    ny = clamp(−(desiredPitch − pitch) × 2.2, −1, 1)
inp.nx = nx; inp.ny = ny; inp.usingKeys = false; inp.findActive = true
```

The reticle offset is the same value that drives steering, so the flight controller turns the nose and guns until the reticle lies on the target projection and auto-lock engages; shells then converge on the target depth. Auto-find never fires. It ends automatically when there are no enemies or combat ends, and is cancelled by `pause()`, `triggerCobra()`, `finishRun()`, `startRun()`, `toMenu()`, steering keys / `WASD` (UI cancels before writing the key) and touch drag. Pressing `F`, the HUD button or the touch button toggles it.

### 4.10 Finishing a Run

`_checkVictory` fires when `enemies.length === 0 && spawnedCount >= enemiesTotal`. `finishRun(result, partKey)` sanitises and builds the record, computes `newRecord` against the previously best record (first run counts only if it has hits or kills), computes the rank against `[...history, rec].sort(compareRecords)`, stores the record (max 50), clears inputs / bullets / lock / find / Cobra, switches to `gameover`, sets audio `over`; victory keeps the jet on gentle autopilot and plays `victory`, defeat hides the jet, spawns an explosion and smoke, shakes the camera and plays `defeat`. The defeat camera orbits `deathPos`; the victory camera follows the autopilot.

### 4.11 Cameras

Chase camera `_buildFollowCamera(dist, height)`: forward = aircraft forward; camera roll = 0.42 × aircraft roll; camera position = player position − forward × dist + camera-up × height plus shake offsets. Targets per phase (× airframe `scale`): carrier 15.2 / 4.0 / FOV 1.035; climb 16.4 / 4.9 / 1.085; clouds 16.8 / 5.0 / 1.10; combat 17.4 / 5.5 / `1.095 + 0.04|nx| + 0.008(firing)`. `updateCamera` smooths with `1 − exp(−4.8 dt)`; shake decays with `exp(−5.2 dt)`. The menu showcase hovers the jet ahead of and above the carrier, nose pointing back toward the carrier and cloud bank, with the camera in front of the nose swaying slowly (`orbit = −0.88 + 0.2 sin(0.11t)`), `makeLookAtCamera`, and a HUD offset of `(−0.075W, 0.03H)` on wide screens so the jet sits between the poster copy and hangar panel.

## 5. 3D Rendering Pipeline

### 5.1 Transform, Clip, Shade

- `beginFrame(cam)` resets the DPR transform, clears items / stats, computes `focal = (H/2)/tan(fov/2)`, sets `cx = W/2 + offsetX`, `cy = H/2 + offsetY`, converts the light direction to camera space.
- `toCamera(p)` / `dirToCam(d)`; `projectCam(cp)` → `{ x: cx + cp.x·focal/z, y: cy − cp.y·focal/z, z, scale }`; `_clipNear` performs Sutherland–Hodgman clipping at `z ≥ 0.55`.
- `submitMesh(mesh, basis, opts)` transforms the basis into camera space; per face: camera-space normal, culling when `dot(nCam, center) ≥ 0` (double-sided faces flip), lighting `ambient + mix(hemiGround, hemiSky, 0.5 + 0.5·worldNormalY) × 0.55 + lightColor × ndl × 0.78` (emissive faces skip lighting; `opts.flash` mixes 72% toward white), smooth distance fog toward `fogColor` (emissive × 0.3), near clipping, projection, bbox / tiny-face culling, and push `{kind:'poly', pts, depth, color, alpha, strokeW}`. Faces larger than 120 px² get a 0.7 px same-colour stroke.
- `flush()` sorts all items by depth descending and draws polygons, sprites and lines with `lighter` compositing for additive items; stats record `polys / sprites / lines`.

### 5.2 Sprites and Cached Textures

`addSprite` projects billboards and skips those behind `max(0.55, cullNear)`, sub-pixel or over `maxPx`. `getGlow(rgb, core)` builds and caches 128×128 radial glows; `getCloudTexture(mix, variant)` quantises the theme mix to 12 levels and caches three 160×160 multi-lobe puff variants; `getSmokeTexture(rgb)` caches 96×96 smoke blobs. `addFlatPoly` submits world-space decals with an optional `depthBias`.

### 5.3 Sky and Sea

`horizonInfo` projects two points at infinity along `h ± hr × 1.4` (`h` = horizontal camera forward, `hr` = its right). `renderBackdrop` draws the three-stop sky gradient, 190 rotating and twinkling 3D stars (only with `starAlpha > 0.015`, above the horizon), the projected sun and cratered moon with additive halos, then the sea `Path2D` extended **along the normal of the tilted horizon** (so any camera roll still fills everything below the horizon). Clipped to the sea path: two tilted haze strokes, a 17-stroke sun / moon glitter column, 19 world-anchored perspective wave lines with phase variation and 12 near crease dashes.

### 5.4 Procedural Models

Primitives: `addPoly / addRawFace` (Newell normals with hints), `addHull` (elliptical ring loft along Z with configurable sides, nose / tail cap colours, emissive tail cap and `colorFn`), `addBox`, `addPlate` (planar polygon + offset layer + edge walls), `addFin` (lower + accent tip plates), `addWingSurface` (main wing + thinner coloured flap + optional tip band), `addIntake` (6-sided loft with dark opening, coloured lip and body), `addMissile` (6-sided body with colour bands + four cross fins), `addPylon`.

Player fighters (all rebuilt as realistic modern jets):

| Airframe | Layout | Key geometry (local z nose → tail) | Details |
| --- | --- | --- | --- |
| FALCON | Single-engine lightweight multirole (F-16 style) | 10-sided fuselage, 11 sections z 4.50 → −3.58; chin intake z 2.18 → 0.4; cropped-delta wing chord 1.98 / −2.08 at root to tip x 4.58; single tail y 0.56 → 2.34; 12-sided nozzle z −3.5 → −4.52 | Dark radome, dorsal spine, framed 8-sided bubble canopy, splitter plate, nose pitot probe to z 5.14, LERX strakes, split flaps, orange tip bands, wingtip and underwing pylon missiles, stabilators, single tail with orange tip, centreline drop tank, emissive nozzle core, muzzles `(±0.25, −0.04, 4.62)` |
| ARROW | Single-engine canard delta interceptor | 10-sided fuselage z 4.88 → −3.48; twin side intakes x ±0.74 z 2.62 → 0.5; large delta wing x 4.55 z 2.35 / −2.95; tall swept tail y 0.5 → 2.46; nozzle z −3.42 → −4.44 | Forward bubble canopy, IRST sensor ball, canards z 3.06 → 2.05, LERX, wingtip / underwing missiles, twin ventral fins, orange tail tip, 12-sided nozzle with core, muzzles `(±0.22, 0, 4.94)` |
| TITAN | Twin-engine heavy air-superiority fighter | 10-sided fuselage z 4.44 → −3.45; twin intakes x ±0.86; broad wing x 4.94; twin nacelles x ±0.92 and twin 12-sided nozzles to z −4.54; twin canted tails x ±1.26 → ±1.6, y 0.6 → 2.34 | Dorsal spine, bubble canopy, IRST ball, tail-root fairings, stabilators, LERX, four heavy underwing missiles on twin pylon pairs, twin emissive nozzle cores, muzzles `(±0.32, −0.04, 4.5)` |

Every mesh exposes `{ faces, muzzles[2], nozzles[], tips:{left,right}, flameScale, name }`; `Game._submitPlayer` uses `muzzles` to spawn shells, `nozzles` for exhaust glow sprites, `tips` for nav lights and Cobra vortices and `flameScale` for plume size. Each player jet has roughly 500–700 faces and satisfies `muzzles.z > 4.3`.

Enemies: Vulture (6-sided fuselage, swept wing x 4.2, single tail, orange band, one nozzle) and Shrike (6-sided fuselage, swept wing with upward winglet fins, underwing pods, single nozzle). Both are rendered at `enemyVisualScale = 1.28` (including muzzle / exhaust / light / smoke coordinates) with collision radius 4.7.

Carrier: red anti-fouling band, main hull, deck-edge sponson layer, tapered bow to z 54 and bow deck extension, stern platform, side galleries; deck top cut into 1.5-unit tiles (≈120) with deterministic subtle shading, and markings stored as `decals` (centreline dashes, edge lines, guide lines, angled landing lines + 11 cross strokes, catapult tracks, yellow island warning lines, two lift outlines, hazard chevrons, filtering the island footprint); island with base, upper bridge, emissive window bands, visor, funnel, mast, yardarm, radar plate, red beacon and aft mast; two close-in mounts; ~40 light positions written to `lights`; four parked fighters at scale 0.52 with gear, clear of the player's roll path. Landing gear: nose gear z 3.0 and main gear x ±1.05 z −0.3; the jet centre sits at 10.8 = deck 9.2 + 1.6.

### 5.5 Clouds, Carrier Submission and Effects

Clouds (`mulberry32(20261227)`): 8 launch-corridor clusters (y 94–148, z 56–184), a 5×4 low cloud-sea grid skipping the origin cell plus 8 random low clusters (y 108–140), 9 towering cumulus near combat altitude (y 146–160, flat 0.46) and 9 far walls (z 990–1110) — about 320 sprites sorted with everything else. Each cluster is culled beyond `820 + r`, fades from 620, uses `cullNear = size × 0.46` for near puffs and picks quantised cloud textures. Within 560 of the camera the carrier submits faces, decals (`depthBias 1.15`), parked fighters and lights (glow halos grow at night); wake foam sprites submit within 520.

`Effects` keeps up to ~520 sprite / spark / ring particles: `muzzle`, `hitSpark`, `smokePuff`, `explosion` (flash + 13 fireballs + 10 smoke puffs + 20 gravity sparks + an 18-segment camera-facing shock ring), `update` and `render` into the same sorted channel.

## 6. Audio System (`src/10-audio.js`)

```text
voices → musicIn → musicFilter(lowpass) → musicGain ─┐
         ↑ delaySend (3 steps, feedback 0.26) ────────┤
         ↑ reverbSend → Convolver (2.1 s) → 0.32 ─────┤
sfxBus ───────────────────────────────────────────────┼→ master(0.86) → Compressor → Analyser → destination
engineBus(0.6) ← twin-oscillator engine + wind noise ─┘
```

- `unlock()` runs from capture-phase `pointerdown / keydown / touchstart`, the hint and buttons; builds the graph, starts `setInterval(45 ms)` scheduling, `nextNoteTime = currentTime + 0.08`, and resumes a suspended context.
- `_scheduler`: resets after long throttling (`nextNoteTime < now − 0.5`), schedules while `nextNoteTime < now + 0.2` (max 8 steps), step duration `60 / 150 / 4 = 0.1 s` (150 BPM high-energy tempo). `musicStepsScheduled` and `scheduledNotes` track activity.
- 128-step (8-bar) themes: day `C – G – Am – F │ C – G – F – G` (roots 48, 43, 45, 41, 48, 43, 41, 43), night `Em – C – G – D │ Em – C – Am – B` (40, 48, 43, 50, 40, 48, 45, 47); chord tones root + 12 + {0, minor 3 / major 4, 7}. `DAY_MELODY` / `NIGHT_MELODY` hold one array per bar of `[step, midi, durSteps, velocity]` notes, giving a complete 8-bar theme (A + chorus B).
- Scene mix (`_applyMix`, `setTargetAtTime` with 0.16 s): menu gain 0.44 / cutoff 4800 Hz; intro 0.52 / 5800; combat 0.58 / 7200; paused 0.17 / 560; over 0.36 / 2000; night multiplies cutoff by 0.72. Paused still writes a long pad at step 0 and one bell note at step 8, so the sequencer never stops.
- Help-modal ducking: `setHelpDuck(on)` sets `this.duck` to `HELP_MUSIC_DUCK` (0.4) or 1 and re-runs `_applyMix()`, which multiplies the scene gain by `duck` and the cutoff by 0.7 while ducked (0.16 s smoothing). `UI.openHelp()` calls `setHelpDuck(true)` after any pause, `closeHelp()` (and the `startRun` / `showGameOver` resets) call `setHelpDuck(false)`; scheduling and the current scene arrangement are untouched, and `getDebugState().duck` exposes the factor.
- Pattern layers (all drum hits shortened for the fast tempo):
  - `_kick` (sine 156→46 Hz, 0.14 s + high-pass click), `_snare` (band-pass noise 1800 Hz, 0.12 s + triangle 192→150 Hz), `_hat` (high-pass 8.6 kHz closed 0.03 s / 7.2 kHz open 0.13 s), `_shaker` (high-pass 5.8 kHz 0.025 s with slight pan).
  - `_bass` (saw + half-frequency square through a 720→240 Hz low-pass): 8th groove + 16th pickups on steps 3 / 11 in combat, driving 8ths + 16th pickups in intro, sustained root (+ mid-bar restrike in menu) + fifth pickup in menu / over.
  - `_pluck(t, freq, dur, peak, night, fx)`: bell pluck — triangle fundamental + octave sine, by day a detuned saw at an octave below closing 2300→560 Hz, by night a triangle octave below; delay and reverb sends.
  - `_pad`: ±6 cent detuned saw triad with a slow 620–1500 Hz low-pass opening at each bar start.
  - `_lead(t, freq, dur, peak, night, fx)`: synth-brass — detuned saw + triangle through a dynamic low-pass envelope (up to 4.2× fundamental by day / 3.0× at night, closing with the note), plus an octave sine shimmer; delay and reverb sends.
  - `_stab(t, tones, peak, night)`: syncopated brass chord accent (saw + square through a 1950→820 Hz low-pass) on step 6 of every combat bar (stronger from bar 5) and on step 14 of odd bars in combat, plus steps 6 / 14 from bar 5 in intro.
- Scene arrangements: `paused` plays pad + bell only; `menu` bouncy kick on 0 / 4 / 8 / 10 + snare on 4 / 12, 8th hats and shaker, 8th arpeggio, lead cycling theme A and the tail of B; `intro` four-on-the-floor kick building per bar plus a step-14 push in the last two bars, snare entering in the second bar, 16th hats and shaker, 8th bass with pickups, arpeggio and lead thickening to 16ths, stabs on steps 6 / 14 from bar 5; `combat` six kicks per bar (0 / 4 / 7 / 8 / 12 / 14), snare with ghost note on step 15 of every other bar, 16th hats with open off-beats by day (closed accent at night), shaker, 8th groove bass with 16th pickups, 16th arpeggio by day (8th at night), full 8-bar brass lead and stabs on steps 6 / 14; `over` half-time kick on 0 / 8 + snare on 8, sustained lead (×1.22 note length) and sparse arpeggio.
- Ambience `updateAmbient({ engine, engineFreq, wind, cloud, theme })` is called from `Game._updateAmbientAudio`: menu 0.065 / 48 Hz; deck 0.16→0.46 / 44→78 Hz; climb 0.24 / 74 Hz; clouds 0.2 / 68 Hz + stronger wind; combat 0.18 + 0.05|nx| / 64 + 16|nx|; paused 0; victory 0.1 / 52 Hz; defeat 0.
- `sfx(name, opts)` always increments `cueCounts` (plus `hitEnemyKill` and `playerHitCritical`), appends to `sfxLog` (max 60) and, when unlocked, calls `_play(name, opts, currentTime + 0.006)`. 17 cue names: `fire`, `hitEnemy`, `playerHit`, `cobra`, `lockTick`, `lockOn`, `warning`, `enemyFire`, `radio`, `click`, `select`, `start`, `takeoff`, `cloud`, `victory`, `defeat`, `toast`. `sampleRms()` reads the analyser; `getDebugState()` reports unlock, context state, steps, notes, channel gains, cue counts, ambience and `lastError`.

## 7. UI Layer (`index.html`, `src/styles.css`, `src/70-ui.js`)

### 7.1 DOM Regions

`#app` carries `data-state` (`menu / playing / paused / gameover`) and `data-phase`. Inside: full-screen `#scene` canvas, vignette / speed lines / hit flash / damage flash, `#floatLayer`, fixed top bar (brand, day / night switch, sound, pause, Flight Log, Help, GitHub), `.hud` (`#hudScore`, `.hud-log`, `.hud-sortie`, `#hudRadar` with `#radarCanvas` and `#findBtn`, `.hud-flight`, `.hud-aim`, `#incomingWarn`, `#cobraBtn`), `#alert`, `#reticle`, `.touch-controls` (`#touchCobra`, `#touchFire`), screens `#screenMenu`, `#screenPause`, `#screenOver`, `#screenHistory`, `#screenHelp` (the Flight Manual dialog: four `.help-card` groups — hangar, dogfight, system, rules — and `#helpDoneBtn`), `#screenShare`, `#toast`, `#audioHint`.

### 7.2 Menu and Hangar

Left: eyebrow, large title, subtitle, four tags (3D chase camera, three difficulties with 4 / 8 / 12 enemies, detection radar + auto-find, critical rules + independent records), the log shortcut (`#menuHistoryBtn`), the Flight Manual shortcut (`#menuHelpBtn`) and the record summary. Right glass `.menu-panel`: three airframe cards with rating bars, four livery swatches, three difficulty cards with enemy counts, descriptions and best results, and the LAUNCH button. Clicks are delegated to `selectAirframe / selectLivery / selectDifficulty`, which persist prefs, emit `prefs` and let `refreshMenu()` update selection, codes, HUD design label and menu summaries; the 3D showcase reads `game.design` every frame. The panel ends with the in-game instruction block `.panel-foot` (three grouped rows — hangar selection, dogfight controls, global keys — plus a touch row shown only at ≤ 860 px or on coarse pointers via `.panel-foot__touch`), which doubles as the audio hint on phones ≤ 620 px.

### 7.3 Input Mapping

- Pointer: `window pointermove` updates aim while `_canAim()` (playing, combat, no modal) for mouse, or for the active touch pointer; `#scene pointerdown` cancels find and tracks touch or sets mouse fire; `pointerup / cancel / blur` release everything; context menu and drag are disabled on the canvas.
- Keyboard (`_onKeyDown`, ignoring typing targets and Ctrl / Meta / Alt): global `N` and `M`; help modal closes on `Esc / H`, arrows / `WASD` move the focus between its bottom buttons, Enter / Space activate the focused button (or close it when none is focused) and every other key is isolated; share modal isolates everything except `Esc` (and native activation on focused buttons); history modal closes on `Esc / L`; `L` opens the log and `H` opens the Flight Manual dialog (pausing first when needed); playing: `P / Esc` pause, `F` find, `C` Cobra, `Space` fire, arrows / WASD steer and cancel find; paused: `P / Esc` resume, arrows move dialog focus, Enter activates or resumes; menu: Enter launches (even on cards), arrows / WASD / digits pick difficulty, `Q/E` airframe, `C` livery; gameover: arrows cycle the bottom buttons, Enter activates the focused button natively or restarts, `Esc` returns to the hangar, `R` restarts.
- Touch: `#touchFire` holds fire on pointerdown and releases on up / cancel / leave; `#touchCobra` triggers on pointerdown.

### 7.4 Dialog Focus and Arrow-Key Navigation

`_clearBtnFocus(root)` removes `.is-focus`; `_markBtnFocus(btn, root)` clears then marks one button; `_navDialogButtons(container, dir)` collects enabled, visible `.btn` elements in `.dialog-actions`, computes the next index (wrapping; first for forward / last for backward when focus is outside), marks it, focuses it (scrolling the dialog if needed) and returns true.

- Result dialog: `showGameOver` fills fields, calls `_syncState(true)`, then `_markBtnFocus(restartBtn, screenOver)` and focuses `restartBtn`. In `_onKeyDown`'s `gameover` branch, `← ↑ A W` map to −1 and `→ ↓ D S` to +1 with `preventDefault`; `Enter` returns early when the target is a button so the browser performs the native click (Share opens the share modal, Fight Again starts a run, etc.); with no button focused, `Enter` starts a new run. `pointerdown` on a button clears `.is-focus` so native focus takes over. Pause uses the same helper; `_syncState` focuses `resumeBtn` whenever paused without a modal and focus is outside `#screenPause`.
- Styling: `.btn.is-focus { outline: 3px solid var(--accent-2); outline-offset: 2px; box-shadow: 0 0 0 5px var(--accent-soft), …; transform: translateY(-1px); }`; `.over-keyhint` explains the keys above the buttons on both dialogs — `#overKeyHint` on the result dialog (`← → ↑ ↓ 方向键切换底部按钮 · Enter 确认 · R 再战一局 · Esc 返回机库`) and `#pauseKeyHint` on the pause dialog (`← → ↑ ↓ 方向键切换按钮 · Enter 确认 · P / Esc 继续任务`).
- In-game operation guide: the hangar `.panel-foot` lists menu keys (difficulty, airframe, livery, launch), combat keys (steer, fire, one-key find, Cobra) and global keys (pause, log, day / night, mute) with a touch-specific row on phones; the combat HUD repeats a four-line keyboard quick reference in `.hud-keys` (hidden ≤ 1260 px, and the Cobra pill rises to `bottom: 156px` at ≥ 1261 px to clear the taller flight panel); the pause dialog shows `.pause-guide` chips for every combat control plus radar guidance and touch controls.
- Flight Manual dialog `#screenHelp`: four `.help-card` groups (01 hangar, 02 dogfight, 03 system keys, 04 rules & guidance — 18 entries), laid out as a 2×2 grid on wide screens and a single scrollable column at ≤ 720 px. It opens from the top-bar `#helpBtn` ("说明"), the menu `#menuHelpBtn` link or the global `H` key, and closes via `#helpDoneBtn`, `#helpCloseBtn`, a backdrop click, `Esc` or `H`. `UI.help` takes part in `_syncState`'s `modal` flag: while open, the menu / pause / result dialogs are hidden and a running sortie is paused first with `g.pause()`; `_canAim()`, the reticle, the incoming-lock warning and fire input are all gated by `!help.open`, and `openHistory / openShare` return early while help is open so only one modal can exist at a time. On close `_restoreFocus` returns focus to the opener; if the game was paused, `_syncState` shows the pause dialog again and focuses `resumeBtn`. `getState().overlay.help` and `anyModal` expose the state, and `window.__SKY__` provides `openHelp() / closeHelp() / toggleHelp()`. Opening calls `audio.setHelpDuck(true)` to lower the background music to 0.4× the current scene gain (cutoff ×0.7); closing calls `setHelpDuck(false)` to restore it while scheduling keeps running.

### 7.5 HUD and Radar Sync

`UI.update(dt)` calls `_syncState(false)` (attributes, hidden flags), updates HUD text from cached values, reticle transform / classes / label (`locked · name · dist`, `find · locked …`, `find assist…`, `searching`), and warning visibility. `scoreDelta` and `playerHit` events call `update(0)` inside the handler so DOM reflects damage within the same frame.

`_updateRadar(g)`: 272×272 backing canvas drawn in a 136-unit space (scale 2), centre (68, 68), radius 60. Draws base gradient, ±0.48 rad field wedge, three range rings, crosshair, 12 ticks, nine trailing sweep lines, enemy blips, player cursor, rim and `F`. Enemy local rotation: `forward = dx sin yaw + dz cos yaw`, `right = dx cos yaw − dz sin yaw`; `bx = cx + right / 260 × R`, `by = cy − forward / 260 × R`; beyond `R − 5.5` they clamp to the rim at 0.7 alpha. The guide target (locked enemy or nearest) gets a dashed link and pulsing ring. Text branches: launch standby texts; Cobra active → `Cobra x.xs / evading · enemy lock broken`; else region (`ahead / front-left / … / behind`), distance, turn (`hold course` within 12°, `turn around` beyond 165°, otherwise left / right degrees) and altitude difference (`±dy × 10 m`, threshold 18); find assist adds the `FIND` prefix and `auto approach`; locked shows `locked · dist` and `follow ◆ lead and fire`. `_radarInfo` caches strings to avoid DOM churn. `_updateCobraControls` syncs the HUD and touch buttons through cached keys.

### 7.6 Modals, Events and Sharing

Modal exclusivity: `modal = history.open || share.open` hides menu / pause / result; sharing hides history while `#screenShare` (`z-index 66`) is on top; closing share returns to the history log when it was opened from there. `game.emit → UI.handleEvent` handles `alert`, `phase`, `runStart`, `paused`, `resumed`, `menu`, `scoreDelta`, `playerHit`, `hitEnemy` (floating text + hit flash), `enemyIncoming`, `findAssist` (button / radar / reticle classes, alerts, cue), `cobra` (`Cobra!` float, alert with broken count and cooldown, end toast), `gameover` (result dialog), `theme` (CSS variables, meta, poster redraw if sharing), `prefs`.

Share flow: `openShare(scope)` snapshots `#scene` (max 1440 wide), renders the poster immediately, waits for `document.fonts.load` of both embedded fonts, re-renders if the token still matches and caches the PNG Blob with `toBlob`. `_renderSharePoster` builds the payload `{ mode, theme, url, stats, recent, record?, rank?, newRecord? }`, fills `#shareText` from `buildShareText`, calls `renderShareCard`, updates scope buttons, description, `aria-label` and hides the native share button when `navigator.share` is absent. `saveShareImage` downloads a Blob under `skyforge-run-score<score>-<kills>kill-<YYYYMMDD>.png` or `skyforge-career-<kills>kill-<YYYYMMDD>.png`; `copyShareText` tries Clipboard API, then `execCommand('copy')` via a temporary textarea that is always removed, then selects the `pre` and shows a manual-copy toast; `nativeShare` wraps the PNG in a `File`, checks `canShare({ files })`, retries text-only when files fail, ignores `AbortError`, and falls back to copying on other failures.

Poster (`renderShareCard`, 1080×1440): theme palettes `shareTheme(day / night)`; background gradient, diagonal hairlines and radial glow; top hero 612 px (run scene snapshot cover-cropped with four-stop fade, or career radar rings + jet emblem); brand row with glyph and difficulty / career pill; title block (`COMBAT REPORT · 空战战报` or `FLIGHT LOG · 飞行档案`, 88 px title, description); huge italic 196 px score or career kills with pills; six-stat 2×3 grid (run: hits, kills, accuracy, duration, airframe, sorties; career: sorties, total hits, accuracy, clears, best kills, win rate); bottom panel (run: four career totals; career: latest three sorties); footer with date and `github.com/flyfox-game/plane`. Text uses `SHARE_FONT_CN` (Smiley Sans stack) and `SHARE_FONT_NUM` (Barlow Condensed stack).

### 7.7 Styling and Responsiveness

CSS custom properties switch between `html[data-theme='day']` and `[data-theme='night']`. Breakpoints: 1260 px (tighter menu, hide key hints), 1120 px (icon-only GitHub, hide 4th hero tag), 1021–820 px height (compact menu, hide descriptions and diff bests), 1020 px (single-column scrollable menu, three-column airframe cards, radar 236 px), 860 px (icon top bar, stacked airframe stat bars, radar 216 px), 620 px (phone portrait: compact HUD, full-width flight bar, radar at lower left, Cobra button lifted to bottom 168 px, warning at bottom 208 px, touch controls, inline panel foot instead of the audio hint) and short landscape screens. `prefers-reduced-motion` shortens animations.

## 8. Persistence, Sharing and Debug API

- Preferences `skyforge-prefs-v1` are validated field by field with fallbacks (`day / medium / falcon / azure`).
- History `skyforge-history-v1` must be an array; the first 50 records are sanitised: unknown objects dropped, missing ids generated, invalid difficulty / airframe / livery fall back to `medium / falcon / azure`, themes to `day`, results to `depleted`, parts to `null`, scores clamped 0–100, counts floored to non-negative integers, duration rounded to 0.1 s and accuracy derived from `hits / shots` when missing. Storage errors are swallowed.
- `compareRecords`: kills descending → hits descending → score descending → earlier date first. `getLeaderboard(limit)` clones, sorts and adds `rank`; `getHistoryStats()` aggregates missions, kills, hits, shots, victories, hit rate, win rate, best kills / hits / record and per-difficulty stats; `getBestByDifficulty()` powers the menu badges.
- `window.__SKY__` exposes modules, lazy `models`, `share`, `logic`, `getState()` (all state fields including `findAssist`, `cobra`, overlays, audio and renderer stats), and helpers `startRun(cfg)`, `skipIntro()`, `advance(sec)`, `aimAtEnemy(idOrIndex)`, `setAim(nx, ny)`, `fire(on)`, `toggleFind(on)`, `triggerCobra()`, `addTarget(opts)`, `clearEnemies()`, `freezeSpawns(on)`, `setNoEnemyFire(on)`, `setSpawns(n)`, `hitPlayer(part)`, `spawnEnemyBullet(opts)`, `setScore(v)`, `forceVictory()`, `pause()`, `resume()`, `toMenu()`, `openHistory()`, `closeHistory()`, `openShare(scope)`, `closeShare()`, `refreshPoster()`, `audioRms()`, `clearStorage()`. `skipIntro()` jumps to 4.15 s and enters combat; `addTarget()` adds debug enemies outside `spawnedCount`; `freezeSpawns` / `setNoEnemyFire` isolate mechanics; `advance()` steps `frame` at 1/60 without rendering; `forceVictory()` marks every hostile destroyed before finishing so debug records stay consistent.

## 9. Build, Fonts and Zero-Dependency Guarantee

`node tools/build.mjs` needs only Node built-ins and writes `game.js` and `styles.css`; runtime needs no build. Unlike the sibling `shooting` project's subset font, the **full** Smiley Sans woff2 (~1.1 MB) is embedded so every dynamic Chinese string in dialogs, radar guidance, history and posters renders in the display font; the resulting `styles.css` is about 1.6 MB. Barlow Condensed 500 / 600 / 700 / 800 add ~85 KB. `index.html` loads only `game.js` and `styles.css`, uses an inline data-URI SVG favicon, inline SVG icons and CSS-drawn visuals; `Network.requestWillBeSent` and `performance.getEntriesByType('resource')` both confirm zero http / https / ws requests.

## 10. Test Strategy and Acceptance

`tests/game.test.mjs` uses only Node built-ins. It launches local Edge / Chrome with `--headless=new --disable-gpu --remote-debugging-port=0 --user-data-dir=<temp>`, reads `DevToolsActivePort`, connects via global `WebSocket`, and wraps `Runtime.evaluate`, `Input.dispatchKeyEvent` (Enter carries `text: '\r'` for native button activation), `Input.dispatchMouseEvent` (real pointerdown unlocks audio), `Emulation.setDeviceMetricsOverride`, waits, reloads and storage resets. `Runtime.exceptionThrown`, `console.error` and external `Network.requestWillBeSent` URLs are collected and asserted empty at the end.

There are 18 end-to-end scenarios (19 tests including the parent):

| # | Scenario | Key techniques |
| --- | --- | --- |
| 1 | Offline load and menu | Canvas sampling, font check, resource / network assertions, GitHub attributes, initial audio lock |
| 2 | Day / night | `themeMix` waits, palette luminance, meta / aria / audio theme, reload persistence |
| 3 | Aircraft design | 12 mesh face counts and muzzle positions, hotkeys, pref persistence |
| 4 | Difficulties | Auto-aim bot (`aimAtEnemy → render → fire → advance`) clears 4 / 8 / 12 real waves; checks initial active counts, pips, records and cues |
| 5 | Launch sequence | 0.1 s phase trace with radar text sampled per phase, cloud peak, no enemies before breakout, 4.15 s combat start |
| 6 | Score and critical rules | Synchronous HUD / delta / pips / alerts, all three critical parts, non-critical then critical, real `spawnEnemyBullet`, weight sums |
| 6b | Arrow-key result navigation | Real arrow keys wrapping / reversing, `activeElement.id`, single `.is-focus` with outline, Enter opens Share / restarts, pause dialog too |
| 7 | Cannon and independent stats | Direct `_firePlayerBullet` muzzle local coordinates; front target one-shot cockpit kill; rear target tail hit (hit +1, no kill, hp 1) then destruction; score stays 100 |
| 8 | Radar and one-key find | Radar pixel count, real `F`, auto-turn / lock without manual aim, firing destroys target and ends assist, steering-key cancel, real HUD button click, behind target auto-turn |
| 8b | Cobra manoeuvre | Builds a locked state with shells in flight and active burst, real `C`; verifies clearing, burst break, cues, HUD and radar text; peak pitch > 0.85 rad, min speed < 22, forced enemy fire and injected shells deal zero damage; recovery, cooldown rejection, second trigger, HUD button click |
| 9 | Pause / mute | Frozen time and enemy positions, `advance` no-op, `P / Esc / button`, `M` classes and labels, pause → log → pause → restart / hangar |
| 10 | Real Web Audio | Real click unlock, scheduled steps and RMS across all five scenes, cue counts, ducked pause, muted master gain while scheduling continues |
| 11 | History | Empty state, three runs, statistics, ranking and highlight, reload, two-step clear, corrupt JSON, dirty data, tie rules |
| 12 | Run sharing | Poster pixels and size, text, scope switch, key isolation, `N` recolour, clipboard / `execCommand` fallbacks, decoded 1080×1440 PNG, native share success / cancel / fallback, auto-close |
| 13 | Career sharing | Career text and poster, theme redraw, PNG file name, return to log, disabled when empty |
| 14 | Responsive layout | 390×844 and 1024×768 overflow, visibility, fit and overlap checks for HUD panels, radar and buttons; mobile radar pixels |
| 15 | Pure logic, models, docs | Eight local-hit samples, `segmentSphere` entry point, cloud density, metadata, difficulty config, four documents exist with length and keywords |
| 16 | Clean run | No page errors, no external requests |

Manual checks: confirm no sound and the hint before the first interaction; play mouse-only and keyboard-only; watch the radar guide pick the nearest enemy, press `F` to auto-turn and lock, press `C` when the red warning appears; trigger cockpit / fuel / pilot critical hits and two non-critical hits; on a phone or device emulation verify drag aiming and the Cobra / Fire touch buttons; toggle `N` with the share modal open and confirm the poster recolours.

## 11. Known Constraints and Future Work

- The renderer uses a Canvas 2D painter's algorithm; faces sort by centre depth, so extreme camera positions can show rare ordering artifacts (mitigated by deck tiles with decal bias and near clipping). There are no real shadows, reflections or post effects.
- Player jets use roughly 500–700 faces; with 12 enemies a frame submits about 2,000+ faces. Software rasterisation yields lower frame rates, while the `dt` clamp of 0.1 s keeps physics stable.
- Audio requires a user gesture; `localStorage` behaviour under `file://` differs slightly between browsers and silently degrades to no persistence when blocked.
- Enemy AI is lightweight (lead pursuit, weave, break-away); difficulty comes from quantity, simultaneous cap, fire density, accuracy and critical weights rather than tactical squad AI.
- The embedded full Smiley Sans makes `styles.css` about 1.6 MB; first parse is slightly heavier than a subset font but fully offline.
- Future: missiles and countermeasures for enemies, aircraft-design parameters with deeper flight-model coupling (keeping the starting score and rules intact), Gamepad API and remappable keys, more poster templates / languages, and optionally TypedArray / WebGL hot paths without ever adding third-party dependencies.
- Remember: no `git commit` or `git push` unless the user explicitly asks. After editing `src/`, run `node tools/build.mjs` and `node --test tests/game.test.mjs`, and keep all four documents in sync.

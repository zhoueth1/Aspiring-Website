# ASPIRE Labs

An Astro site with a scroll-driven Three.js continuous casting model. GSAP controls the narrative and normalized scroll progress; the **casting assembly rotates**, while the orthographic camera retains its orientation.

## Local development

```powershell
npm.cmd install
npm.cmd run dev
```

Open the local URL printed by Astro. Scroll through the process or use the seven chapter links. **Pause motion** stops bubbles, steam, surface movement, and roll rotation; the scroll-linked sequence remains navigable.

## Checks

```powershell
npm.cmd run build
node node_modules/typescript/bin/tsc --noEmit
node --test scripts/casting-flow.test.mjs scripts/casting-fluid.test.mjs scripts/casting-camera.test.mjs scripts/casting-story.test.mjs
```

The geometry tests use Node's native TypeScript support (Node 22.18+). They check the rising flow, wall contact without inward recirculation, surface release, bounded sloshing, profile destinations, fluid transitions, camera continuity, deterministic particle updates and disposal. They do not verify WebGL rendering.

## Astra orchestration

Astra is the frontier model selected in the host. It owns planning, all visual work, and final review. The Qwen roles use the standard Qwen4-35B-A3B UD-Q4_K_XL profile in Strata.

If the endpoint in `local-worker.config.json` is free and Strata is stopped, start the installed profile. On this Windows workstation, run the following in PowerShell.

```powershell
$env:STRATA_DATA_DIR = 'D:\2026\models\Strata-Qwen4\data'
$env:STRATA_INSTALL_DIR = Join-Path $env:STRATA_DATA_DIR 'install'
$strata = Join-Path $env:STRATA_DATA_DIR 'terminal\current\bin\strata.cmd'
& $strata runtime start --profile qwen4-35b-a3b-ud-q4_k_xl --wait 600
```

The worker reuses a ready instance on `127.0.0.1:18080`. If another model is already serving on that endpoint, the worker reports the conflict and leaves that process running.

```powershell
node scripts/astra.mjs warm
node scripts/astra.mjs developer .local-workers/develop.json
node scripts/astra.mjs researcher .local-workers/research.json
node scripts/astra.mjs reviewer .local-workers/review.json
node scripts/astra.mjs verify
```

`warm` waits for Qwen to generate a readiness response. Each Qwen job also waits before it sends repository context. Only run the roles the task needs.

- **Developer** proposes nonvisual edits with `"mode": "edit"`.
- **Researcher** reads the supplied files with `"mode": "inspect"`.
- **Reviewer** uses `"mode": "inspect"` with a short `justification` when a specific risk warrants a second pass.

Each task file has a `task` string and a `files` array of repository-relative paths. Astra reviews and applies accepted proposals, then `verify` runs the Astro build, TypeScript check, and Node tests. Astra inspects those results and performs any visual verification.

## Scene

- `src/scripts/casting-scene.ts` coordinates scroll progress, the profile sequence, lighting and playback.
- `src/scripts/casting-model.ts` builds the machinery, textured steel, cutaway and moving slab.
- `src/scripts/casting-story.ts` supplies chapter targets, profile stops and the water level. `src/scripts/casting-camera.ts` derives framing from the same progress.
- `src/scripts/casting-liquid.ts` shares the moving waterline with the nozzle and bubbles. `src/scripts/casting-flow.ts` drives both jets, upper circulation, and the descending paths that terminate on wall contact.
- `src/pages/index.astro` contains the chapters and team data. `src/styles/global.css` controls the responsive stage.

The open mold and nozzle sections expose the flow. The tundish stays two-thirds full. The changing waterline represents a comparison between the caster and the lab model. It does not depict mixing steel and water. The bubbles follow illustrative paths, with some rising to the meniscus and others popping on the narrow walls. The scene is not a CFD calculation or a dimensioned engineering model. See [Fluid Flow in Continuous Casting](https://ccc.mines.edu/PDF%20Files/Publications/03_AISE_Ch14.pdf#page=9) and [Design of a Submerged Entry Nozzle for Thin Slab Molds Operating at High Casting Speeds](https://www.jstage.jst.go.jp/article/isijinternational/52/9/52_1607/_article).

The water model uses a neutral backlight and animated bubble rims inspired by the 44 Hz Test2 shadowgraphs. The Bubbles chapter shows a separate example from frame 0. Its outline samples the darkest pixel along 32 rays around (2830, 642) at the original 5320 × 4600 resolution. The approximate width and height are the spans of that sampled outline in pixels. The animation is illustrative, and the raw lab images are not bundled.

Reduced motion uses stationary chapter views and starts ambient motion paused. A text diagram and all chapter controls remain available without WebGL. The centered profiles use the prototype names, roles and research topics.

Textures and the ASPIRE LABS slab wordmark are generated locally; there are no external model, image, or font requests. The particle system uses instancing, and stationary machinery is merged by material to limit draw calls.

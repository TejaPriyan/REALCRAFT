# REALCRAFT — 4K 3D Voxel Adventure & Sandbox (PC & Mobile Web Game)

![CI](https://github.com/TejaPriyan/REALCRAFT/actions/workflows/ci.yml/badge.svg)
![License: MIT](https://img.shields.io/badge/License-MIT-cyan.svg)
![Zero Dependencies](https://img.shields.io/badge/Dependencies-Zero-brightgreen.svg)

A zero-dependency-server, modular **Three.js (r128) + React 18 Studio** browser 3D voxel adventure & sandbox featuring a **12-Mission Act I & II Thriller Story Campaign** (*Operation: Shattered Echo & The Frozen Core*), an interactive **Full-Screen World Atlas (`[J]`) with 1-Click Fast-Travel**, **Combat 2.0** (Royal Aegis Perfect Parry + Projectile Reflection, Tactical Dash, 3D Damage Popups & 2-Phase Void Titan Boss), **5 Vehicles** (GT-Super, Royal Chopper, All-Terrain Neon Hoverbike, Deep-Sea Mini-Sub & Speedboat + Garage Paint/Stage Tuning), **Survival 2.0** (Wheat Farming, 3D Fishing Rod, Elixirs, Sentinel Laser Turrets & Blood Moon Sieges), **W3C Gamepad API** support, persistent user preferences, offline-capable PWA caching, and RFC 6455 WebSocket **LAN Co-op 2.0**.

## Quick Start

### Option A: Local Server + Live LAN Co-op (Recommended)
```bash
npm start
# or: node server.js
```
Open http://localhost:8765/ in your browser.

To let friends on the same Wi-Fi/LAN join your Co-op room, bind to all interfaces:
```bash
HOST=0.0.0.0 npm start
```
Then open `http://<YOUR_LOCAL_IP>:8765/`, press `P` (Menu), enter matching **Room Codes** in **LAN Co-op Room**, and click **Join / Host**. Joining peers automatically sync to the host's world seed.

### Option B: Static Hosting (Vercel / GitHub Pages) + External Co-op Relay
Deploy directly as a static site (includes `vercel.json` security headers and full offline `sw.js` precaching). To connect static deployments to an external WebSocket Co-op relay, append `?ws=wss://your-relay.example.com/ws` to the `play.html` URL.

### Option C: Direct Browser File Open
Open [`index.html`](./index.html) directly in Chrome, Edge, Firefox, or Safari. (Note: LAN Co-op WebSockets without `?ws=...`, PWA Service Worker caching, and bundling all project files in `.ZIP Export` require serving over HTTP.)

## Verification & Testing

Zero external `npm` packages are required — everything runs on built-in Node.js (`>= 18`):

```bash
# Run JS syntax check, manifest.json / vercel.json validation, sw.js precache audit & DOM ID checks
npm run check

# Run automated server security, RFC 6455 WebSocket & voxel engine test suites
npm test
```

## Project Structure

| File | Responsibility |
| :--- | :--- |
| `index.html` | REALCRAFT showcase website with interactive 3D Three.js diorama, Curated Seed Gallery, Saved Worlds manager & PWA Install button |
| `play.html` | Dedicated full-screen 3D WebGL game page (PC, Mobile & Gamepad UI, Enchantments, Achievements, World Atlas, World Manager & Co-op) |
| `manifest.json` | Progressive Web App (PWA) install manifest for mobile/desktop standalone play |
| `sw.js` | Network-first Service Worker precaching all local `js/*.js` modules + offline query-agnostic navigation fallback (bypasses `/ws`) |
| `assets/icon.svg` | Crisp vector isometric voxel emblem app icon |
| `css/site.css` | Showcase website design system, full-bleed 3D hero, theatre, shader slider & launchpad |
| `js/site.js` | Delta-time 3D voxel archipelago, Day/Sunset/Nether/Sanctum switcher, theatre visualizer, PBR/Anime slider & sanitized saved worlds UI |
| `css/styles.css` | In-game HUD, achievement banners, oxygen bubbles, touch-size scaling & mobile controls |
| `server.js` | Hardened zero-dependency Node.js HTTP file server (security headers, symlink/dotfile blocking, GET/HEAD-only) + RFC 6455 WebSocket Co-op relay (`/ws`) |
| `js/zip-export.js` | Pure-JS CRC32 `.ZIP` packager bundling modular project files (skips optional blocked files gracefully) |
| `js/constants.js` | Block/item IDs, opaque forest leaves for 3x lower triangle count + shadows, tool stats & 53 crafting/smelting recipes |
| `js/audio.js` | Spatial Stereo 3D Web Audio synthesizer with zero-GC reusable white-noise buffer + ambient soundtrack |
| `js/noise.js` | Seeded 2D Perlin/value noise generator for deterministic terrain & biomes |
| `js/textures.js` | Procedural 4K `128x128` per-tile PBR texture atlas, bump map & animated water map |
| `js/icons.js` | Isometric 3D block & custom tool/gear icon renderer for HUD & modals |
| `js/world.js` | Fast-path padded chunk mesher (`meshPaddedChunk`), `VoxelWorld` terrain, monotonic `modVersion`, chunk pruning & landmarks |
| `js/scene.js` | Three.js renderer, GLSL shaders (HDR bloom, god-rays, guarded underwater caustics, aurora, rainbow), sculpted 3D weapons & full GPU cleanup |
| `js/mobs.js` | Passive mobs, hostiles, Royal Villagers, Tameable Wolves, Blazes, Frost Wraith, Obsidian Golem & 2-Phase Void Titan Boss |
| `js/state.js` | Central game state, 12-mission campaign, XP perks, 10 Achievements, 5 Arcane Enchantments, haptics & inventory helpers |
| `js/ui.js` | Escaped world manager UI, vitals, hotbar, crafting, enchants, achievements, minimap & Interactive World Atlas |
| `js/combat.js` | Raycasting, portals, Aegis Shield parry cooldown & reset, Redstone, explosions & combat hooks |
| `js/input.js` | Keyboard (`e.repeat`-guarded toggles), pointer-lock mouse, mobile analog thumbstick & independent W3C Gamepad input |
| `js/chunks-save.js` | 2-Worker chunk meshing pool with fallback recovery, complete frontier streaming, far-chunk pruning, validated JSON I/O & orphan slot cleanup |
| `js/physics.js` | Collision, 5-vehicle physics, underwater oxygen, Jetpack/Glider/Grapple, block-colored break particles, mob AI & sky/weather |
| `js/multiplayer.js` | Real-time WebSocket Co-op client (`?ws=` relay support), host seed sync, validated `/tp`, 3D remote avatars & block sync |
| `js/modals.js` | Modal handlers, persistent `realcraft_prefs_v1` user preferences, clean respawn/New World resets & SW registration |
| `js/loop.js` | World bootstrap, 60s auto-save tick, adaptive FPS & throttled HUD updates |
| `js/studio.js` | 4-tab React 18 World Studio, 3D Blueprint Builder + 15-step Undo, Custom Waypoints & offline fallback |
| `scripts/syntax-check.js` | Automated syntax, JSON manifest, SW precache & HTML/JS DOM ID integrity validator |
| `tests/*.test.js` | Zero-dependency `node:test` suites covering server security, RFC 6455 WebSocket relay & voxel engine invariants |

## Controls
- **`WASD` / Left Stick**: Walk / Drive / Steer Chopper, Hoverbike, Mini-Sub or Speedboat
- **`Space` / Gamepad A**: Jump / Swim / Hold mid-air for Sky-Glider Wings / Handbrake Drift / Ascend Chopper or Mini-Sub
- **`Left Ctrl` / Mobile Dash / Gamepad B**: Tactical Dash Dodge (with i-frames)
- **`Right-Click` with Royal Aegis Shield**: Block (`-85%` dmg) + `0.34s` Perfect Parry (`0.75s` cooldown, reset instantly on Perfect Parry!)
- **`Shift`**: Sprint / Nitro Boost in GT-Super, Speedboat & Neon Hoverbike
- **`C`**: Sneak (ledge safety) / Descend Chopper or Dive Deep-Sea Mini-Sub
- **`X`**: Fire Turbo Jetpack · **`U` / `Shift+U`**: Garage Paint Cycle / Engine Stage Upgrade
- **`R` or Right-Click**: Enter/Exit GT-Super, Chopper, Hoverbike, Mini-Sub, or Speedboat
- **`J` or Click Radar**: Full-Screen Interactive World Atlas & 1-Click Landmark Fast-Travel
- **`T` / `Y`**: Co-op Live Chat Bar (`[T]`, supports `/tp <x> [y] <z>`) & 3D Sky-Beam Waypoint Ping (`[Y]`)
- **`V`**: Cycle 1st-Person / 3rd-Person / Vehicle Cockpit Camera · **`G`**: Toggle 4K PBR vs. Anime Cel Shader
- **`B`**: Toggle React World Studio, 3D Blueprint Builder, Blood Moon & Boss Spawner
- **`E`**: Backpack (53 Recipes, Furnace, Enchants, Awards, 12-Mission Story Journal) · **`Tab`**: Radar · **`F3`**: Telemetry · **`P`**: Menu & LAN Co-op

## License

Released under the [MIT License](./LICENSE).

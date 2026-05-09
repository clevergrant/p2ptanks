# P2P Tanks — Game Design Document

## 1. Vision

A faithful homage to the classic 2D artillery games (Scorched Earth, Worms' lineage, QBasic GORILLAS) with crisp 16-bit pixel art, a deep arsenal of silly-to-devastating weapons, destructible terrain, and friction-free P2P multiplayer over the browser. Two friends should be able to share a 6-character code and be lobbing nukes at each other within 30 seconds, with no install, no accounts, and no central game server.

## 2. Pillars

1. **Pick-up-and-play** — runs in any modern browser, no signup, no client install.
2. **Hot-seat-feel online** — turn-based pace means latency doesn't matter; play comfortably across continents.
3. **Toy-box arsenal** — weapons should be funny, varied, and occasionally absurd. Discovery is half the fun.
4. **Authentic 16-bit aesthetic** — limited palette, chunky pixels, CRT-era SFX. Modern conveniences (smooth input, scaling) but nothing that breaks the look.

## 3. Reference Points

- **Scorched Earth (1991)** — weapons variety, shop, wind, deformable terrain.
- **Worms (1995)** — readable silhouettes, charming destruction, comedic weapons.
- **GORILLAS.BAS (1991)** — the elemental angle/power loop.
- **Pocket Tanks** — modern, snappy pacing, weapon-pack expandability.

## 4. Core Gameplay Loop

1. Players take turns.
2. On your turn: move tank within fuel budget → pick weapon → set angle and power → fire.
3. Projectile arcs under gravity, affected by wind.
4. Impact damages tanks within blast radius and deforms terrain.
5. Tanks fall when their support is blasted away.
6. Last tank standing wins the round.

Match = best-of-N rounds (default 3).

## 5. Match Structure

- **Players per match:** 2 (MVP). 3–4 free-for-all (stretch).
- **Round length:** ~3–8 minutes typical.
- **Turn timer:** 30s (configurable).
- **Win condition:** opponent's tank destroyed. Sudden death (rising water / shrinking sky) if turn limit exceeded.

## 6. Controls (browser, keyboard + mouse)

| Action | Input |
|---|---|
| Move tank | ← / → (consumes fuel) |
| Aim cannon | ↑ / ↓ (fine), or mouse drag |
| Adjust power | hold Space (charge meter) or scroll wheel |
| Cycle weapons | Q / E or number keys |
| Fire | release Space, or click |
| Pause / menu | Esc |

Touch controls are a stretch goal, not MVP.

## 7. Mechanics Detail

- **Terrain:** 1-bit destructibility mask over a rendered tile/sprite layer. Pixel-accurate craters.
- **Physics:** simple per-frame integration. Gravity constant + horizontal wind. Wind shown as arrow + numeric strength at top of screen, randomized each turn.
- **Fuel:** small per-turn budget for tank movement. Encourages commitment to position.
- **Health:** 100 HP per tank. Falling damage applies (drop > N pixels).

## 8. Weapons (MVP set of ~10)

| Weapon | Behavior |
|---|---|
| Small Missile | Baseline single-shot, low damage. Free / unlimited. |
| Big Missile | Bigger blast, limited ammo. |
| Baby Nuke | Huge crater, screen-shake. |
| Cluster Bomb | Splits into 5 bomblets near apex. |
| Dirt Clod | Adds terrain (defensive). |
| Dirt Wall | Drops a vertical column of terrain. |
| Roller | Rolls along terrain after impact. |
| Tracer | No damage, shows trajectory. Unlimited. |
| Funky Bomb | 5 colored bouncing bomblets. |
| Teleport | Move tank to clicked location. |

Stretch arsenal (post-MVP): Napalm, Laser, MIRV, Earthquake, Tsunami, Riot Bomb, Shotgun Shell, Homing Missile.

Each weapon defined in a single config file for easy iteration.

## 9. Progression

- **Per-round:** equal arsenal, no shop. Pure skill.
- **Per-match:** stretch goal — Pocket Tanks-style weapon draft between rounds.
- **No metaprogression.** No accounts, no XP, no unlocks across matches. Keeps the design honest and the architecture simple.

## 10. Audio / Visual Style

- **Resolution:** 320×200 internal, integer-scaled to fit window. Pillarbox/letterbox as needed.
- **Palette:** 16-color fixed palette per scene (separate palettes for terrain biomes — desert, arctic, lunar, jungle).
- **Animation:** sprite-based. Tanks have ~4 frames of tread animation, recoil on fire.
- **VFX:** dithered explosions, screen shake, particle dust on impact.
- **SFX:** chiptune-style — short PC-speaker-flavored samples (square waves, noise channel for explosions).
- **Music:** one looping track per biome, optional, low-key. MOD/XM-style.

## 11. Rendering Architecture

Two layered canvases:

1. **Inner offscreen canvas (320×200, Canvas 2D)** — the game renders here at native pixel-art resolution. Tank sprites, terrain, projectiles, UI overlays.
2. **Outer visible canvas (fullscreen, WebGL)** — each frame, the inner canvas is uploaded as a texture and drawn to a fullscreen quad with no smoothing (one game pixel = N×N screen pixels). A fragment shader applies post-FX (CRT scanlines, phosphor glow, chromatic aberration) and any GPU-native effects we want to layer on — particles, lighting, explosion shockwaves.

This preserves authentic chunky pixels for sprite work while giving us a real shader surface for effects, without forcing the game logic to deal with WebGL.

### 11.1 CPU-authority, GPU-mirror

Game state that affects gameplay lives on the CPU and is the source of truth. The GPU holds a synchronized mirror used only for rendering.

- **CPU-authoritative:** tank positions / HP / fuel, turn order, wind, ammo, score, **the terrain destructibility mask**.
- **GPU-only, drift-OK:** particles, smoke, screen shake, dynamic lighting, post-FX, decorative explosion VFX.

When the terrain changes (a crater is punched), the operation is applied identically to the CPU mask **and** the GPU texture in the same step. Network messages describe the change as a small event (e.g. `{type: "explosion", x, y, radius}`), so both peers apply the same mutation to both representations and stay in sync. We never read pixels back from the GPU to drive game logic — that would invert the authority and be slow.

## 12. Multiplayer Architecture

The implementation lives in the vendored [`easy-p2p-netcode`](https://github.com/clevergrant/easy-p2p-netcode) submodule (`vendors/easy-p2p-netcode`). This GDD describes the contract — connection model, message shape, signaling flow — that the library is expected to honor. Game-specific logic (turn rules, weapon resolution, terrain mutation) lives in this repo and consumes the library's transport.

### 12.1 Connection model

- **Transport:** WebRTC `RTCDataChannel` between exactly two browsers (provided by the library).
- **Topology:** direct peer-to-peer. Once connected, **no game data ever touches our infra**.
- **Authority model:** turn-based state replication. The acting peer simulates their own turn locally and sends the resulting state delta (projectile path, final crater mask edits, damage dealt, new tank positions) to the other peer, who applies it. Cheating is out of scope, so simplicity wins over verification.
- **Runtime split:** the library exports two surfaces — a browser client (`easy-p2p-netcode`) and a signaling handler (`easy-p2p-netcode/signaling`). The browser client runs under Bun-bundled code; the signaling handler is plain Node-compatible TypeScript, since Netlify Functions run on Node 18+, not Bun (build-time Bun is fine).

### 12.2 Signaling

- **Hosting:** Netlify Functions (serverless) + Netlify Blobs for ephemeral state.
- **Flow:**
  1. Host clicks "Create Game" → client generates a 6-char human-readable code (e.g. `THUNDR`).
  2. Client `POST /api/session` with `{code, offerSDP}`. Stored in Blobs with 60s TTL.
  3. Friend enters code, client `GET /api/session/:code` retrieves offer, generates answer, `POST`s answer back.
  4. Host short-polls `/api/session/:code` for the answer. ICE candidates exchanged the same way.
  5. Once peers connect, session record is deleted. Server is out of the loop forever.

- **Estimated cost @ ~10 players/month:** $0. Free tier on Netlify covers 125k function invocations and 100k blob ops/month — we'd use roughly 50.

### 12.3 NAT traversal

- STUN: use a free public STUN server (Google's `stun.l.google.com:19302`) for NAT discovery. STUN is cheap and stateless; piggybacking is industry-standard.
- TURN (relay): **not provided**. ~10–20% of connections may fail on strict/symmetric NATs. MVP shows a "couldn't connect — try a different network or hotspot" message. Hosting our own TURN is a future decision if the failure rate proves painful — note that TURN also has security value (it hides each peer's IP from the other; see §13).

### 12.4 Resilience

- **Disconnection:** if the data channel closes mid-match, show "opponent disconnected" and offer a Rematch button (which re-runs signaling).
- **Reconnection:** out of scope for MVP. The simplicity is worth more than the recovery.

## 13. Security

The threat model is **a malicious peer attacking the other peer**, not strangers attacking the lobby. Players invite their own friends; if they invite an "angry friend," our job is to make sure the worst that can happen to the victim is "the game crashes," not "their machine is compromised" or "their identity is exposed beyond what's normal for any internet game."

### 13.1 What the browser already protects

- The browser sandbox prevents the peer from reading files, accessing other origins, or running native code. They are confined to whatever data your page is willing to process.
- The same-origin policy and cross-origin restrictions apply normally. WebRTC does not bypass them.

### 13.2 Hostile-input discipline (the main attack surface)

Every byte arriving on the data channel is treated as adversarial. Non-negotiable rules for any code touching peer messages:

- **Schema-validate every message.** Use a strict validator (Zod or hand-rolled) that checks message type, all field types, allowed enum values, and numeric ranges. Reject and drop anything that doesn't match. No exceptions, no "we know this peer."
- **Never `eval`, `new Function`, or `setTimeout(string)` on peer-supplied data.** Forbidden in lint config.
- **Never `innerHTML`, `outerHTML`, `insertAdjacentHTML`, or `document.write` peer-supplied strings.** Use `textContent` for chat and player names. CSP will also block inline scripts as a backstop.
- **Cap message size and rate.** Drop messages over 8 KB. Drop the connection if a peer sends > 200 messages/sec or sustained > 50 messages/sec for 5 seconds.
- **Cap allocations driven by peer data.** If a message says "spawn 50,000 particles," refuse. All collection sizes have hard upper bounds.
- **Numeric sanity:** reject `NaN`, `±Infinity`, and out-of-range values from peer messages. Tank positions, angles, and powers all have known valid ranges.
- **Names and chat:** length-limit (32 chars / 200 chars), strip control chars, render via `textContent`. No markdown, no rich text, no URL auto-linking.

### 13.3 Content Security Policy

The site serves a strict CSP that:

- `default-src 'self'`
- `script-src 'self'` — no `'unsafe-inline'`, no `'unsafe-eval'`
- `style-src 'self'`
- `connect-src 'self' wss: stun:` (only what WebRTC + signaling need)
- `frame-ancestors 'none'` — prevents click-jacking embedding
- `base-uri 'none'`
- `object-src 'none'`

If a logic bug ever lets peer data leak into the DOM as HTML, CSP prevents it from executing.

### 13.4 Signaling endpoint hardening

- **Codes are session tokens.** Treat them like single-use access tokens for that session.
- **Rate-limit the function** by IP (e.g. 30 req/min) to prevent code-guessing brute force. With a 6-char alphanumeric space (~2B) and a 60s TTL, this is computationally infeasible anyway, but defense-in-depth is cheap.
- **Code charset** excludes ambiguous characters (`O/0`, `I/1`, etc.) — both for UX and to keep the printable space tight.
- **TTL all signaling records** to 60 seconds and **delete on connection.** Stale offers expire automatically.
- **One-shot answer slot.** Only the first valid answer for a code is accepted; subsequent answers are rejected. Prevents a third party who guessed a code from racing to insert their own answer.
- **No PII in signaling records.** Just SDP and ICE candidates. No names, no chat, no IPs beyond what SDP inherently contains.
- **CORS:** signaling endpoints only accept requests from the game's origin.

### 13.5 IP exposure (the unfixable bit, honestly disclosed)

WebRTC reveals each peer's IP to the other. This is intrinsic to how P2P works without a relay. Practical implications:

- **What a peer can do with your IP:** approximate geolocate you, attempt a port scan (almost always blocked by home NAT), or send unsolicited UDP packets (attempted DDoS — easy for them, easy to attribute, doesn't compromise anything).
- **What they cannot do:** access your machine, read your network traffic, or impersonate you.
- **Mitigation:** routing all traffic through a TURN relay would hide IPs, but TURN costs money at scale and adds latency. The MVP does not provide TURN. The lobby UI will note "playing P2P shares your IP with your opponent, like most voice and game P2P." We may add an opt-in TURN relay later for users who want it.

### 13.6 Dependency hygiene

- Pin all dependency versions; renovate weekly with review.
- The `easy-p2p-netcode` submodule is pinned by commit SHA, not by branch. Updates are explicit, reviewed pulls — never floating.
- Prefer the standard library and small, well-known packages over sprawling ones. Every dependency is a supply-chain attack surface.
- No runtime fetch of third-party scripts. Everything is bundled at build time and served from our origin.
- Subresource Integrity (SRI) for any unavoidable cross-origin asset.

### 13.7 What we explicitly do not defend against

- Cheating between peers (aim assist, modified clients, lookahead trajectory display). This is acceptable for friends-only play.
- DDoS of either peer's home connection. If your "friend" floods your connection, end the game and block them in your own life.
- Side-channel timing attacks. Not relevant to the attack surface here.
- Browser zero-days. We can't.

## 14. Match Flow (UX)

1. **Title screen** — "Create Game" / "Join Game" / "Local Hot-Seat".
2. **Lobby** — host sees code; both see opponent name (free-text, no auth) and biome/round-count selector. Host has the controls; guest sees ready toggle. Names are length-limited and rendered as plain text (see §13.2).
3. **Match** — alternating turns with 30s timer.
4. **Round end** — kill cam, scoreboard.
5. **Match end** — rematch button (reuses connection, no re-signaling).

## 15. Tech Stack

| Layer | Choice | Why |
|---|---|---|
| Renderer | Canvas 2D (game) + WebGL (post-FX) | Two-canvas pipeline per §11; pixel-art rendering plus shader surface |
| Language | TypeScript | Type safety pays off heavily for message validation |
| Physics | Custom, small | Match scope; no need for a physics engine |
| Networking | [`easy-p2p-netcode`](https://github.com/clevergrant/easy-p2p-netcode) (vendored submodule at `vendors/`) | Wraps WebRTC `RTCDataChannel` + signaling handler; reusable across future P2P games |
| Signaling | Netlify Functions + Blobs (Node 18+ runtime) | Free tier; functions handler imported from the netcode library |
| Validation | Zod | Schema enforcement at the netcode boundary; matches the library's own dep |
| Tooling (install / dev / build / test) | Bun | Single tool for package management, dev server, bundling, and tests |
| Hosting (client) | Netlify static | Same deploy as functions; CSP headers via `_headers` file |
| Audio | Web Audio API | Built-in, sufficient for chiptune SFX |
| Asset pipeline | Hand-authored PNGs + JSON sprite sheets | Small scope; no Aseprite-export tooling needed yet |

No game engine (Unity, Godot, Phaser). The scope is small enough that a custom engine is a feature, not a burden — and it keeps the codebase focused and the dependency surface small.

## 16. Scope: MVP vs. Future

### MVP (target: playable end-to-end)
- 2-player only
- 1 biome
- ~10 weapons
- State-replication netcode with strict schema validation
- Code-share matchmaking via Netlify Functions
- Strict CSP, hardened signaling endpoints (per §13)
- Two-canvas rendering with at least one post-FX shader pass (CRT/scanlines)
- Basic SFX, no music
- Desktop browsers (Chrome/Firefox/Safari)

### V1.0
- 3 biomes
- Full ~20-weapon arsenal
- Music
- Lobby polish (avatars, names, color picker)

### Post-1.0 / Stretch
- 3–4 player free-for-all
- Touch controls / mobile layout
- Replay system (record turn-by-turn state deltas; replay them locally)
- Spectator mode (third peer joins read-only)
- Custom maps / map editor
- Optional TURN relay for IP-privacy and strict-NAT users

## 17. Open Questions

- **Code length / format:** 6 chars from a no-ambiguous-glyph alphabet (~30^6 ≈ 700M) — overkill for 10 concurrent sessions but resistant to typos. Confirm before locking in.
- **Asset sourcing:** original pixel art vs. CC-licensed packs vs. AI-generated. Affects timeline.
- **Audio sourcing:** same question.
- **Hosting choice:** Netlify is the assumed default; Cloudflare Workers + KV is comparable on free tier and slightly faster globally. Decide before deploying.
- **Chat in MVP?** Players can already voice-call. Adding text chat doubles the input-validation surface area. Default no, revisit.

## 18. Non-Goals

- Matchmaking against strangers / public lobbies
- Ranked play / ELO / leaderboards
- Persistent accounts or progression
- Anti-cheat
- Mobile-first design
- Real-time (non-turn-based) modes
- Hiding your IP from the friend you invited (see §13.5)

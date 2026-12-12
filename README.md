# DEAD ON

**The split-second smashdown.** A retro 80s arcade precision-tap game. Jacked athletes face off on joust pedestals: one tap per round, closest to the target in milliseconds wins.

Play: https://mrbowes.github.io/deadon/ (portrait, phone-first; Space bar works on desktop)

## Tournament (main single-player mode)
- Pick a difficulty (Easy ×1, Normal ×1.5, Hard ×2, Brutal ×3), then climb **the ladder**: 9 random opponents (best of 3, getting sharper as you climb), then a **boss** one level above your difficulty (best of 5; Brutal's boss is GODLIKE).
- **Scoring:** only rounds you win in matches you win count. Each one is worth `1000 / (1 + (ms/22)^1.7)` points: 1,000 for a dead-on, ~800 at 10ms, ~450 at 25ms, ~200 at 50ms. A perfect run is 21 rounds = 21,000 base points.
- +500 per flawless match, −2,000 per continue used (3 continues, 10-second arcade countdown), then the difficulty multiplier.
- Runs autosave after each match; choose TOURNAMENT → RESUME RUN to carry on.
- Finish (or game over) → score tally → 3-letter initials if you make the top 10 → leaderboard. The board has WORLD (Firebase Firestore, `src/online.ts`) and THIS DEVICE tabs; scores that fail to upload are queued and retried.

## Gameplay
- **Quick Match** vs one of 8 CPU athletes, or **2 players** taking turns on one device
- Each round is a random challenge. You get **one tap**. Your score is how many ms early or late you tapped.
- Tapping during the 3-2-1 countdown is a **false start**: you lose the round.
- In 2-player mode both players get the identical challenge (same seed), and scores stay hidden until both have tapped.
- Best of 3 / 5 / 7. Ratings: DEAD ON!! (0ms, triggers a full-arena celebration), LEGENDARY (<10), BEEFCAKE (<30), PUMPED, SWEATY, DOUGHY, WET NOODLE.

### Challenges
| Name | What to do |
|---|---|
| Spin Cycle | Blade spins (accelerating) – tap on the skull |
| Whiplash | Spinner that reverses direction once |
| The Sweep | One pass across a bar |
| Ping Pong Pain | Bounces back and forth, faster each pass |
| Ghost Bar | Indicator vanishes before the target |
| Ring of Doom | Shrinking ring must match the target circle |
| Shockwave | Expanding ring must match the target circle |
| Blind Clock | Tap at an exact time; the clock goes dark after 1s |
| Power Surge | Power meter rises and falls past a line |
| Drop Zone | Dumbbell drops (with gravity) through a catch line |
| Joust Swing | Pugil stick pendulum smacks an opponent's head |

### Settings
Overkill mode (loser explodes into cartoon gore that splatters the screen), CPU level, match length, challenge tips (shown in the next-event preview), sound, music, announcer (browser speech), vibration (Android only).

## Tech
- Vite + TypeScript, plain HTML canvas, no runtime dependencies
- Renders at 216px wide (height follows the phone's aspect ratio), scaled up with crisp pixels
- All art is procedural: fighters are generated from a seed (`src/fighter.ts`), with automatic muscle shading
- All audio is synthesized with WebAudio (`src/audio.ts`), so there are no asset files
- Tap timing uses the pointer event's high-resolution timestamp, not the frame time
- Installable to the home screen (manifest + network-first service worker), keeps the screen awake during play

```bash
npm install
npm run dev      # http://localhost:5173/deadon/
npm run build    # outputs dist/
```

Pushing to `main` deploys to GitHub Pages via `.github/workflows/deploy.yml`.

## Code map
| File | Purpose |
|---|---|
| `src/main.ts` | Boot, input (precise timestamps), render loop, wake lock |
| `src/game.ts` | Match flow: VS → ready (next-event preview) → 3-2-1 → play → reveal → celebrate |
| `src/challenges.ts` | The 11 challenge types + preview icons (deterministic per seed) |
| `src/ai.ts` | CPU roster, scoring, rating tiers |
| `src/fighter.ts` | Procedural pixel athletes + name generator |
| `src/fx.ts` | Particles, confetti, fireworks, foam fingers, gore + drips |
| `src/arena.ts` | Arena backdrop, crowd, spotlights, pedestals |
| `src/menu.ts` | Home and settings screens |
| `src/tournament.ts` | Tournament run state, opponents, scoring, local leaderboard storage |
| `src/tscenes.ts` | Tournament screens: difficulty, ladder, boss intro, continue, tally, initials, leaderboard |
| `src/gfx.ts`, `src/font.ts` | Pixel primitives and 5×7 bitmap font |

## Future ideas
Customizable outfits · online matches · App Check / server-side score verification

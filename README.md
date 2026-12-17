# WarTeach — Grimdark Tabletop Academy

A 3D tabletop miniatures wargame that **teaches you how to play**. Move squads, shoot, charge and fight over objectives with real dice-roll rules, against the AI, a friend on the same screen, or a friend online.

Built with **Vite + React + three.js** (react-three-fiber), with **Bun** for the package manager, tests and the multiplayer server.

> **About the factions and stats.** WarTeach is an independent, fan-style trainer for the grimdark sci-fi miniatures *genre*. It uses the genre's familiar rules: M/T/Sv/W/Ld/OC statlines, Hit → Wound → Save → Damage, AP, invulnerable saves, Feel No Pain, objective control, Command Points, Stratagems and Battle-shock. Every faction, unit, weapon, ability and number in it is **original**. It does not include any official Games Workshop names, datasheets or points values. Once you know these rules, you can pick up any game that uses them.

## Quick start

```bash
bun install
bun run dev        # game server (:8787) + Vite dev server (http://localhost:5173)
```

Open http://localhost:5173 and choose **Learn to Play**.

| Command | What it does |
| --- | --- |
| `bun run dev` | Dev mode: Vite with hot reload, plus the WebSocket server for online play |
| `bun run start` | Production build, then serve the game **and** online rooms from one port (`WARTEACH_PORT`, default 8787) |
| `bun test` | Rules-engine tests, 72 AI-vs-AI fuzz battles, determinism, tutorial setup and the online server |
| `bun run typecheck` | TypeScript check |

## Ways to play

- **Learn to Play.** A guided battle on a dedicated training map. An 18-lesson coach walks you through selecting units, reading a datasheet, the Command phase, moving onto objectives, Advancing, auras, shooting with line of sight and cover, reading the dice, charging, fighting, the enemy turn, scoring, Battle-shock and Stratagems. Each lesson checks what you actually do on the board, and the AI waits for you before it takes its first turn.
- **Battle the AI.** A computer general that holds objectives, picks its targets, charges, falls back and spends CP.
- **Hot-seat.** Two players share one device, with a "pass the device" screen between turns.
- **Online.** One player creates a room and shares its 5-letter code; the other joins. Both muster armies and press Ready, and the host starts the battle. The server runs the same rules engine and **checks every action** before sending it on, so a modified client can't cheat. If you lose connection, reload the page and rejoin your seat.

To play across the internet, run `bun run start` on a machine your friend can reach (or put a tunnel in front of it) and both open its address. `VITE_WARTEACH_SERVER=wss://host/ws` points a client build at a different server.

## How the game teaches

- **Coach panel.** Every phase is explained, with a "do this now" hint that reacts to the current situation.
- **Hover anything.** Stats, weapon keywords, abilities, Stratagems and phase names all have tooltips.
- **Attack preview.** Select a unit and hover an enemy to see the dice you need for each step, the odds, and the expected damage. The game spells out why: for example "S4 vs T3 → 3+", "Save 5+, AP-1 → 6+, +1 cover → 5+".
- **Dice tray.** Every attack is shown step by step (Attacks, Hit, Wound, Save, Damage, Feel No Pain), with critical hits and re-rolls marked. Casualties are removed only once the dice have been shown.
- **On-board overlays.** Move range, Advance range, the 1" zones you can't enter around enemies, weapon ranges and half range, line of sight (clear / in cover / blocked, with the blocking terrain highlighted), the 12" charge ring with your exact chance to succeed, aura circles, and who controls each objective.
- **Rules Codex.** Every rule in one place, with an interactive Strength-vs-Toughness table and an odds calculator for any weapon against any unit.
- **Datasheets.** Browse every unit as a rotating 3D model next to its full profile.

## Rules summary

Battles last 5 rounds on a 44" × 30" table. Each turn has five phases:

1. **Command.** Both players gain 1 CP. Units below half strength take a Battle-shock test (2D6 ≥ Ld). From round 2, you score 5 VP for each objective you control (15 VP max per turn).
2. **Movement.** Move up to M", Advance (+D6", then only ASSAULT weapons and no charge), Fall Back out of combat, or Remain Stationary (HEAVY +1 to Hit).
3. **Shooting.** Per-model range and line of sight. Ruins block sight through them and give cover (+1 save).
4. **Charge.** Charge an enemy within 12" by rolling 2D6. Units that charge fight first.
5. **Fight.** Units that charged fight first, then players take turns picking units to fight.

Stratagems: *Tactical Re-roll*, *Hold Fast!*, *Frag Volley*, *Counter-strike*.
Weapon keywords: ASSAULT, HEAVY, PISTOL, RAPID FIRE, BLAST, SPRAY, KILLSHOT, CHAIN HITS, RUPTURE, TWIN, SEARING, BANE, IGNORES COVER, INDIRECT FIRE, LANCE.

## Factions

| Faction | Style | Units |
| --- | --- | --- |
| **The Ashen Legion** | Elite: few, tough, hard-hitting | Oathsworn Wardens, Ember Knights, Pyre Gunners, Ash Castellan, Pyrewalker |
| **The Verdant Maw** | Horde: fast swarms and monsters | Skitterlings, Rendclaws, Venomspitters, Brood Matriarch, Bilegut |
| **The Gilded Concord** | Resilient: machines that rise again | Concord Automatons, Gilded Lancers, Phasewings, Concord Overseer, Sun Colossus |

Armies are built to a points limit: Skirmish (500 pts) or Clash (750 pts).

## Project layout

```
src/game/        Pure, deterministic rules engine (no React, no three.js)
  engine.ts      applyAction(state, {by, action}) → new state | error
  combat.ts      attack sequence, modifiers, wound allocation, expected damage
  queries.ts     geometry, line of sight, cover, movement and charge validation
  ai.ts          AI general
  data/          factions & datasheets, glossary, maps
src/three/       react-three-fiber battlefield: procedural miniatures, terrain, overlays, effects
src/ui/          HUD, unit cards, dice tray, coach, menus, codex, datasheets, online lobby
src/tutorial/    guided lessons
src/net/         online protocol + WebSocket client
server/          Bun server: rooms, server-side checking of every action, static hosting
tests/           bun test suites
```

The engine is a pure reducer with a seeded RNG stored in the game state. The same actions always produce the same battle, which is what lets the server check every action and keep both players' screens in sync.

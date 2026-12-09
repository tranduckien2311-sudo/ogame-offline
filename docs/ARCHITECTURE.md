# OGame Offline PWA — Architecture

## Overview
A 100% client-side, mobile-first **Offline Progressive Web App (PWA)** inspired by OGame (including **3 Character Classes**, **4 Lifeforms Races**, **6-round Combat**, **20–30 Autonomous Bots**, **Structured Diplomacy & Alliances + ACS**, and **Export/Import Save**).

## Tech Stack
- **Frontend & Engine:** TypeScript, React 18+, Vite, Tailwind CSS, Lucide Icons, `vite-plugin-pwa`
- **Persistence:** IndexedDB (`src/storage/db.ts`) with automatic periodic saves + JSON Export/Import
- **Simulation:** Pure TypeScript timestamp-based engine (`src/engine/`):
  - Lazy evaluation (`now - lastUpdated`) for real-time resource production & instant offline catch-up when reopening the app.
  - Optional `pauseWhenClosed` setting vs real-time clock progression.
- **Testing:** Vitest (`npm test`)

## Module Ownership
- `src/types/game.ts` — Shared immutable TypeScript contracts (owned by Architect)
- `src/data/` — Static game catalogs (buildings, research, ships, defenses, rapid fire, 3 classes, 4 lifeforms races, Vietnamese diplomacy templates)
- `src/engine/` — Pure deterministic game math & simulation:
  - `formulas.ts` (costs, production, energy, storage, build time, flight time/fuel)
  - `combat.ts` (6-round OGame combat simulator: shields, <1% bounce, <70% hull explosion, rapid fire, loot, debris, moon chance)
  - `fleet.ts` (fleet dispatch, arrival resolution for Attack, ACS Attack/Defend, Transport, Deploy, Espionage, Harvest, Colonize, Expedition)
  - `economy.ts` (tick & offline catch-up for resources, queues, population/food)
  - `lifeforms.ts` (Humans, Rock'tal, Mechas, Kaelesh bonuses & tech effects)
- `src/ai/` — Autonomous Bots & Diplomacy:
  - `botEngine.ts` (Utility AI for Miner, Fleeter, Turtle, Raider; Fleet Save; combat pre-simulation)
  - `diplomacy.ts` (Relation scores `-100..+100`, structured diplomacy actions, Alliance/ACS cooperation, template generator + optional Ollama hook)
- `src/storage/` — IndexedDB persistence + JSON save export/import
- `src/ui/` — Mobile-first Dark Sci-Fi PWA interface (bottom nav, real-time resource bar, Overview, Resources, Facilities, Lifeforms, Research, Shipyard, Defense, Fleet, Galaxy, Diplomacy & Alliances, Messages, Settings)

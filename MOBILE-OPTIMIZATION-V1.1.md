# DOMINO ROYAL V1.1 — Mobile optimization

## Changes

- The board chain is now rendered in rows sized to the available board width.
- Consecutive rows alternate direction (serpentine layout), keeping all played tiles visible without horizontal scrolling.
- The board endpoints remain visible above the chain.
- Mobile arena/table spacing is reduced and the table uses the available width.
- Board tiles and pips are enlarged for touch-screen readability.
- The player's hand wraps into additional rows when needed.
- The board is recalculated on viewport resize and orientation changes.
- Service-worker cache key updated to `domino-royal-v1.1.0`.

## Validation

- `npm test`: 14 tests passed, 0 failed.
- `npm run check`: JavaScript syntax checks passed.
- Static checks: board container, serpentine row generation, orientation reflow and mobile CSS rules passed.
- Physical-device visual validation has not been performed in this environment. Please verify portrait and landscape on the target Android phone after deployment.

## Scope

No game rules, scoring, AI strategy, profile, shop or progression logic was intentionally changed.

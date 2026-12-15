import { getLegalMoves, getEndpoints, getPipCount } from '../core/domino-engine.js';

const DIFFICULTY_NOISE = { beginner: 4.5, intermediate: 1.7, expert: 0.25 };

/**
 * Build a restricted observation for an AI seat. Hidden hands are deliberately
 * omitted from this object, so the strategy layer cannot inspect them.
 */
export function createAIView(state, playerIndex) {
  const player = state.players[playerIndex];
  if (!player) throw new RangeError('Unknown AI player index.');
  return Object.freeze({
    playerIndex,
    player: Object.freeze({
      id: player.id,
      team: player.team ?? null,
      hand: Object.freeze(player.hand.map((tile) => Object.freeze({ ...tile })))
    }),
    board: Object.freeze(state.board.map((tile) => Object.freeze({ ...tile }))),
    openingPending: Boolean(state.openingPending),
    openingTileId: state.openingTileId,
    passedValuesByPlayer: Object.freeze(Object.fromEntries(Object.entries(state.passedValuesByPlayer || {}).map(([id, values]) => [id, Object.freeze([...values])]))),
    publicPlayers: Object.freeze(state.players.map((other) => Object.freeze({ id: other.id, team: other.team ?? null, handCount: other.hand.length })))
  });
}

function countValues(hand) {
  const counts = Array(7).fill(0);
  hand.forEach((tile) => {
    counts[tile.a] += 1;
    counts[tile.b] += 1;
  });
  return counts;
}

function isPartnerPass(view, value) {
  const team = view.player.team;
  if (team === null || team === undefined) return false;
  return view.publicPlayers.some((other) => {
    if (other.id === view.player.id || other.team !== team) return false;
    return (view.passedValuesByPlayer[other.id] || []).includes(value);
  });
}

function isOpponentPass(view, value) {
  const team = view.player.team;
  return view.publicPlayers.some((other) => {
    if (other.id === view.player.id) return false;
    if (team !== null && team !== undefined && other.team === team) return false;
    return (view.passedValuesByPlayer[other.id] || []).includes(value);
  });
}

/**
 * Chooses a move from a restricted public observation, never from the full game state.
 * The returned move is always selected from the legal move list.
 */
export function chooseAIMove(view, difficulty = 'intermediate', rng = Math.random) {
  const hand = view.player.hand;
  const legalMoves = getLegalMoves(hand, view.board, view.openingPending ? view.openingTileId : null);
  if (!legalMoves.length) return null;
  if (view.openingPending) return legalMoves[0];

  const level = ['beginner', 'intermediate', 'expert'].includes(difficulty) ? difficulty : 'intermediate';
  const ends = getEndpoints(view.board);

  const ranked = legalMoves.map((move) => {
    const tile = hand.find((candidate) => candidate.id === move.tileId);
    const [outerA, outerB] = move.oriented;
    const newEnd = move.side === 'left' ? outerA : outerB;
    const remaining = hand.filter((candidate) => candidate.id !== tile.id);
    const remainingPips = getPipCount(remaining);
    const remainingCounts = countValues(remaining);
    const doublePenalty = tile.a === tile.b ? (level === 'beginner' ? -0.5 : 1.1) : 0;
    const highPipReward = (tile.a + tile.b) * (level === 'beginner' ? 1.1 : level === 'intermediate' ? 1.35 : 1.5);
    const endpointControl = remainingCounts[newEnd] * (level === 'expert' ? 3.4 : 1.5);
    const ownFlexibility = remaining.filter((candidate) => candidate.a === newEnd || candidate.b === newEnd).length * 1.2;
    const partnerPassPenalty = isPartnerPass(view, newEnd) ? (level === 'expert' ? 7 : 2) : 0;
    const opponentPassBonus = isOpponentPass(view, newEnd) ? (level === 'expert' ? 4.5 : level === 'intermediate' ? 1.8 : 0.3) : 0;
    const endSpread = ends ? Math.abs(ends.left - ends.right) * (level === 'expert' ? 0.12 : 0.03) : 0;
    const flexibilityPenalty = remainingPips * (level === 'expert' ? 0.035 : 0.01);
    const score = highPipReward + endpointControl + ownFlexibility + doublePenalty + opponentPassBonus - partnerPassPenalty - endSpread - flexibilityPenalty + rng() * DIFFICULTY_NOISE[level];
    return { move, score };
  });
  ranked.sort((a, b) => b.score - a.score);
  return ranked[0].move;
}

export function getAIThinkingLabel(difficulty) {
  return ({ beginner: 'Coup simple', intermediate: 'Analyse tactique', expert: 'Analyse stratégique' })[difficulty] || 'Analyse tactique';
}

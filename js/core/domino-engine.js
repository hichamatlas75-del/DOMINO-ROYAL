/**
 * DOMINO ROYAL — deterministic Double-Six domino rules engine.
 * The engine contains no DOM access and can be tested independently.
 */

export const PIP_VALUES = Object.freeze([0, 1, 2, 3, 4, 5, 6]);

export function normalizeTile(tile) {
  if (!tile || !Number.isInteger(tile.a) || !Number.isInteger(tile.b)) {
    throw new TypeError('A domino must contain integer values a and b.');
  }
  if (tile.a < 0 || tile.a > 6 || tile.b < 0 || tile.b > 6) {
    throw new RangeError('Domino values must be between 0 and 6.');
  }
  const a = Math.min(tile.a, tile.b);
  const b = Math.max(tile.a, tile.b);
  return { id: `${a}-${b}`, a, b };
}

export function createDominoSet() {
  const tiles = [];
  for (let a = 0; a <= 6; a += 1) {
    for (let b = a; b <= 6; b += 1) {
      tiles.push({ id: `${a}-${b}`, a, b });
    }
  }
  return tiles;
}

export function shuffleDominoes(tiles, rng = Math.random) {
  const shuffled = [...tiles];
  for (let i = shuffled.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}

export function dealTiles(playerCount, tilesPerPlayer = 7, rng = Math.random) {
  if (![2, 4].includes(playerCount)) throw new RangeError('Player count must be 2 or 4.');
  if (!Number.isInteger(tilesPerPlayer) || tilesPerPlayer < 1 || tilesPerPlayer * playerCount > 28) {
    throw new RangeError('Invalid hand size.');
  }
  const shuffled = shuffleDominoes(createDominoSet(), rng);
  const hands = Array.from({ length: playerCount }, () => []);
  let cursor = 0;
  for (let round = 0; round < tilesPerPlayer; round += 1) {
    for (let player = 0; player < playerCount; player += 1) {
      hands[player].push(shuffled[cursor]);
      cursor += 1;
    }
  }
  return { hands, boneyard: shuffled.slice(cursor) };
}

export function getEndpoints(board) {
  if (!Array.isArray(board) || board.length === 0) return null;
  return { left: board[0].a, right: board[board.length - 1].b };
}

export function getLegalMoves(hand, board, openingTileId = null) {
  if (!Array.isArray(hand)) return [];
  if (!board || board.length === 0) {
    const candidates = openingTileId ? hand.filter((tile) => tile.id === openingTileId) : hand;
    return candidates.map((tile) => ({ tileId: tile.id, side: 'center', oriented: [tile.a, tile.b] }));
  }

  const ends = getEndpoints(board);
  const moves = [];
  for (const tile of hand) {
    if (tile.a === ends.left || tile.b === ends.left) {
      const oriented = tile.b === ends.left ? [tile.a, tile.b] : [tile.b, tile.a];
      moves.push({ tileId: tile.id, side: 'left', oriented });
    }
    if (tile.a === ends.right || tile.b === ends.right) {
      const oriented = tile.a === ends.right ? [tile.a, tile.b] : [tile.b, tile.a];
      moves.push({ tileId: tile.id, side: 'right', oriented });
    }
  }
  return moves;
}

export function validateMove(state, playerIndex, move) {
  if (!state || state.status !== 'playing') return { valid: false, reason: 'game-not-playing' };
  if (playerIndex !== state.currentPlayer) return { valid: false, reason: 'not-your-turn' };
  const player = state.players[playerIndex];
  if (!player) return { valid: false, reason: 'unknown-player' };
  const legal = getLegalMoves(player.hand, state.board, state.openingPending ? state.openingTileId : null);
  const match = legal.find((candidate) => candidate.tileId === move?.tileId && candidate.side === move?.side);
  return match ? { valid: true, move: match } : { valid: false, reason: 'illegal-move' };
}

export function getPipCount(hand) {
  return hand.reduce((sum, tile) => sum + tile.a + tile.b, 0);
}

export function getRemainingPipsByPlayer(players) {
  return players.map((player) => getPipCount(player.hand));
}

function getTeamTotals(players) {
  const totals = new Map();
  players.forEach((player) => {
    const team = player.team ?? player.id;
    totals.set(team, (totals.get(team) ?? 0) + getPipCount(player.hand));
  });
  return totals;
}

export function scoreRound(players, finisherIndex = null, blocked = false) {
  const remainingPipsByPlayer = getRemainingPipsByPlayer(players);
  const teams = players.some((player) => player.team !== null && player.team !== undefined);
  let winnerTeam = null;
  let winnerPlayer = null;
  let points = 0;
  let tied = false;

  if (blocked) {
    if (teams) {
      const totals = [...getTeamTotals(players).entries()].sort((a, b) => a[1] - b[1]);
      tied = totals.length > 1 && totals[0][1] === totals[1][1];
      if (!tied) {
        winnerTeam = totals[0][0];
        points = totals.slice(1).reduce((sum, [, value]) => sum + value, 0) - totals[0][1];
      }
    } else {
      const min = Math.min(...remainingPipsByPlayer);
      const winners = remainingPipsByPlayer.map((value, index) => value === min ? index : -1).filter((index) => index >= 0);
      tied = winners.length > 1;
      if (!tied) {
        winnerPlayer = winners[0];
        points = remainingPipsByPlayer.reduce((sum, value, index) => sum + (index === winnerPlayer ? 0 : value), 0) - min;
      }
    }
  } else if (finisherIndex !== null && players[finisherIndex]) {
    const finisher = players[finisherIndex];
    if (teams) {
      winnerTeam = finisher.team;
      points = players.reduce((sum, player) => sum + (player.team === winnerTeam ? 0 : getPipCount(player.hand)), 0);
    } else {
      winnerPlayer = finisherIndex;
      points = remainingPipsByPlayer.reduce((sum, value, index) => sum + (index === winnerPlayer ? 0 : value), 0);
    }
  }

  return { winnerTeam, winnerPlayer, points: Math.max(0, points), blocked, tied, remainingPipsByPlayer };
}

export function createGame(config = {}, rng = Math.random) {
  const playerCount = config.playerCount ?? 2;
  const tilesPerPlayer = config.tilesPerPlayer ?? 7;
  const deal = dealTiles(playerCount, tilesPerPlayer, rng);
  const defaults = playerCount === 4
    ? [
        { id: 'p0', name: 'Vous', type: 'human', team: 'A', avatar: '👑' },
        { id: 'p1', name: 'Youssef', type: 'ai', team: 'B', difficulty: 'intermediate', avatar: '🧔' },
        { id: 'p2', name: 'Partenaire', type: 'ai', team: 'A', difficulty: 'intermediate', avatar: '🤝' },
        { id: 'p3', name: 'Amine', type: 'ai', team: 'B', difficulty: 'intermediate', avatar: '🧠' }
      ]
    : [
        { id: 'p0', name: 'Vous', type: 'human', team: null, avatar: '👑' },
        { id: 'p1', name: 'Adversaire', type: 'ai', team: null, difficulty: 'intermediate', avatar: '🧔' }
      ];
  const configuredPlayers = Array.isArray(config.players) && config.players.length === playerCount ? config.players : defaults;
  const players = configuredPlayers.map((player, index) => ({ ...player, hand: [...deal.hands[index]] }));
  let openingTileId = null;
  let starterIndex = Math.floor(rng() * playerCount);
  if (config.openingRule !== false) {
    let selected = null;
    for (let pip = 6; pip >= 0 && !selected; pip -= 1) {
      for (let index = 0; index < players.length; index += 1) {
        const tile = players[index].hand.find((candidate) => candidate.a === pip && candidate.b === pip);
        if (tile) {
          selected = { tile, index };
          break;
        }
      }
    }
    if (!selected) {
      for (let index = 0; index < players.length; index += 1) {
        const tile = [...players[index].hand].sort((a, b) => (b.a + b.b) - (a.a + a.b))[0];
        if (tile && (!selected || tile.a + tile.b > selected.tile.a + selected.tile.b)) selected = { tile, index };
      }
    }
    if (selected) {
      openingTileId = selected.tile.id;
      starterIndex = selected.index;
    }
  }

  return {
    id: `game-${Date.now()}-${Math.floor(rng() * 1e6)}`,
    config: {
      playerCount,
      tilesPerPlayer,
      drawEnabled: config.drawEnabled ?? playerCount === 2,
      openingRule: config.openingRule !== false,
      targetScore: config.targetScore ?? 100,
      mode: config.mode ?? (playerCount === 4 ? 'team' : 'duel')
    },
    players,
    board: [],
    boneyard: [...deal.boneyard],
    currentPlayer: starterIndex,
    openingTileId,
    openingPending: Boolean(openingTileId),
    consecutivePasses: 0,
    passedValuesByPlayer: {},
    moves: [],
    status: 'playing',
    roundResult: null,
    createdAt: new Date().toISOString(),
    round: config.round ?? 1
  };
}

export function applyMove(state, playerIndex, move) {
  const validation = validateMove(state, playerIndex, move);
  if (!validation.valid) return { ok: false, reason: validation.reason, state };
  const player = state.players[playerIndex];
  const tileIndex = player.hand.findIndex((tile) => tile.id === move.tileId);
  const [tile] = player.hand.splice(tileIndex, 1);
  const oriented = validation.move.oriented;
  const boardTile = { id: tile.id, a: oriented[0], b: oriented[1], playedBy: playerIndex };

  if (move.side === 'center') state.board.push(boardTile);
  else if (move.side === 'left') state.board.unshift(boardTile);
  else state.board.push(boardTile);

  state.openingPending = false;
  state.openingTileId = null;
  state.consecutivePasses = 0;
  state.moves.push({ type: 'play', playerIndex, tileId: tile.id, side: move.side, oriented, at: Date.now() });

  let roundResult = null;
  if (player.hand.length === 0) {
    roundResult = scoreRound(state.players, playerIndex, false);
    state.roundResult = roundResult;
    state.status = 'roundOver';
  } else {
    state.currentPlayer = (state.currentPlayer + 1) % state.players.length;
  }
  return { ok: true, state, roundResult, tile: boardTile };
}

export function canDraw(state, playerIndex = state.currentPlayer) {
  if (!state || state.status !== 'playing' || playerIndex !== state.currentPlayer) return false;
  if (!state.config.drawEnabled || state.boneyard.length === 0) return false;
  const legal = getLegalMoves(state.players[playerIndex].hand, state.board, state.openingPending ? state.openingTileId : null);
  return legal.length === 0;
}

export function drawTile(state, playerIndex = state.currentPlayer) {
  if (!canDraw(state, playerIndex)) return { ok: false, reason: 'draw-not-available', state };
  const tile = state.boneyard.pop();
  state.players[playerIndex].hand.push(tile);
  delete state.passedValuesByPlayer[state.players[playerIndex].id];
  state.moves.push({ type: 'draw', playerIndex, tileId: tile.id, remaining: state.boneyard.length, at: Date.now() });
  return { ok: true, state, tile, canPlay: getLegalMoves(state.players[playerIndex].hand, state.board, state.openingPending ? state.openingTileId : null).length > 0 };
}

export function canPass(state, playerIndex = state.currentPlayer) {
  if (!state || state.status !== 'playing' || playerIndex !== state.currentPlayer) return false;
  const legal = getLegalMoves(state.players[playerIndex].hand, state.board, state.openingPending ? state.openingTileId : null);
  if (legal.length > 0) return false;
  if (state.config.drawEnabled && state.boneyard.length > 0) return false;
  return true;
}

export function passTurn(state, playerIndex = state.currentPlayer) {
  if (!canPass(state, playerIndex)) return { ok: false, reason: 'pass-not-available', state };
  const ends = getEndpoints(state.board);
  const playerId = state.players[playerIndex].id;
  const previous = state.passedValuesByPlayer[playerId] || [];
  state.passedValuesByPlayer[playerId] = ends ? [...new Set([...previous, ends.left, ends.right])] : previous;
  state.moves.push({ type: 'pass', playerIndex, at: Date.now() });
  state.consecutivePasses += 1;

  let roundResult = null;
  if (state.consecutivePasses >= state.players.length) {
    roundResult = scoreRound(state.players, null, true);
    state.roundResult = roundResult;
    state.status = 'roundOver';
  } else {
    state.currentPlayer = (state.currentPlayer + 1) % state.players.length;
  }
  return { ok: true, state, roundResult };
}

export function assertGameInvariants(state) {
  const ids = new Set();
  const all = [...state.board, ...state.boneyard, ...state.players.flatMap((player) => player.hand)];
  if (all.length !== 28) throw new Error(`Tile conservation failed: expected 28, got ${all.length}.`);
  for (const tile of all) {
    if (ids.has(tile.id)) throw new Error(`Duplicate tile detected: ${tile.id}.`);
    ids.add(tile.id);
    if (!tile.id || tile.a < 0 || tile.a > 6 || tile.b < 0 || tile.b > 6) throw new Error(`Invalid tile: ${JSON.stringify(tile)}.`);
  }
  if (ids.size !== 28) throw new Error(`Expected 28 unique tiles, got ${ids.size}.`);
  if (state.currentPlayer < 0 || state.currentPlayer >= state.players.length) throw new Error('Invalid current player index.');
  for (let i = 1; i < state.board.length; i += 1) {
    if (state.board[i - 1].b !== state.board[i].a) throw new Error(`Broken board chain at index ${i}.`);
  }
  return true;
}

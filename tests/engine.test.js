import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createDominoSet, normalizeTile, dealTiles, getLegalMoves, getEndpoints,
  createGame, applyMove, drawTile, canDraw, canPass, passTurn, assertGameInvariants,
  scoreRound, getPipCount
} from '../js/core/domino-engine.js';
import { chooseAIMove, createAIView } from '../js/ai/ai-engine.js';
import { defaultProfile } from '../js/systems/storage.js';

function seeded(seed = 123456) {
  let value = seed >>> 0;
  return () => {
    value = (value * 1664525 + 1013904223) >>> 0;
    return value / 4294967296;
  };
}

test('Double-Six set contains exactly 28 unique normalized tiles', () => {
  const tiles = createDominoSet();
  assert.equal(tiles.length, 28);
  assert.equal(new Set(tiles.map((tile) => tile.id)).size, 28);
  assert.deepEqual(normalizeTile({ a: 5, b: 2 }), { id: '2-5', a: 2, b: 5 });
  assert.deepEqual(normalizeTile({ a: 2, b: 5 }), { id: '2-5', a: 2, b: 5 });
});

test('deal distributes the requested number and conserves all pieces', () => {
  const two = dealTiles(2, 7, seeded());
  assert.deepEqual(two.hands.map((hand) => hand.length), [7, 7]);
  assert.equal(two.boneyard.length, 14);
  const four = dealTiles(4, 7, seeded());
  assert.deepEqual(four.hands.map((hand) => hand.length), [7, 7, 7, 7]);
  assert.equal(four.boneyard.length, 0);
});

test('legal move orientation correctly attaches on both ends', () => {
  const board = [{ id: '1-4', a: 1, b: 4, playedBy: 0 }];
  const hand = [
    { id: '0-1', a: 0, b: 1 },
    { id: '4-6', a: 4, b: 6 },
    { id: '2-3', a: 2, b: 3 }
  ];
  const moves = getLegalMoves(hand, board);
  assert.deepEqual(moves.find((move) => move.tileId === '0-1' && move.side === 'left').oriented, [0, 1]);
  assert.deepEqual(moves.find((move) => move.tileId === '4-6' && move.side === 'right').oriented, [4, 6]);
  assert.equal(moves.some((move) => move.tileId === '2-3'), false);
  assert.deepEqual(getEndpoints(board), { left: 1, right: 4 });
});

test('opening rule forces the highest double dealt', () => {
  const game = createGame({ playerCount: 4, mode: 'team' }, seeded(19));
  assert.ok(game.openingTileId);
  const owner = game.players[game.currentPlayer];
  assert.ok(owner.hand.some((tile) => tile.id === game.openingTileId));
  const legal = getLegalMoves(owner.hand, game.board, game.openingTileId);
  assert.equal(legal.length, 1);
  assert.equal(legal[0].tileId, game.openingTileId);
});

test('illegal move does not mutate the game', () => {
  const game = createGame({ playerCount: 4, mode: 'team' }, seeded(91));
  const before = JSON.stringify(game);
  const result = applyMove(game, game.currentPlayer, { tileId: '0-0', side: 'center' });
  assert.equal(result.ok, false);
  assert.equal(JSON.stringify(game), before);
});

test('a legal move preserves tile conservation and chain continuity', () => {
  const game = createGame({ playerCount: 4, mode: 'team' }, seeded(45));
  const player = game.players[game.currentPlayer];
  const move = getLegalMoves(player.hand, game.board, game.openingTileId)[0];
  const result = applyMove(game, game.currentPlayer, move);
  assert.equal(result.ok, true);
  assert.equal(game.board.length, 1);
  assertGameInvariants(game);
});

test('draw is available only when no move exists and drawing is enabled', () => {
  const game = createGame({ playerCount: 2, drawEnabled: true, openingRule: false }, seeded(777));
  const current = game.currentPlayer;
  game.board.push({ id: '6-6', a: 6, b: 6, playedBy: 1 - current });
  game.players[current].hand = game.players[current].hand.map((tile) => ({ ...tile, a: 0, b: 1 }));
  // Restore unique inventory for invariant checking is not needed for this focused draw test.
  assert.equal(canDraw(game, current), true);
  const count = game.players[current].hand.length;
  const result = drawTile(game, current);
  assert.equal(result.ok, true);
  assert.equal(game.players[current].hand.length, count + 1);
});

test('pass ends a blocked round after every player passes in sequence', () => {
  const game = createGame({ playerCount: 2, drawEnabled: false, openingRule: false }, seeded(117));
  game.board.push({ id: '6-6', a: 6, b: 6, playedBy: 0 });
  game.players.forEach((player) => { player.hand = player.hand.filter((tile) => tile.a !== 6 && tile.b !== 6); });
  // Force one pass opportunity without changing the test's focus on the pass counter.
  game.players[game.currentPlayer].hand = [{ id: '0-1', a: 0, b: 1 }];
  game.players[1 - game.currentPlayer].hand = [{ id: '2-3', a: 2, b: 3 }];
  assert.equal(canPass(game), true);
  assert.equal(passTurn(game).ok, true);
  assert.equal(game.status, 'playing');
  assert.equal(passTurn(game).ok, true);
  assert.equal(game.status, 'roundOver');
  assert.equal(game.roundResult.blocked, true);
});

test('round scoring awards remaining opponent pips to a player who empties their hand', () => {
  const players = [
    { id: 'p0', team: null, hand: [] },
    { id: 'p1', team: null, hand: [{ id: '1-3', a: 1, b: 3 }] }
  ];
  const result = scoreRound(players, 0, false);
  assert.equal(result.winnerPlayer, 0);
  assert.equal(result.points, 4);
});

test('team blocked scoring selects the team with the fewest remaining pips', () => {
  const players = [
    { id: 'p0', team: 'A', hand: [{ id: '0-1', a: 0, b: 1 }] },
    { id: 'p1', team: 'B', hand: [{ id: '4-5', a: 4, b: 5 }] },
    { id: 'p2', team: 'A', hand: [{ id: '1-1', a: 1, b: 1 }] },
    { id: 'p3', team: 'B', hand: [{ id: '3-3', a: 3, b: 3 }] }
  ];
  const result = scoreRound(players, null, true);
  assert.equal(result.winnerTeam, 'A');
  assert.equal(result.points, 12);
});

test('AI always returns a legal move and does not mutate other hands', () => {
  const game = createGame({ playerCount: 4, mode: 'team' }, seeded(22));
  const index = game.currentPlayer;
  const before = game.players.map((player) => player.hand.map((tile) => tile.id));
  const view = createAIView(game, index);
  assert.equal('hand' in view.publicPlayers[0], false);
  const move = chooseAIMove(view, 'expert', seeded(4));
  assert.ok(getLegalMoves(game.players[index].hand, game.board, game.openingTileId).some((candidate) => candidate.tileId === move.tileId && candidate.side === move.side));
  assert.deepEqual(game.players.map((player) => player.hand.map((tile) => tile.id)), before);
});

test('thousands of random legal games preserve the 28-tile invariant and terminate', () => {
  const rng = seeded(20261214);
  for (let sample = 0; sample < 1200; sample += 1) {
    const playerCount = sample % 2 === 0 ? 4 : 2;
    const game = createGame({ playerCount, mode: playerCount === 4 ? 'team' : 'duel', drawEnabled: playerCount === 2 }, rng);
    let turns = 0;
    while (game.status === 'playing' && turns < 220) {
      const index = game.currentPlayer;
      const player = game.players[index];
      let legal = getLegalMoves(player.hand, game.board, game.openingPending ? game.openingTileId : null);
      if (!legal.length && canDraw(game, index)) {
        let drawn = 0;
        while (!legal.length && canDraw(game, index) && drawn < 28) {
          drawTile(game, index);
          legal = getLegalMoves(player.hand, game.board, game.openingPending ? game.openingTileId : null);
          drawn += 1;
        }
      }
      if (legal.length) {
        const move = legal[Math.floor(rng() * legal.length)];
        applyMove(game, index, move);
      } else if (canPass(game, index)) {
        passTurn(game, index);
      } else {
        assert.fail(`Game ${sample} had no legal move, draw or pass.`);
      }
      assertGameInvariants(game);
      turns += 1;
    }
    assert.equal(game.status, 'roundOver', `Game ${sample} did not finish within ${turns} turns.`);
    assert.ok(game.roundResult);
  }
});


test('AI-vs-AI match simulations complete without illegal moves', () => {
  const rng = seeded(889911);
  for (let sample = 0; sample < 160; sample += 1) {
    const playerCount = sample % 2 === 0 ? 4 : 2;
    const game = createGame({ playerCount, mode: playerCount === 4 ? 'team' : 'duel', drawEnabled: playerCount === 2 }, rng);
    let turns = 0;
    while (game.status === 'playing' && turns < 220) {
      const index = game.currentPlayer;
      const legal = getLegalMoves(game.players[index].hand, game.board, game.openingPending ? game.openingTileId : null);
      if (legal.length) {
        const aiMove = chooseAIMove(createAIView(game, index), sample % 3 === 0 ? 'beginner' : sample % 3 === 1 ? 'intermediate' : 'expert', rng);
        assert.ok(aiMove, 'AI should return a move when one is legal.');
        assert.ok(legal.some((move) => move.tileId === aiMove.tileId && move.side === aiMove.side));
        assert.equal(applyMove(game, index, aiMove).ok, true);
      } else if (canDraw(game, index)) {
        drawTile(game, index);
      } else {
        assert.equal(passTurn(game, index).ok, true);
      }
      assertGameInvariants(game);
      turns += 1;
    }
    assert.equal(game.status, 'roundOver', `AI match ${sample} did not finish.`);
  }
});

test('pip count is the sum of both ends of every tile', () => {
  assert.equal(getPipCount([{ id: '2-5', a: 2, b: 5 }, { id: '0-0', a: 0, b: 0 }]), 7);
});

test('passed values persist across subsequent plays and clear only when that player draws', () => {
  const game = createGame({ playerCount: 2, drawEnabled: true, openingRule: false }, seeded(303));
  game.board = [{ id: '6-6', a: 6, b: 6, playedBy: 1 }];
  game.boneyard = [];
  game.currentPlayer = 0;
  game.players[0].hand = [{ id: '0-1', a: 0, b: 1 }];
  game.players[1].hand = [{ id: '2-6', a: 2, b: 6 }, { id: '3-4', a: 3, b: 4 }];
  assert.equal(passTurn(game, 0).ok, true);
  assert.deepEqual(game.passedValuesByPlayer.p0, [6]);
  assert.equal(applyMove(game, 1, { tileId: '2-6', side: 'right' }).ok, true);
  // Opponent's move must not wipe p0's passed values
  assert.deepEqual(game.passedValuesByPlayer.p0, [6]);
  // Drawing clears only the drawing player's passed values
  game.boneyard = [{ id: '5-5', a: 5, b: 5 }];
  assert.equal(drawTile(game, 0).ok, true);
  assert.equal(game.passedValuesByPlayer.p0, undefined);
});

test('AI rewards leaving an endpoint that an opponent previously passed on', () => {
  const state = {
    players: [
      { id: 'p0', team: null, hand: [{ id: '2-5', a: 2, b: 5 }, { id: '2-4', a: 2, b: 4 }, { id: '0-1', a: 0, b: 1 }] },
      { id: 'p1', team: null, hand: [{ id: '0-0', a: 0, b: 0 }] }
    ],
    board: [{ id: '1-2', a: 1, b: 2, playedBy: 1 }],
    openingPending: false,
    openingTileId: null,
    passedValuesByPlayer: { p1: [4] }
  };
  const view = createAIView(state, 0);
  const move = chooseAIMove(view, 'expert', () => 0);
  assert.equal(move.tileId, '2-4');
});

test('default profile inventory includes all default equipped items', () => {
  const profile = defaultProfile();
  Object.values(profile.equipped).forEach((itemId) => {
    assert.equal(profile.inventory.includes(itemId), true, `Missing default equipped item: ${itemId}`);
  });
});

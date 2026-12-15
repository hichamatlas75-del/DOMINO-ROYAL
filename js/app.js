import {
  createGame, getLegalMoves, applyMove, drawTile, canDraw, canPass, passTurn,
  getPipCount, getEndpoints, assertGameInvariants
} from './core/domino-engine.js';
import { chooseAIMove, createAIView } from './ai/ai-engine.js';
import {
  loadProfile, saveProfile, saveCurrentGame, loadCurrentGame, defaultProfile,
  recordRound, getWinRate, xpForNextLevel
} from './systems/storage.js';
import { setLanguage, getLanguage, t, translatePage } from './systems/i18n.js';
import { AudioManager } from './systems/audio.js';

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const safeText = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const pipPositions = {
  0: [], 1: [5], 2: [1, 9], 3: [1, 5, 9], 4: [1, 3, 7, 9],
  5: [1, 3, 5, 7, 9], 6: [1, 3, 4, 6, 7, 9]
};

const SHOP_ITEMS = [
  { id: 'table-emerald', type: 'table', name: 'Emerald Classic', desc: 'Le feutre vert royal, sobre et traditionnel.', price: 0, icon: '♣' },
  { id: 'table-walnut', type: 'table', name: 'Walnut Lounge', desc: 'Une finition noyer et laiton chaleureux.', price: 450, icon: '▤' },
  { id: 'table-desert', type: 'table', name: 'Desert Gold', desc: 'Une ambiance sable et or inspirée du Maroc.', price: 650, icon: '✧' },
  { id: 'tiles-ivory', type: 'tiles', name: 'Ivory Signature', desc: 'Dominos ivoire, points noirs classiques.', price: 0, icon: '▰' },
  { id: 'tiles-onyx', type: 'tiles', name: 'Onyx Edition', desc: 'Dominos sombres et détails lumineux.', price: 380, icon: '◼' },
  { id: 'tiles-walnut', type: 'tiles', name: 'Walnut Artisan', desc: 'Un style bois précieux.', price: 520, icon: '▱' },
  { id: 'avatar-crown', type: 'avatar', name: 'Royal Crown', desc: 'L’emblème du joueur royal.', price: 0, icon: '👑' },
  { id: 'avatar-lion', type: 'avatar', name: 'Atlas Lion', desc: 'Un symbole de force et de maîtrise.', price: 300, icon: '🦁' },
  { id: 'avatar-star', type: 'avatar', name: 'Gold Star', desc: 'Un profil qui se distingue.', price: 250, icon: '✦' }
];
const ACHIEVEMENTS = [
  ['first-win', 'Première victoire', 'Remportez votre première manche.', '♛'],
  ['ten-wins', '10 victoires', 'Remportez dix manches.', '🏆'],
  ['fifty-games', 'Joueur régulier', 'Jouez cinquante manches.', '✦'],
  ['streak-five', 'Série royale', 'Gagnez cinq manches de suite.', '🔥'],
  ['hundred-tiles', 'Maître des pièces', 'Jouez cent dominos.', '▰']
];

let profile = loadProfile();
let audio = new AudioManager();
audio.setEnabled(profile.settings.sound);
let game = null;
let selectedTileId = null;
let currentScreen = 'home';
let gameSession = null;
let handoffTokenShown = '';
let aiTimer = null;
let roundRecordedFor = null;
let isPaused = false;

function applyAppearance() {
  document.body.dataset.table = profile.equipped?.table || 'table-emerald';
  document.body.dataset.tiles = profile.equipped?.tiles || 'tiles-ivory';
  const disableAnimations = profile.settings.animations === false || Boolean(profile.settings.reducedMotion);
  document.body.classList.toggle('no-animations', disableAnimations);
}

setLanguage(profile.settings.language || 'fr');
translatePage();
applyAppearance();

// Reflow the visible domino chain when the viewport or device orientation changes.
let boardResizeFrame = 0;
window.addEventListener('resize', () => {
  if (!game || currentScreen !== 'game') return;
  cancelAnimationFrame(boardResizeFrame);
  boardResizeFrame = requestAnimationFrame(() => renderBoard());
}, { passive: true });
window.addEventListener('orientationchange', () => {
  if (!game || currentScreen !== 'game') return;
  setTimeout(() => renderBoard(), 180);
}, { passive: true });

function showScreen(name) {
  if (name !== 'game' && currentScreen === 'game' && game?.status === 'playing') {
    isPaused = true;
    if (aiTimer) { clearTimeout(aiTimer); aiTimer = null; }
    saveCurrentGame(game, gameSession);
  }
  if (name === 'game' && game?.status === 'playing') isPaused = false;
  currentScreen = name;
  $$('.screen').forEach((screen) => screen.classList.toggle('active', screen.id === `screen-${name}`));
  $$('.nav-link').forEach((link) => link.classList.toggle('active', (name === 'home' && link.dataset.action === 'home') || link.dataset.action === name));
  if (name === 'home') renderHome();
  if (name === 'profile') renderProfile();
  if (name === 'stats') renderStats();
  if (name === 'shop') renderShop();
  if (name === 'settings') renderSettings();
  if (name === 'rules') translatePage($('#screen-rules'));
  const disableAnimations = profile.settings.animations === false || Boolean(profile.settings.reducedMotion);
  window.scrollTo({ top: 0, behavior: disableAnimations ? 'auto' : 'smooth' });
}

function showModal(content, extraClass = '') {
  const backdrop = $('#modal-backdrop');
  const card = $('#modal-card');
  card.className = `modal-card ${extraClass}`.trim();
  $('#modal-content').innerHTML = content;
  backdrop.classList.remove('hidden');
  const firstFocusable = $('button, input, select', card);
  if (firstFocusable) setTimeout(() => firstFocusable.focus(), 30);
}

function closeModal() {
  $('#modal-backdrop').classList.add('hidden');
  $('#modal-content').innerHTML = '';
}

function toast(message) {
  const node = document.createElement('div');
  node.className = 'toast';
  node.textContent = message;
  $('#toast-region').append(node);
  setTimeout(() => node.remove(), 2800);
}

function updateHeader() {
  $('#header-coins').textContent = profile.coins.toLocaleString();
  $('#header-avatar').textContent = profile.avatar || '👑';
  $('#home-avatar').textContent = profile.avatar || '👑';
  $('#home-player-name').textContent = profile.playerName;
  $('#home-level').textContent = `${t('level')} ${profile.level}`;
  $('#home-xp').textContent = `${profile.xp} XP`;
}

function ensureDaily() {
  const today = new Date().toISOString().slice(0, 10);
  if (!profile.daily || profile.daily.date !== today) profile.daily = { date: today, completed: 0 };
  saveProfile(profile);
}

function renderHome() {
  updateHeader();
  ensureDaily();
  const count = Math.min(profile.daily.completed, 1);
  $('#daily-progress-bar').style.width = `${count * 100}%`;
  $('#daily-progress-text').textContent = `${count} / 1 ${t('dailyProgressSuffix')}`;
  let resume = $('.resume-game-button');
  const saved = loadCurrentGame();
  if (saved && !resume) {
    const button = document.createElement('button');
    button.className = 'button button-outline button-large resume-game-button';
    button.dataset.action = 'resume-game';
    button.textContent = `↻ ${t('continueGame')}`;
    $('.hero-actions').append(button);
  } else if (saved && resume) {
    resume.textContent = `↻ ${t('continueGame')}`;
  } else if (!saved && resume) resume.remove();
}

function renderProfile() {
  updateHeader();
  $('#profile-avatar').textContent = profile.avatar || '👑';
  $('#profile-name').textContent = profile.playerName;
  $('#profile-level').textContent = profile.level;
  $('#profile-xp').textContent = `${profile.xp} / ${xpForNextLevel(profile.level)} XP`;
  $('#profile-xp-bar').style.width = `${Math.min(100, profile.xp / xpForNextLevel(profile.level) * 100)}%`;
  const cards = [
    [t('wins'), profile.wins, 'MANCHES'], [t('losses'), profile.losses, 'MANCHES'],
    [t('winRate'), `${getWinRate(profile)}%`, 'RÉSULTAT'], [t('streak'), profile.bestWinStreak, 'Victoires']
  ];
  $('#profile-stats').innerHTML = cards.map(([label, value, hint]) => `<div class="stat-card"><small>${safeText(label)}</small><strong>${safeText(value)}</strong><span>${safeText(hint)}</span></div>`).join('');
  $('#achievement-grid').innerHTML = ACHIEVEMENTS.map(([id, title, desc, icon]) => {
    const unlocked = profile.achievements.includes(id);
    return `<div class="achievement-card ${unlocked ? 'unlocked' : ''}"><div class="achievement-icon">${unlocked ? icon : '◇'}</div><strong>${safeText(title)}</strong><small>${unlocked ? t('unlocked') : t('locked')}</small><p>${safeText(desc)}</p></div>`;
  }).join('');
}

function renderStats() {
  updateHeader();
  const decided = profile.wins + profile.losses + profile.draws;
  const cards = [
    [t('games'), profile.gamesPlayed, 'TOTAL'], [t('wins'), profile.wins, 'MANCHES'],
    [t('winRate'), `${getWinRate(profile)}%`, 'HORS ÉGALITÉS'], [t('coins'), profile.coins, 'SOLDE']
  ];
  $('#stats-overview').innerHTML = cards.map(([label, value, hint]) => `<div class="stat-card"><small>${safeText(label)}</small><strong>${safeText(value)}</strong><span>${safeText(hint)}</span></div>`).join('');
  if (!profile.history.length) {
    $('#history-list').innerHTML = `<p class="muted">${t('noHistory')}</p>`;
  } else {
    $('#history-list').innerHTML = profile.history.map((entry) => {
      const date = new Date(entry.at).toLocaleString(getLanguage() === 'ar' ? 'ar' : getLanguage() === 'en' ? 'en' : 'fr-FR', { dateStyle: 'medium', timeStyle: 'short' });
      const resultClass = entry.tied ? 'draw' : entry.won ? '' : 'loss';
      const result = entry.tied ? t('drawGame') : entry.won ? t('youWin') : t('youLose');
      return `<div class="history-row"><div><strong>${safeText(entry.mode.toUpperCase())}</strong><small>${safeText(date)}</small></div><span class="history-result ${resultClass}">${safeText(result)}</span><b>+${entry.reward} ✦</b></div>`;
    }).join('');
  }
  $('#stats-overview').dataset.total = String(decided);
}

function renderShop() {
  updateHeader();
  $('#shop-coins').textContent = profile.coins.toLocaleString();
  $('#shop-grid').innerHTML = SHOP_ITEMS.map((item) => {
    const owned = profile.inventory.includes(item.id);
    const equipped = Object.values(profile.equipped).includes(item.id);
    const actionText = equipped ? t('equipped') : owned ? t('equip') : t('buy');
    const action = equipped ? '' : owned ? 'equip-item' : 'buy-item';
    return `<article class="shop-item"><div class="shop-preview">${item.type === 'table' ? `<span class="shop-table-preview ${item.id}">▱</span>` : item.icon}</div><div class="shop-item-copy"><strong>${safeText(item.name)}</strong><small>${safeText(item.desc)}</small><div class="shop-item-footer"><span class="shop-price">${item.price === 0 ? t('free') : `${item.price} ✦`}</span><button class="button ${equipped ? 'button-outline' : 'button-gold'}" ${action ? `data-action="${action}" data-item="${item.id}"` : 'disabled'}>${safeText(actionText)}</button></div></div></article>`;
  }).join('');
}

function renderSettings() {
  $('#setting-language').value = profile.settings.language || 'fr';
  $('#setting-sound').checked = Boolean(profile.settings.sound);
  $('#setting-animations').checked = profile.settings.animations !== false;
}

function renderPipHalf(value) {
  return `<span class="domino-half">${pipPositions[value].map((position) => `<i class="pip p${position}"></i>`).join('')}</span>`;
}

function dominoMarkup(tile, { selected = false, legal = false, disabled = false, board = false } = {}) {
  const classes = ['domino', selected ? 'selected' : '', legal ? 'legal' : '', board ? 'board-domino' : '', disabled ? 'domino-disabled' : ''].filter(Boolean).join(' ');
  return `<button type="button" class="${classes}" data-tile="${safeText(tile.id)}" ${disabled ? 'disabled' : ''} aria-label="${tile.a} ${tile.b}">${renderPipHalf(tile.a)}${renderPipHalf(tile.b)}</button>`;
}

function getHumanSeat() {
  if (!game) return 0;
  return game.players.findIndex((player) => player.type === 'human');
}

function currentMoveOptions(playerIndex) {
  const player = game.players[playerIndex];
  return getLegalMoves(player.hand, game.board, game.openingPending ? game.openingTileId : null);
}

function renderSeats() {
  // Player seats: 0 = south, 1 = west, 2 = north, 3 = east.
  // In a two-player duel, the opponent is placed north rather than west.
  const seatToPlayer = game.players.length === 2 ? [0, null, 1, null] : [0, 1, 2, 3];
  [0, 1, 2, 3].forEach((seatIndex) => {
    const seat = $(`#seat-${seatIndex}`);
    const playerIndex = seatToPlayer[seatIndex];
    const player = playerIndex === null ? null : game.players[playerIndex];
    if (!player) { seat.innerHTML = ''; seat.classList.add('hidden'); seat.classList.remove('active-turn'); return; }
    seat.classList.remove('hidden');
    const active = game.status === 'playing' && game.currentPlayer === playerIndex;
    seat.classList.toggle('active-turn', active);
    seat.classList.toggle('seat-inactive', !active);
    seat.innerHTML = `<span class="seat-avatar">${safeText(player.avatar || '♟')}</span><span class="seat-copy"><strong>${safeText(player.name)}</strong><small>${player.type === 'ai' ? t('thinking') : player.id === 'p0' ? 'ROYAL PLAYER' : t('player')}</small></span><span class="seat-count">${player.hand.length}</span>`;
  });
}

function getBoardColumns(chain) {
  const probe = document.createElement('button');
  probe.className = 'domino board-domino';
  probe.style.visibility = 'hidden';
  probe.style.position = 'absolute';
  chain.append(probe);
  const tileWidth = probe.getBoundingClientRect().width || 64;
  probe.remove();
  const styles = getComputedStyle(chain);
  const gap = Number.parseFloat(styles.getPropertyValue('--board-gap')) || 6;
  const available = Math.max(1, chain.clientWidth);
  return Math.max(1, Math.floor((available + gap) / (tileWidth + gap)));
}

function renderBoard() {
  const chain = $('#board-chain');
  if (!game.board.length) {
    chain.innerHTML = `<div class="empty-board"><span class="empty-board-icon">✦</span><strong>LA TABLE ROYALE</strong><small>${safeText(t('emptyBoardHint'))}</small></div>`;
    $('#left-end').textContent = '—'; $('#right-end').textContent = '—';
  } else {
    const columns = getBoardColumns(chain);
    chain.style.setProperty('--board-columns', columns);
    const rows = [];
    for (let index = 0; index < game.board.length; index += columns) {
      const rowTiles = game.board.slice(index, index + columns);
      const rowIndex = rows.length;
      const markup = rowTiles.map((tile) => dominoMarkup(tile, { board: true, disabled: true })).join('');
      rows.push(`<div class="board-row ${rowIndex % 2 ? 'board-row-reverse' : ''}" role="group" aria-label="${safeText(t('rowLabel'))} ${rowIndex + 1}">${markup}</div>`);
    }
    chain.innerHTML = rows.join('');
    const ends = getEndpoints(game.board);
    $('#left-end').textContent = ends.left; $('#right-end').textContent = ends.right;
  }
  $('#board-piece-count').textContent = `${game.board.length} ${t('dominoes')}`;
  $('#boneyard-count').textContent = `${game.boneyard.length} ${t('inBoneyard')}`;
}

function renderHand() {
  const current = game.players[game.currentPlayer];
  const activeIsHuman = current.type === 'human';
  let visiblePlayerIndex = activeIsHuman ? game.currentPlayer : getHumanSeat();
  if (visiblePlayerIndex < 0) visiblePlayerIndex = 0;
  const visiblePlayer = game.players[visiblePlayerIndex];
  const isInteractive = activeIsHuman && game.status === 'playing' && !isPaused;
  const handoffToken = `${game.moves.length}:${game.currentPlayer}`;
  const handoffPending = game.config.mode === 'passplay' && handoffTokenShown !== handoffToken && (game.moves.length > 0 || game.currentPlayer !== 0);
  const legalMoves = isInteractive && !handoffPending ? currentMoveOptions(visiblePlayerIndex) : [];
  if (selectedTileId && !visiblePlayer.hand.some((tile) => tile.id === selectedTileId)) selectedTileId = null;
  $('#hand-player-name').textContent = visiblePlayer.name;
  $('#hand-count').textContent = handoffPending ? '—' : `${visiblePlayer.hand.length} ${t('tiles').toUpperCase()}`;
  $('#player-hand').innerHTML = handoffPending
    ? `<span class="move-hint">${safeText(t('handoffTitle'))}</span>`
    : visiblePlayer.hand.map((tile) => {
        const legal = legalMoves.some((move) => move.tileId === tile.id);
        return dominoMarkup(tile, { selected: tile.id === selectedTileId, legal, disabled: !isInteractive });
      }).join('') || `<span class="move-hint">${safeText(t('noTilesInHand'))}</span>`;
  const selected = visiblePlayer.hand.find((tile) => tile.id === selectedTileId);
  $('#selected-tile-label').textContent = selected ? `${selected.a} – ${selected.b}` : '—';
  renderMoveButtons(visiblePlayerIndex, isInteractive, legalMoves);
}

function renderMoveButtons(playerIndex, interactive, legalMoves) {
  const container = $('#move-buttons');
  if (!interactive) {
    container.innerHTML = `<span class="move-hint">${game.status === 'playing' ? `${game.players[game.currentPlayer].name} — ${t('thinking')}` : t('waiting')}</span>`;
    return;
  }
  if (!legalMoves.length) {
    if (canDraw(game, playerIndex)) container.innerHTML = `<button class="button button-gold" data-action="draw">＋ ${t('draw')}</button>`;
    else if (canPass(game, playerIndex)) container.innerHTML = `<button class="button button-outline" data-action="pass">↷ ${t('pass')}</button>`;
    else container.innerHTML = `<span class="move-hint">${t('noLegalMove')}</span>`;
    return;
  }
  if (!selectedTileId) {
    container.innerHTML = `<span class="move-hint">${safeText(t('selectDominoHint'))}</span>`;
    return;
  }
  const selectedMoves = legalMoves.filter((move) => move.tileId === selectedTileId);
  if (!selectedMoves.length) {
    container.innerHTML = `<span class="move-hint">${safeText(t('cannotPlayTile'))}</span>`;
    return;
  }
  container.innerHTML = selectedMoves.map((move) => {
    const label = move.side === 'center' ? t('placeFirstDomino') : move.side === 'left' ? `← ${t('playLeft')}` : `${t('playRight')} →`;
    return `<button class="button button-gold" data-action="play-move" data-side="${move.side}" data-tile-id="${move.tileId}">${safeText(label)}</button>`;
  }).join('');
}

function renderGame() {
  if (!game) return;
  $('#game-mode-title').textContent = ({ duel: 'ROYAL DUEL', team: 'TEAM 2 VS 2', tournament: 'ROYAL TOURNAMENT', survival: 'SURVIVAL MODE', passplay: 'PASS & PLAY' })[game.config.mode] || 'DOMINO ROYAL';
  $('#game-round-label').textContent = `${t('roundLabel')} ${game.round}`;
  $('#target-score-label').textContent = `${t('targetScore')} : ${game.config.targetScore}`;
  const active = game.players[game.currentPlayer];
  $('#game-status-message').textContent = game.status === 'roundOver' ? t('roundOver') : active.type === 'ai' ? `${active.name} — ${t('thinking')}` : active.name === profile.playerName || active.id === 'p0' ? t('yourTurn') : `${active.name} — ${t('yourTurn')}`;
  renderSeats(); renderBoard(); renderHand();
  saveCurrentGame(game, gameSession);
  if (game.status === 'roundOver') handleRoundFinished();
  else if (!isPaused && active.type === 'ai') scheduleAITurn();
  else if (!isPaused && game.config.mode === 'passplay' && active.type === 'human') maybeShowHandoff();
}

function maybeShowHandoff() {
  const player = game.players[game.currentPlayer];
  const token = `${game.moves.length}:${game.currentPlayer}`;
  if (handoffTokenShown !== token) {
    handoffTokenShown = token;
    showModal(`<div class="handoff-modal"><div class="handoff-icon">⇄</div><div class="eyebrow">PASS & PLAY</div><h2 id="modal-title">${safeText(t('handoffTitle'))}</h2><p>${safeText(t('handoffText'))}</p><h3>${safeText(player.name)}</h3><div class="modal-actions"><button class="button button-gold" data-action="handoff-ready">${safeText(t('ready'))} →</button></div></div>`, 'handoff-modal-shell');
  }
}

function scheduleAITurn() {
  if (aiTimer || game.status !== 'playing' || isPaused) return;
  aiTimer = setTimeout(() => {
    aiTimer = null;
    if (!game || game.status !== 'playing') return;
    const playerIndex = game.currentPlayer;
    const player = game.players[playerIndex];
    if (player.type !== 'ai') return;
    let legal = currentMoveOptions(playerIndex);
    if (!legal.length && canDraw(game, playerIndex)) {
      let drawn = 0;
      while (!legal.length && canDraw(game, playerIndex) && drawn < 28) {
        drawTile(game, playerIndex); drawn += 1;
        legal = currentMoveOptions(playerIndex);
      }
      if (drawn) audio.play('draw');
    }
    if (!legal.length) {
      const result = passTurn(game, playerIndex);
      if (result.ok) audio.play('pass');
      selectedTileId = null;
      afterGameAction();
      return;
    }
    const move = chooseAIMove(createAIView(game, playerIndex), player.difficulty || 'intermediate');
    if (move) {
      const result = applyMove(game, playerIndex, move);
      if (result.ok) audio.play('tile');
    }
    selectedTileId = null;
    afterGameAction();
  }, 850);
}

function afterGameAction() {
  try { assertGameInvariants(game); } catch (error) { console.error(error); toast(`Erreur moteur : ${error.message}`); }
  saveCurrentGame(game, gameSession);
  renderGame();
}

function openSetup(mode) {
  const isPass = mode === 'passplay';
  const playerCount = mode === 'team' ? 4 : 2;
  const defaultTarget = mode === 'tournament' ? 60 : mode === 'survival' ? 60 : 100;
  const html = `<div class="eyebrow">CONFIGURATION DE PARTIE</div><h2 id="modal-title">${safeText(({ duel: t('duel'), team: t('teamMode'), tournament: t('tournament'), survival: t('survival'), passplay: t('passPlay') })[mode] || t('quickGame'))}</h2><p>${safeText(t('setupSubtitle'))}</p>
    ${!isPass ? `<div class="form-row"><label>${safeText(t('difficulty'))}</label><select id="setup-difficulty"><option value="beginner">${safeText(t('beginner'))}</option><option value="intermediate" selected>${safeText(t('intermediate'))}</option><option value="expert">${safeText(t('expert'))}</option></select></div>` : ''}
    <div class="form-row"><label>${safeText(t('targetScore'))}</label><select id="setup-target"><option value="50">50</option><option value="100" ${defaultTarget === 100 ? 'selected' : ''}>100</option><option value="150" ${defaultTarget === 150 ? 'selected' : ''}>150</option><option value="200" ${defaultTarget === 200 ? 'selected' : ''}>200</option></select></div>
    ${isPass ? `<div class="form-row"><label>${safeText(t('localPlayers'))}</label><select id="setup-players"><option value="2">2</option><option value="4">4</option></select></div>` : ''}
    <div class="form-row"><label><input type="checkbox" id="setup-draw" ${playerCount === 2 ? 'checked' : ''} ${playerCount === 4 ? 'disabled' : ''}> ${safeText(t('drawEnabled'))}</label></div>
    <div class="form-row"><label><input type="checkbox" id="setup-opening" checked> ${safeText(t('classicRules'))}</label></div>
    <div class="form-row"><label>${safeText(t('mode'))}</label><div class="setup-note">${safeText(mode === 'team' ? t('teamDesc') : mode === 'passplay' ? t('passPlayDesc') : t('privacy'))}</div></div>
    <div class="modal-actions"><button class="button button-outline" data-action="close-modal">${safeText(t('close'))}</button><button class="button button-gold" data-action="confirm-start" data-mode="${mode}">${safeText(t('startGame'))} →</button></div>`;
  showModal(html);
  const playersSelect = $('#setup-players');
  if (playersSelect) {
    playersSelect.addEventListener('change', () => {
      const drawInput = $('#setup-draw');
      const isFour = Number(playersSelect.value) === 4;
      drawInput.disabled = isFour;
      drawInput.checked = !isFour;
    });
  }
}

function buildPlayers(mode, playerCount, difficulty) {
  if (mode === 'team') return [
    { id: 'p0', name: profile.playerName, type: 'human', team: 'A', avatar: profile.avatar },
    { id: 'p1', name: 'Youssef', type: 'ai', team: 'B', difficulty, avatar: '🧔' },
    { id: 'p2', name: 'Partenaire', type: 'ai', team: 'A', difficulty, avatar: '🤝' },
    { id: 'p3', name: 'Amine', type: 'ai', team: 'B', difficulty, avatar: '🧠' }
  ];
  if (mode === 'passplay') return Array.from({ length: playerCount }, (_, index) => ({ id: `p${index}`, name: index === 0 ? profile.playerName : `Joueur ${index + 1}`, type: 'human', team: null, avatar: index === 0 ? profile.avatar : ['👤', '🦁', '⭐'][index - 1] }));
  return [
    { id: 'p0', name: profile.playerName, type: 'human', team: null, avatar: profile.avatar },
    { id: 'p1', name: mode === 'tournament' ? 'Champion adverse' : 'Adversaire', type: 'ai', team: null, difficulty, avatar: '🧔' }
  ];
}

function startGame(mode, options = {}) {
  if (aiTimer) { clearTimeout(aiTimer); aiTimer = null; }
  const difficulty = options.difficulty || 'intermediate';
  const playerCount = options.playerCount || (mode === 'team' ? 4 : 2);
  const players = buildPlayers(mode, playerCount, difficulty);
  const config = {
    mode, playerCount, players, tilesPerPlayer: 7,
    drawEnabled: options.drawEnabled ?? playerCount === 2,
    openingRule: options.openingRule !== false,
    targetScore: Number(options.targetScore || 100),
    round: 1
  };
  game = createGame(config);
  const initialScores = mode === 'team' ? { A: 0, B: 0 } : Object.fromEntries(players.map((_, index) => [index, 0]));
  gameSession = {
    mode, config, scores: initialScores,
    survivalLives: 3, tournamentMatch: 1, tournamentWins: 0, roundsPlayed: 0,
    startedAt: Date.now(), finished: false
  };
  selectedTileId = null;
  handoffTokenShown = '';
  roundRecordedFor = null;
  isPaused = false;
  closeModal();
  showScreen('game');
  renderGame();
}

function resumeGame() {
  const saved = loadCurrentGame();
  if (!saved?.game) return;
  if (aiTimer) { clearTimeout(aiTimer); aiTimer = null; }
  game = saved.game;
  const mode = game.config.mode || 'duel';
  const fallbackScores = mode === 'team' ? { A: 0, B: 0 } : Object.fromEntries(game.players.map((_, index) => [index, 0]));
  gameSession = saved.session
    ? { ...saved.session, resumed: true }
    : { mode, config: { ...game.config, players: game.players.map(({ hand, ...player }) => player) }, scores: fallbackScores, survivalLives: 3, tournamentMatch: 1, tournamentWins: 0, roundsPlayed: 0, startedAt: Date.now(), finished: false, resumed: true };
  selectedTileId = null; isPaused = false;
  closeModal(); showScreen('game'); renderGame();
}

function humanMove(tileId, side) {
  if (!game || game.status !== 'playing' || isPaused) return;
  const playerIndex = game.currentPlayer;
  if (game.players[playerIndex].type !== 'human') return;
  const result = applyMove(game, playerIndex, { tileId, side });
  if (!result.ok) { toast(t('illegalMove')); return; }
  selectedTileId = null;
  audio.play('tile');
  afterGameAction();
}

function handleDraw() {
  if (!game || !canDraw(game)) return;
  const result = drawTile(game);
  if (result.ok) {
    audio.play('draw');
    toast(t('drawn'));
    if (result.canPlay) selectedTileId = result.tile.id;
    afterGameAction();
  }
}

function handlePass() {
  if (!game || !canPass(game)) return;
  const result = passTurn(game);
  if (result.ok) audio.play('pass');
  selectedTileId = null;
  afterGameAction();
}

function getRoundWinnerForProfile(result) {
  if (result.tied) return false;
  if (result.winnerTeam !== null && result.winnerTeam !== undefined) return result.winnerTeam === game.players[0].team;
  return result.winnerPlayer === 0;
}

function getScoreKey(result) {
  if (result.winnerTeam !== null && result.winnerTeam !== undefined) return result.winnerTeam;
  return String(result.winnerPlayer);
}

function handleRoundFinished() {
  if (!game || roundRecordedFor === game.id) return;
  roundRecordedFor = game.id;
  const fallbackScores = game.config.mode === 'team' ? { A: 0, B: 0 } : Object.fromEntries(game.players.map((_, index) => [index, 0]));
  gameSession ||= { mode: game.config.mode, scores: fallbackScores, survivalLives: 3, tournamentMatch: 1, tournamentWins: 0, roundsPlayed: 0 };
  const result = game.roundResult;
  const mode = gameSession.mode;
  const isPassPlay = mode === 'passplay';
  const won = getRoundWinnerForProfile(result);
  const tied = result.tied;
  const scoreKey = getScoreKey(result);
  if (!tied && gameSession.scores[scoreKey] !== undefined) gameSession.scores[scoreKey] += result.points;
  gameSession.roundsPlayed += 1;
  const humanTilesPlayed = game.moves.filter((move) => move.type === 'play' && move.playerIndex === 0).length;
  let reward = { reward: 0, xp: 0, unlocked: [] };
  if (!isPassPlay) {
    reward = recordRound(profile, { won, tied, points: result.points, mode, tilesPlayed: humanTilesPlayed });
    if (profile.daily?.date === new Date().toISOString().slice(0, 10)) profile.daily.completed = Math.min(1, (profile.daily.completed || 0) + 1);
    saveProfile(profile);
  }
  if (isPassPlay ? !tied : won) audio.play('win'); else if (!tied) audio.play('lose');
  else audio.play('pass');
  if (reward.unlocked.length) toast(`${t('congratulations')} : ${reward.unlocked.map((id) => ACHIEVEMENTS.find((item) => item[0] === id)?.[1] || id).join(', ')}`);
  let seriesFinished = false;
  let nextLabel = t('nextRound');
  let subStatus = '';
  if (mode === 'survival') {
    if (!won && !tied) gameSession.survivalLives -= 1;
    if (gameSession.survivalLives <= 0) { seriesFinished = true; subStatus = t('survivalOver'); }
    else subStatus = `${t('livesRemaining')} : ${gameSession.survivalLives} / 3`;
  } else if (mode === 'tournament') {
    if (won) gameSession.tournamentWins += 1;
    if (!won || gameSession.tournamentMatch >= 3) { seriesFinished = true; subStatus = won ? t('tournamentWon') : t('tournamentLost'); }
    else { nextLabel = `Match ${gameSession.tournamentMatch + 1} / 3`; subStatus = `${t('wins')} : ${gameSession.tournamentWins} / 3`; }
  } else if (mode === 'duel' || mode === 'team') {
    const target = game.config.targetScore;
    const humanScore = mode === 'team' ? gameSession.scores.A : gameSession.scores[0];
    const otherScore = mode === 'team' ? gameSession.scores.B : gameSession.scores[1];
    seriesFinished = humanScore >= target || otherScore >= target;
    subStatus = `${t('score')} : ${humanScore} – ${otherScore}`;
  } else if (isPassPlay) {
    seriesFinished = true;
    subStatus = t('passPlayFinished');
  }
  gameSession.finished = seriesFinished;
  const passPlayWinner = !tied && result.winnerPlayer !== null && game.players[result.winnerPlayer] ? game.players[result.winnerPlayer].name : null;
  const winnerLabel = tied ? t('drawGame') : isPassPlay && passPlayWinner ? `${passPlayWinner} — ${t('youWin')}` : won ? t('youWin') : t('youLose');
  const emblem = tied ? '◇' : (isPassPlay || won) ? '♛' : '♟';
  const pointsText = `${result.points} <small>POINTS</small>`;
  const scoreLine = mode === 'team' ? `${gameSession.scores.A} — ${gameSession.scores.B}` : mode === 'duel' ? `${gameSession.scores[0]} — ${gameSession.scores[1]}` : `${result.points}`;
  let buttons = '';
  if (!seriesFinished) buttons = `<button class="button button-gold" data-action="next-round">${safeText(nextLabel)} →</button>`;
  else buttons = `<button class="button button-gold" data-action="new-game">${safeText(t('newGame'))} ↻</button>`;
  const title = seriesFinished && mode === 'tournament' && won ? 'CHAMPION ROYAL' : winnerLabel;
  showModal(`<div class="round-result"><div class="result-emblem">${emblem}</div><div class="eyebrow">${safeText(t('roundOver'))}</div><h2 id="modal-title">${safeText(title)}</h2><p>${safeText(result.blocked ? t('blockedGame') : tied ? t('drawGame') : (isPassPlay || won) ? t('youWin') : t('youLose'))}</p><div class="result-score">${pointsText}</div><div class="result-breakdown"><div><small>${safeText(t('score'))}</small><strong>${safeText(scoreLine)}</strong></div><div><small>${safeText(t('coins'))} / XP</small><strong>+${reward.reward} ✦</strong></div></div><p>${safeText(subStatus)}</p><div class="modal-actions"><button class="button button-outline" data-action="home">${safeText(t('backHome'))}</button>${buttons}</div></div>`);
  renderHome();
}

function nextRound() {
  if (!gameSession || gameSession.finished) return;
  let players = game.players.map(({ hand, ...player }) => ({ ...player }));
  const mode = gameSession.mode;
  let difficulty = gameSession.config.players?.[1]?.difficulty || 'intermediate';
  if (mode === 'tournament') {
    gameSession.tournamentMatch += 1;
    difficulty = gameSession.tournamentMatch === 2 ? 'intermediate' : 'expert';
    players = buildPlayers('tournament', 2, difficulty);
  }
  if (mode === 'survival') {
    const level = Math.min(2, Math.floor(gameSession.roundsPlayed / 2));
    difficulty = ['beginner', 'intermediate', 'expert'][level];
    players = buildPlayers('survival', 2, difficulty);
  }
  const nextConfig = { ...gameSession.config, players, mode, round: game.round + 1, openingRule: game.config.openingRule, drawEnabled: game.config.drawEnabled, targetScore: game.config.targetScore };
  game = createGame(nextConfig);
  selectedTileId = null; roundRecordedFor = null; handoffTokenShown = ''; isPaused = false;
  closeModal(); renderGame();
}

function buyItem(itemId) {
  const item = SHOP_ITEMS.find((candidate) => candidate.id === itemId);
  if (!item) return;
  if (profile.inventory.includes(itemId)) { equipItem(itemId); return; }
  if (profile.coins < item.price) { toast(t('insufficientCoins')); return; }
  profile.coins -= item.price;
  profile.inventory.push(itemId);
  equipItem(itemId, false);
  saveProfile(profile); audio.play('coin'); renderShop(); updateHeader(); toast(`${item.name} débloqué.`);
}

function equipItem(itemId, persist = true) {
  const item = SHOP_ITEMS.find((candidate) => candidate.id === itemId);
  if (!item || !profile.inventory.includes(itemId)) return;
  profile.equipped[item.type] = itemId;
  if (item.type === 'avatar') {
    profile.avatar = itemId === 'avatar-lion' ? '🦁' : itemId === 'avatar-star' ? '✦' : '👑';
  }
  applyAppearance();
  if (persist) saveProfile(profile);
  renderShop(); updateHeader();
}

function saveSettings() {
  profile.settings.language = $('#setting-language').value;
  profile.settings.sound = $('#setting-sound').checked;
  profile.settings.animations = $('#setting-animations').checked;
  profile.settings.reducedMotion = !profile.settings.animations;
  audio.setEnabled(profile.settings.sound);
  applyAppearance();
  saveProfile(profile);
  setLanguage(profile.settings.language);
  translatePage();
  showScreen('settings');
  toast(t('settingsSaved'));
}

function openEditName() {
  showModal(`<div class="eyebrow">ROYAL PROFILE</div><h2 id="modal-title">${safeText(t('editName'))}</h2><div class="form-row"><label>${safeText(t('name'))}</label><input id="new-player-name" maxlength="18" value="${safeText(profile.playerName)}"></div><div class="modal-actions"><button class="button button-outline" data-action="close-modal">${safeText(t('close'))}</button><button class="button button-gold" data-action="save-name">${safeText(t('save'))}</button></div>`);
}

function handleAction(action, target) {
  switch (action) {
    case 'home': closeModal(); showScreen('home'); break;
    case 'profile': closeModal(); showScreen('profile'); break;
    case 'stats': closeModal(); showScreen('stats'); break;
    case 'shop': closeModal(); showScreen('shop'); break;
    case 'settings': closeModal(); showScreen('settings'); break;
    case 'rules': closeModal(); showScreen('rules'); break;
    case 'close-modal': closeModal(); break;
    case 'start-mode': openSetup(target.dataset.mode); break;
    case 'confirm-start': {
      const mode = target.dataset.mode;
      const playerCount = mode === 'passplay' ? Number($('#setup-players')?.value || 2) : mode === 'team' ? 4 : 2;
      startGame(mode, { difficulty: $('#setup-difficulty')?.value || 'intermediate', targetScore: Number($('#setup-target').value), playerCount, drawEnabled: playerCount === 2 && $('#setup-draw').checked, openingRule: $('#setup-opening').checked });
      break;
    }
    case 'resume-game': resumeGame(); break;
    case 'draw': handleDraw(); break;
    case 'pass': handlePass(); break;
    case 'play-move': humanMove(target.dataset.tileId, target.dataset.side); break;
    case 'handoff-ready': closeModal(); renderHand(); break;
    case 'next-round': nextRound(); break;
    case 'new-game': {
      const mode = gameSession?.mode || 'duel';
      closeModal(); openSetup(mode); break;
    }
    case 'quit-game': showModal(`<div class="eyebrow">DOMINO ROYAL</div><h2 id="modal-title">${safeText(t('quit'))}</h2><p>${safeText(t('confirmQuit'))}</p><div class="modal-actions"><button class="button button-outline" data-action="close-modal">${safeText(t('close'))}</button><button class="button button-gold" data-action="confirm-quit">${safeText(t('quit'))}</button></div>`); break;
    case 'confirm-quit': if (aiTimer) { clearTimeout(aiTimer); aiTimer = null; } saveCurrentGame(null); game = null; gameSession = null; closeModal(); showScreen('home'); break;
    case 'save-settings': saveSettings(); break;
    case 'edit-name': openEditName(); break;
    case 'save-name': {
      const name = $('#new-player-name').value.trim().slice(0,18);
      if (name) profile.playerName = name;
      saveProfile(profile); closeModal(); renderProfile(); updateHeader(); break;
    }
    case 'buy-item': buyItem(target.dataset.item); break;
    case 'equip-item': equipItem(target.dataset.item); break;
    case 'online-info': showModal(`<div class="eyebrow">ONLINE ARENA</div><h2 id="modal-title">Online Arena</h2><p>${safeText(t('onlineUnavailable'))}</p><div class="modal-actions"><button class="button button-gold" data-action="close-modal">${safeText(t('close'))}</button></div>`); break;
    default: break;
  }
}

document.addEventListener('click', (event) => {
  const actionTarget = event.target.closest('[data-action]');
  if (actionTarget) {
    event.preventDefault();
    handleAction(actionTarget.dataset.action, actionTarget);
    return;
  }
  const tileTarget = event.target.closest('[data-tile]');
  if (tileTarget && game && game.status === 'playing' && !isPaused) {
    const player = game.players[game.currentPlayer];
    if (player.type !== 'human') return;
    selectedTileId = selectedTileId === tileTarget.dataset.tile ? null : tileTarget.dataset.tile;
    audio.play('select');
    renderHand();
  }
});

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && !$('#modal-backdrop').classList.contains('hidden') && !$('.handoff-modal')) closeModal();
});

$('#modal-backdrop').addEventListener('click', (event) => {
  if (event.target.id === 'modal-backdrop' && !$('.handoff-modal')) closeModal();
});

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch((error) => console.warn('PWA service worker registration skipped:', error)));
}

// Resume offer is created dynamically so the home screen remains clean for first-time players.
renderHome();

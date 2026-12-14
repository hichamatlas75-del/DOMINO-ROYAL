const STORAGE_KEY = 'dominoRoyal.v1';
const SCHEMA_VERSION = 1;

export function defaultProfile() {
  return {
    schemaVersion: SCHEMA_VERSION,
    playerName: 'Joueur Royal',
    avatar: '👑',
    level: 1,
    xp: 0,
    coins: 250,
    gamesPlayed: 0,
    wins: 0,
    losses: 0,
    draws: 0,
    bestWinStreak: 0,
    currentWinStreak: 0,
    totalTilesPlayed: 0,
    favoriteMode: 'duel',
    inventory: ['table-emerald', 'tiles-ivory'],
    equipped: { table: 'table-emerald', tiles: 'tiles-ivory', avatar: 'avatar-crown' },
    achievements: [],
    history: [],
    settings: { language: 'fr', sound: true, music: false, animations: true, reducedMotion: false }
  };
}

function parseOrFallback(raw, fallback) {
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : fallback;
  } catch {
    return fallback;
  }
}

export function loadProfile() {
  const fallback = defaultProfile();
  try {
    const stored = parseOrFallback(localStorage.getItem(STORAGE_KEY), fallback);
    if (stored.schemaVersion !== SCHEMA_VERSION) return migrateProfile(stored);
    return { ...fallback, ...stored, settings: { ...fallback.settings, ...(stored.settings || {}) } };
  } catch {
    return fallback;
  }
}

export function saveProfile(profile) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...profile, schemaVersion: SCHEMA_VERSION }));
    return true;
  } catch (error) {
    console.error('Unable to save DOMINO ROYAL profile:', error);
    return false;
  }
}

function migrateProfile(oldData) {
  const fresh = defaultProfile();
  return { ...fresh, ...oldData, schemaVersion: SCHEMA_VERSION, settings: { ...fresh.settings, ...(oldData.settings || {}) } };
}

export function saveCurrentGame(game) {
  try {
    if (!game) localStorage.removeItem(`${STORAGE_KEY}.game`);
    else localStorage.setItem(`${STORAGE_KEY}.game`, JSON.stringify(game));
    return true;
  } catch (error) {
    console.error('Unable to save current game:', error);
    return false;
  }
}

export function loadCurrentGame() {
  try {
    const raw = localStorage.getItem(`${STORAGE_KEY}.game`);
    if (!raw) return null;
    const game = JSON.parse(raw);
    return game?.status === 'playing' ? game : null;
  } catch {
    return null;
  }
}

export function addXP(profile, amount) {
  profile.xp += Math.max(0, Math.floor(amount));
  let levelUps = 0;
  while (profile.xp >= xpForNextLevel(profile.level)) {
    profile.xp -= xpForNextLevel(profile.level);
    profile.level += 1;
    levelUps += 1;
    profile.coins += 100;
  }
  return { profile, levelUps };
}

export function xpForNextLevel(level) {
  return Math.round(250 + (Math.max(1, level) - 1) * 125);
}

export function recordRound(profile, { won, tied = false, points = 0, mode = 'duel', tilesPlayed = 0 }) {
  profile.gamesPlayed += 1;
  profile.totalTilesPlayed += tilesPlayed;
  if (tied) {
    profile.draws += 1;
    profile.currentWinStreak = 0;
  } else if (won) {
    profile.wins += 1;
    profile.currentWinStreak += 1;
    profile.bestWinStreak = Math.max(profile.bestWinStreak, profile.currentWinStreak);
  } else {
    profile.losses += 1;
    profile.currentWinStreak = 0;
  }
  const reward = tied ? 15 : won ? 40 + Math.min(60, Math.floor(points / 2)) : 15;
  profile.coins += reward;
  const xp = tied ? 20 : won ? 65 : 25;
  addXP(profile, xp);
  profile.history.unshift({ at: new Date().toISOString(), mode, won, tied, points, tilesPlayed, reward });
  profile.history = profile.history.slice(0, 40);
  const unlocked = [];
  const addAchievement = (id) => {
    if (!profile.achievements.includes(id)) {
      profile.achievements.push(id);
      unlocked.push(id);
    }
  };
  if (profile.wins >= 1) addAchievement('first-win');
  if (profile.wins >= 10) addAchievement('ten-wins');
  if (profile.gamesPlayed >= 50) addAchievement('fifty-games');
  if (profile.bestWinStreak >= 5) addAchievement('streak-five');
  if (profile.totalTilesPlayed >= 100) addAchievement('hundred-tiles');
  return { reward, xp, unlocked };
}

export function getWinRate(profile) {
  const decided = profile.wins + profile.losses;
  return decided ? Math.round((profile.wins / decided) * 100) : 0;
}

// Persistent Win Statistics, Subject Accuracy Analytics & Match History (localStorage + Export/Import)
import { SUBJECT_IDS } from './data/board.js';

const STORAGE_KEY = 'edupoly_th_stats_v1';
const PROFILE_KEY = 'edupoly_th_profile_v1';

function createEmptySubjects() {
  const obj = {};
  for (const id of SUBJECT_IDS) {
    obj[id] = { correct: 0, total: 0 };
  }
  return obj;
}

export function loadProfile() {
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    if (raw) return JSON.parse(raw);
  } catch (_) {}
  return { name: '', avatar: 'lion' };
}

export function saveProfile(profile) {
  try {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
  } catch (_) {}
}

export function loadStats() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        players: parsed.players || {},
        matches: parsed.matches || []
      };
    }
  } catch (_) {}
  return { players: {}, matches: [] };
}

export function saveStats(data) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch (_) {}
}

/**
 * Record the final results of a completed game.
 * @param {Object} summary - { mode, gradeLevel, roundsPlayed, winnerName, rankings: [{ name, avatar, isBot, netWorth, money, properties, correctAnswers, totalAnswers, subjectStats }] }
 */
export function recordGameResult(summary) {
  if (!summary || !Array.isArray(summary.rankings) || summary.rankings.length === 0) return;

  const data = loadStats();
  const timestamp = new Date().toISOString();

  // Prevent duplicate recording for same matchId
  if (summary.matchId && data.matches.some(m => m.matchId === summary.matchId)) {
    return data;
  }

  summary.rankings.forEach((r, idx) => {
    // Track human players (and optionally skip bots so leaderboard stays focused on students)
    if (r.isBot) return;
    const key = r.name.trim().toLowerCase();
    if (!key) return;

    if (!data.players[key]) {
      data.players[key] = {
        name: r.name.trim(),
        avatar: r.avatar || 'lion',
        games: 0,
        wins: 0,
        bestNetWorth: 0,
        totalCorrect: 0,
        totalAnswers: 0,
        subjects: createEmptySubjects(),
        lastPlayed: timestamp
      };
    }

    const p = data.players[key];
    p.name = r.name.trim();
    p.avatar = r.avatar || p.avatar;
    p.games += 1;
    if (idx === 0) p.wins += 1;
    p.bestNetWorth = Math.max(p.bestNetWorth || 0, r.netWorth || 0);
    p.totalCorrect += r.correctAnswers || 0;
    p.totalAnswers += r.totalAnswers || 0;
    p.lastPlayed = timestamp;

    if (!p.subjects) p.subjects = createEmptySubjects();
    for (const sid of SUBJECT_IDS) {
      if (!p.subjects[sid]) p.subjects[sid] = { correct: 0, total: 0 };
      const s = r.subjectStats?.[sid];
      if (s) {
        p.subjects[sid].correct += s.correct || 0;
        p.subjects[sid].total += s.total || 0;
      }
    }
  });

  data.matches.unshift({
    matchId: summary.matchId || `m_${Date.now()}`,
    date: timestamp,
    mode: summary.mode || 'local',
    gradeLevel: summary.gradeLevel || 'all',
    roundsPlayed: summary.roundsPlayed || 1,
    winnerName: summary.winnerName || summary.rankings[0]?.name || '-',
    winnerAvatar: summary.rankings[0]?.avatar || '🏆',
    winnerNetWorth: summary.rankings[0]?.netWorth || 0,
    playerCount: summary.rankings.length,
    rankings: summary.rankings.map(r => ({
      name: r.name,
      avatar: r.avatar,
      isBot: !!r.isBot,
      netWorth: r.netWorth,
      correctAnswers: r.correctAnswers,
      totalAnswers: r.totalAnswers
    }))
  });

  // Keep latest 50 matches
  if (data.matches.length > 50) {
    data.matches = data.matches.slice(0, 50);
  }

  saveStats(data);
  return data;
}

export function getLeaderboard() {
  const data = loadStats();
  return Object.values(data.players).sort((a, b) => {
    if (b.wins !== a.wins) return b.wins - a.wins;
    const accA = a.totalAnswers ? a.totalCorrect / a.totalAnswers : 0;
    const accB = b.totalAnswers ? b.totalCorrect / b.totalAnswers : 0;
    if (Math.abs(accB - accA) > 0.01) return accB - accA;
    return (b.bestNetWorth || 0) - (a.bestNetWorth || 0);
  });
}

export function clearAllStats() {
  saveStats({ players: {}, matches: [] });
}

export function exportStatsJSON() {
  const data = loadStats();
  return JSON.stringify(data, null, 2);
}

export function importStatsJSON(jsonText) {
  const parsed = JSON.parse(jsonText);
  if (!parsed || typeof parsed !== 'object' || !parsed.players) {
    throw new Error('รูปแบบไฟล์สถิติไม่ถูกต้อง');
  }
  const current = loadStats();
  // Merge players
  for (const [k, incoming] of Object.entries(parsed.players)) {
    if (!current.players[k]) {
      current.players[k] = incoming;
    } else {
      const existing = current.players[k];
      existing.games = Math.max(existing.games, incoming.games || 0);
      existing.wins = Math.max(existing.wins, incoming.wins || 0);
      existing.bestNetWorth = Math.max(existing.bestNetWorth, incoming.bestNetWorth || 0);
      existing.totalCorrect = Math.max(existing.totalCorrect, incoming.totalCorrect || 0);
      existing.totalAnswers = Math.max(existing.totalAnswers, incoming.totalAnswers || 0);
    }
  }
  // Merge matches by matchId
  const seen = new Set(current.matches.map(m => m.matchId));
  for (const m of (parsed.matches || [])) {
    if (m.matchId && !seen.has(m.matchId)) {
      current.matches.push(m);
      seen.add(m.matchId);
    }
  }
  current.matches.sort((a, b) => new Date(b.date) - new Date(a.date));
  current.matches = current.matches.slice(0, 50);
  saveStats(current);
  return current;
}

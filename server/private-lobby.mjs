// Lobby rules shared by every host: the Durable Object today, the SQL store and
// the Edge Function next. Pure functions over a plain room record so the two
// hosts cannot drift apart.
import { startPrivateTable, privateGames } from './private-table.mjs';
import { LENGTHS } from './categories-match.mjs';

export const roomName = name => typeof name === 'string' ? name.trim().slice(0, 36) : '';
export const roomCount = gameId => gameId === 'jasees' ? 6 : 4;
export const lobbyProjection = (data, uid, code) => ({
  gameId: data.gameId,
  code,
  maxPlayers: roomCount(data.gameId),
  names: data.players.map(p => p.name),
  bots: data.players.map(p => !!p.bot),
  host: data.players[0] ? data.players[0].uid === uid : false,
  botsAvailable: BOT_GAMES.has(data.gameId),
  seat: data.players.findIndex(p => p.uid === uid),
  ready: !!data.room
});

export function newRoom({gameId, name, uid, now, length, bots}) {
  if (!privateGames.has(gameId) || !roomName(name)) return {error: 'INVALID_ROOM', status: 400};
  if (gameId === 'categories' && !LENGTHS.includes(length)) return {error: 'INVALID_LENGTH', status: 400};
  const players = [{uid, name: roomName(name)}];
  // A solo room fills the empty seats with bots and starts straight away, so
  // one person can play. The bot uids never match a verified identity.
  const want = Number.isInteger(bots) && bots > 0 ? Math.min(bots, roomCount(gameId) - 1) : 0;
  for (let i = 0; i < want; i++) players.push({uid: 'bot:' + (i + 1), name: 'بوت ' + (i + 1), bot: true});
  const record = {gameId, players, room: null, createdAt: now, lastActive: now,
    ...(gameId === 'categories' ? {length} : {})};
  if (want && players.length === roomCount(gameId)) record.room = startPrivateTable(gameId, players, now, {length});
  return {status: 201, record};
}

// The host decides when to stop waiting for friends: the empty seats fill with
// bots and the table starts. Until then the room stays joinable, so an all-human
// table is still the default when four people are actually there.
// Bots are optional and the host chooses how many: one per empty seat at most,
// never automatically, and never in place of a friend who can still join.
export function fillWithBots({table, uid, now, count}) {
  if (!table) return {error: 'NOT_FOUND', status: 404};
  if (table.room) return {error: 'ROOM_ALREADY_STARTED', status: 409};
  if (table.players[0]?.uid !== uid) return {error: 'HOST_ONLY', status: 403};
  const free = roomCount(table.gameId) - table.players.length;
  if (free <= 0) return {error: 'ROOM_UNAVAILABLE', status: 409};
  const want = Number.isInteger(count) && count > 0 ? Math.min(count, free) : 0;
  if (!want) return {error: 'BOT_COUNT_REQUIRED', status: 400};
  const need = want;
  const taken = new Set(table.players.map(p => p.uid));
  for (let i = 1; i <= need; i++) {
    let uidBot = 'bot:' + i;
    while (taken.has(uidBot)) uidBot = uidBot + 'b';
    taken.add(uidBot);
    table.players.push({uid: uidBot, name: 'بوت ' + i, bot: true});
  }
  table.lastActive = now;
  if (table.players.length === roomCount(table.gameId)) table.room = startPrivateTable(table.gameId, table.players, now, {length: table.length});
  return {status: 200, record: table};
}

// Which games have a bot that actually plays them today. The lobby only offers
// the bot control for these, so there is never a toggle without an implementation.
export const BOT_GAMES = new Set(['jasees', 'estmish']);

export function joinRoom({table, name, uid, code, now}) {
  if (!roomName(name)) return {error: 'NAME_REQUIRED', status: 400};
  if (!table) return {error: 'NOT_FOUND', status: 404};
  table.lastActive = now;
  if (table.players.some(p => p.uid === uid)) return {status: 200, record: table};
  if (table.room || table.players.length >= roomCount(table.gameId)) return {error: 'ROOM_UNAVAILABLE', status: 409};
  table.players.push({uid, name: roomName(name)});
  if (table.players.length === roomCount(table.gameId)) table.room = startPrivateTable(table.gameId, table.players, now, {length: table.length});
  return {status: 200, record: table};
}

export function lobbyView({table, uid, code}) {
  if (!table?.players.some(p => p.uid === uid)) return {error: 'NOT_FOUND', status: 404};
  return {status: 200, body: lobbyProjection(table, uid, code)};
}

export function chatSeat(table, uid) {
  const seat = table?.players.findIndex(p => p.uid === uid) ?? -1;
  return seat < 0 ? null : seat;
}

export function appendChat({messages, seat, table, text, now, windowMs = 10000, limit = 6, keep = 30}) {
  const clean = typeof text === 'string' ? text.trim() : '';
  if (!clean || Array.from(clean).length > 200) return {error: 'INVALID_CHAT', status: 422};
  const recent = (messages || []).filter(m => m.seat === seat && now - m.at < windowMs);
  if (recent.length >= limit) return {error: 'CHAT_RATE_LIMIT', status: 429};
  const updated = (messages || []).concat({seat, name: table.players[seat].name, text: clean, at: now}).slice(-keep);
  return {status: 201, messages: updated};
}

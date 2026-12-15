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
  seat: data.players.findIndex(p => p.uid === uid),
  ready: !!data.room
});

export function newRoom({gameId, name, uid, now, length}) {
  if (!privateGames.has(gameId) || !roomName(name)) return {error: 'INVALID_ROOM', status: 400};
  if (gameId === 'categories' && !LENGTHS.includes(length)) return {error: 'INVALID_LENGTH', status: 400};
  return {status: 201, record: {gameId, players: [{uid, name: roomName(name)}], room: null, createdAt: now, lastActive: now,
    ...(gameId === 'categories' ? {length} : {})}};
}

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

/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/

import { useEffect, useMemo, useState } from 'react';
import { useGameStore } from '../store/gameStore';
import { motion, AnimatePresence } from 'framer-motion';
import { ExternalLink, Trophy } from 'lucide-react';
import { WORLD_SIZE } from '../shared/types';
import { sanitizeNickname } from '../shared/security';
import leaderboardIcon from '../../leadersboard.png';

const roomStyleLabels = {
  dot: 'Neon Dots',
  apple: 'Apples',
  leaf: 'Leaves',
} as const;

function MiniMap() {
  const { gameState, playerId } = useGameStore();

  if (!gameState || !playerId) return null;

  const players = Object.values(gameState.players).filter(
    (entry) => entry.state === 'alive' && entry.segments.length > 0
  );

  const mapSize = 180;
  const halfWorld = WORLD_SIZE / 2;

  return (
    <div className="absolute right-4 bottom-4 z-20 pointer-events-none">
      <div className="w-[180px] h-[180px] bg-black/50 backdrop-blur-md border border-white/20 rounded-xl overflow-hidden">
        <div className="text-[10px] text-white/80 font-semibold tracking-wider px-2 py-1 border-b border-white/10">
          MINI MAP
        </div>
        <svg width={mapSize} height={mapSize} className="block">
          <rect x="0" y="0" width={mapSize} height={mapSize} fill="rgba(0,0,0,0.25)" />
          {players.map((entry) => {
            const head = entry.segments[0];
            const normalizedX = (head.x + halfWorld) / WORLD_SIZE;
            const normalizedY = (head.y + halfWorld) / WORLD_SIZE;
            const x = normalizedX * mapSize;
            const y = (1 - normalizedY) * mapSize;
            const isLocal = entry.id === playerId;

            return (
              <circle
                key={entry.id}
                cx={x}
                cy={y}
                r={isLocal ? 4 : 2.5}
                fill={isLocal ? '#ffffff' : entry.color}
                opacity={isLocal ? 1 : 0.85}
              />
            );
          })}
        </svg>
      </div>
    </div>
  );
}

export function UI() {
  const {
    gameState,
    playerId,
    joinGame,
    spectateRoom,
    leaveToLobby,
    currentRoomId,
    sessionMode,
    rooms,
    joinError,
    requestRooms,
    nickname,
    setNickname,
    authIdentity,
  } = useGameStore();
  const [nicknameDraft, setNicknameDraft] = useState(nickname);

  const player = playerId && gameState ? gameState.players[playerId] : null;
  const isAlive = player?.state === 'alive';
  const isDead = player?.state === 'dead';
  const isSpectating = sessionMode === 'spectating';
  const isAuthenticated = Boolean(authIdentity);
  const currentRoom = currentRoomId ? rooms.find((room) => room.id === currentRoomId) : null;
  const normalizedDraft = useMemo(() => sanitizeNickname(nicknameDraft, 'Snake'), [nicknameDraft]);
  const nicknameCounter = isAuthenticated
    ? sanitizeNickname(authIdentity?.nickname, 'Snake').length
    : normalizedDraft.length;

  const handleOpenNewTab = () => {
    window.open(window.location.href, '_blank');
  };

  const handleRespawn = () => {
    if (currentRoomId) {
      joinGame(currentRoomId);
      return;
    }

    const firstAvailableRoom = rooms.find((room) => room.currentPlayers < room.maxPlayers);
    if (firstAvailableRoom) {
      joinGame(firstAvailableRoom.id);
    }
  };

  const handleOpenLeaderboard = () => {
    if (window.parent && window.parent !== window) {
      window.parent.postMessage({ type: 'cursor-style-open-leaderboard' }, '*');
      return;
    }

    window.location.href = '/slither/leaderboard';
  };

  useEffect(() => {
    requestRooms();
  }, [requestRooms]);

  useEffect(() => {
    setNicknameDraft(nickname);
  }, [nickname]);

  const handleNicknameBlur = () => {
    const safeNickname = sanitizeNickname(nicknameDraft, 'Snake');
    setNickname(safeNickname);
    setNicknameDraft(safeNickname);
  };

  return (
    <div className="absolute inset-0 pointer-events-none flex flex-col justify-between p-4">
      {/* Top Bar */}
      <div className="flex justify-between items-start pointer-events-auto relative">
        <div className="flex flex-col gap-2 z-10">
          <h1 className="text-3xl font-black text-white tracking-tighter" style={{ textShadow: '0 0 10px rgba(255,255,255,0.5)' }}>
            NEON.SNAKE
          </h1>
          {isSpectating && currentRoom && (
            <div className="flex items-center gap-2 text-xs md:text-sm text-cyan-100 bg-cyan-500/10 border border-cyan-300/30 rounded-full px-3 py-1 w-fit">
              <span className="font-bold">VIEW MODE</span>
              <span className="opacity-80">{currentRoom.name}</span>
              <span className="font-mono text-cyan-100/80">{currentRoom.currentPlayers}/{currentRoom.maxPlayers}</span>
            </div>
          )}
          {isAlive && (
            <div className="text-xl font-mono text-white/80 font-bold">
              Length: {Math.floor(player.score)}
            </div>
          )}
        </div>
        
        {/* Controls Hint */}
        <div className="absolute left-1/2 -translate-x-1/2 top-0 flex gap-2 opacity-80 pointer-events-none hidden sm:flex">
                  {authIdentity && (
                    <div className="mb-3 flex items-center gap-3 rounded-xl border border-cyan-300/30 bg-slate-900/50 px-3 py-2">
                      {authIdentity.avatarUrl ? (
                        <img
                          src={authIdentity.avatarUrl}
                          alt={authIdentity.nickname}
                          className="w-10 h-10 rounded-full object-cover"
                          referrerPolicy="no-referrer"
                        />
                      ) : (
                        <div className="w-10 h-10 rounded-full bg-cyan-300/20 text-cyan-100 font-black flex items-center justify-center">
                          {authIdentity.nickname.slice(0, 1).toUpperCase()}
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="text-[11px] uppercase tracking-wider text-cyan-100/70">Signed in</div>
                        <div className="text-sm text-white font-semibold truncate">{authIdentity.nickname}</div>
                      </div>
                    </div>
                  )}
          <div className="flex items-center gap-2 text-xs font-mono text-white bg-white/5 px-3 py-1.5 rounded-full backdrop-blur-sm border border-white/10">
            <span className="font-bold bg-white/20 px-1.5 py-0.5 rounded text-white">A</span>
            <span className="font-bold bg-white/20 px-1.5 py-0.5 rounded text-white">D</span>
            <span className="text-white/70 uppercase tracking-wider text-[10px]">Turn</span>
          </div>
          <div className="flex items-center gap-2 text-xs font-mono text-white bg-white/5 px-3 py-1.5 rounded-full backdrop-blur-sm border border-white/10">
            <span className="font-bold bg-white/20 px-1.5 py-0.5 rounded text-white">MOUSE</span>
            <span className="text-white/70 uppercase tracking-wider text-[10px]">Aim</span>
          </div>
          <div className="flex items-center gap-2 text-xs font-mono text-white bg-white/5 px-3 py-1.5 rounded-full backdrop-blur-sm border border-white/10">
            <span className="font-bold bg-white/20 px-1.5 py-0.5 rounded text-white">SPACE</span>
            <span className="font-bold bg-white/20 px-1.5 py-0.5 rounded text-white">LMB</span>
            <span className="text-white/70 uppercase tracking-wider text-[10px]">Boost</span>
          </div>
          <div className="flex items-center gap-2 text-xs font-mono text-white bg-white/5 px-3 py-1.5 rounded-full backdrop-blur-sm border border-white/10">
            <span className="font-bold bg-white/20 px-1.5 py-0.5 rounded text-white">WHEEL</span>
            <span className="text-white/70 uppercase tracking-wider text-[10px]">Zoom</span>
          </div>
          <div className="flex items-center gap-2 text-xs font-mono text-white bg-white/5 px-3 py-1.5 rounded-full backdrop-blur-sm border border-white/10">
            <span className="font-bold bg-white/20 px-1.5 py-0.5 rounded text-white">DRAG</span>
            <span className="text-white/70 uppercase tracking-wider text-[10px]">Pan (Demo)</span>
          </div>
        </div>

        <div className="flex items-center gap-2 z-10">
          {isSpectating && currentRoomId && (
            <>
              <button
                onClick={() => joinGame(currentRoomId)}
                className="px-4 py-2 bg-cyan-200 text-slate-950 rounded-full text-sm font-black hover:bg-cyan-100 transition-colors"
              >
                Play this room
              </button>
              <button
                onClick={leaveToLobby}
                className="px-4 py-2 bg-white/10 hover:bg-white/20 backdrop-blur-md rounded-full text-white text-sm font-bold transition-colors"
              >
                Back to rooms
              </button>
            </>
          )}
          <button
            onClick={handleOpenNewTab}
            className="flex items-center gap-2 px-4 py-2 bg-white/10 hover:bg-white/20 backdrop-blur-md rounded-full text-white text-sm font-bold transition-colors"
          >
            <ExternalLink size={16} />
            <span>New Tab</span>
          </button>
        </div>
      </div>

      {/* Leaderboard */}
      {gameState && gameState.leaderboard.length > 0 && (
        <div className="absolute top-20 right-4 w-64 bg-black/40 backdrop-blur-md rounded-2xl p-4 border border-white/10 pointer-events-auto">
          <div className="flex items-center gap-2 mb-4 text-white/80 font-semibold">
            <Trophy size={18} className="text-yellow-400" />
            <h2>LEADERBOARD</h2>
          </div>
          <div className="flex flex-col gap-2">
            {gameState.leaderboard.map((entry, i) => (
              <div key={entry.id} className="flex justify-between items-center text-sm">
                <div className="flex items-center gap-2 truncate">
                  <span className="text-white/40 w-4">{i + 1}.</span>
                    {entry.avatarUrl ? (
                      <img
                        src={entry.avatarUrl}
                        alt={entry.name}
                        className="w-5 h-5 rounded-full object-cover"
                        referrerPolicy="no-referrer"
                      />
                    ) : (
                      <div className="w-5 h-5 rounded-full bg-white/10 text-[10px] text-white/80 flex items-center justify-center font-bold">
                        {entry.name.slice(0, 1).toUpperCase()}
                      </div>
                    )}
                  <span style={{ color: entry.color }} className="font-medium truncate max-w-[120px]">
                    {entry.name}
                  </span>
                </div>
                <span className="font-mono text-white/80">{entry.score}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Menus */}
      <AnimatePresence>
        {(sessionMode === 'lobby' || isDead) && (
          <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.9 }}
            className="absolute inset-0 flex items-center justify-center pointer-events-auto bg-black/70 backdrop-blur-sm"
          >
            <div className="bg-gradient-to-b from-violet-950/95 via-indigo-950/95 to-slate-950/95 p-8 md:p-10 rounded-[2rem] border border-cyan-300/30 shadow-[0_0_60px_rgba(34,211,238,0.2)] max-w-xl w-full flex flex-col items-center gap-6 relative overflow-hidden">
              <div className="absolute -top-20 -right-20 w-56 h-56 rounded-full bg-cyan-400/20 blur-3xl pointer-events-none" />
              <div className="absolute -bottom-24 -left-24 w-64 h-64 rounded-full bg-fuchsia-400/20 blur-3xl pointer-events-none" />

              {isDead && (
                <div className="text-center relative z-10">
                  <h2 className="text-4xl md:text-5xl font-black text-red-400 mb-2 tracking-tight">YOU DIED</h2>
                  <p className="text-white/70">Final Length: {Math.floor(player.score)}</p>
                </div>
              )}
              
              {!isDead && (
                <div className="text-center relative z-10">
                  <h2 className="text-4xl md:text-5xl font-black text-white mb-2 tracking-tight">JOIN ARENA</h2>
                  <p className="text-cyan-100/80 text-sm md:text-base">Pick a room and jump into the neon battle.</p>
                </div>
              )}

              {!isDead && isAuthenticated && (
                <div className="w-full relative z-10 flex items-center gap-5 rounded-xl border border-cyan-300/30 bg-slate-900/45 px-3 py-2">
                  {authIdentity?.avatarUrl ? (
                    <img
                      src={authIdentity.avatarUrl}
                      alt={authIdentity.nickname}
                      className="w-20 h-20 rounded-full object-cover"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <div className="w-20 h-20 rounded-full bg-cyan-300/20 text-cyan-100 text-2xl font-black flex items-center justify-center">
                      {(isAuthenticated ? authIdentity?.nickname : normalizedDraft).slice(0, 1).toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="text-[11px] uppercase tracking-wider text-cyan-100/70">Player</div>
                    <div className="text-[19px] text-white font-semibold truncate">
                      {isAuthenticated ? authIdentity?.nickname : normalizedDraft}
                    </div>
                  </div>
                </div>
              )}

              {!isDead && !isAuthenticated && (
                <div className="w-full relative z-10">
                  <label className="text-xs uppercase tracking-wider text-cyan-100/80 font-semibold">Nickname</label>
                  <input
                    value={nicknameDraft}
                    onChange={(e) => setNicknameDraft(e.target.value)}
                    onBlur={handleNicknameBlur}
                    maxLength={24}
                    placeholder="Enter your nickname"
                    className="mt-2 w-full px-4 py-3 rounded-xl border border-cyan-300/30 bg-slate-950/60 text-white placeholder:text-white/40 outline-none focus:ring-2 focus:ring-cyan-300/50 disabled:opacity-60 disabled:cursor-not-allowed"
                  />
                  <div className="mt-1 text-xs text-white/60 flex justify-between">
                    <span>Only letters, numbers, _, -, . are allowed</span>
                    <span>{nicknameCounter}/20</span>
                  </div>
                </div>
              )}

              {joinError && (
                <div className="w-full text-center text-xs text-red-200 bg-red-500/20 border border-red-400/30 rounded-lg px-3 py-2 relative z-10">
                  {joinError}
                </div>
              )}

              {!isDead && (
                <div
                  className="w-full flex flex-col gap-2 max-h-64 overflow-y-auto pr-1 neon-scrollbar relative z-10 pointer-events-auto"
                  onWheel={(event) => event.stopPropagation()}
                >
                  {rooms.map((room) => {
                    const isFull = room.currentPlayers >= room.maxPlayers;
                    return (
                      <div
                        key={room.id}
                        className="w-full px-4 py-3 rounded-xl border border-cyan-200/20 bg-white/5 text-left"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="text-white font-bold truncate">{room.name}</span>
                            <span className="text-[10px] px-2 py-0.5 rounded-full border border-cyan-200/30 text-cyan-100/90 bg-cyan-300/10 whitespace-nowrap">
                              {roomStyleLabels[room.orbStyle]}
                            </span>
                          </div>
                          <span className="text-xs font-mono text-cyan-100/80 whitespace-nowrap">{room.currentPlayers}/{room.maxPlayers} players</span>
                        </div>
                        <div className="text-xs mt-1 text-white/70 min-h-4">
                          {room.previewPlayers.length > 0
                            ? `Now playing: ${room.previewPlayers.join(', ')}`
                            : 'No players yet'}
                        </div>
                        <div className="mt-3 flex items-center gap-2">
                          <button
                            onClick={() => spectateRoom(room.id)}
                            className="flex-1 px-3 py-2 rounded-lg bg-fuchsia-300/20 border border-fuchsia-200/30 text-fuchsia-100 font-bold text-sm hover:bg-fuchsia-300/30 transition-colors"
                          >
                            Watch
                          </button>
                          <button
                            onClick={() => {
                              if (!authIdentity) {
                                const safeNickname = sanitizeNickname(nicknameDraft, 'Snake');
                                setNickname(safeNickname);
                                setNicknameDraft(safeNickname);
                              }
                              joinGame(room.id);
                            }}
                            disabled={isFull}
                            className="flex-1 px-3 py-2 rounded-lg bg-cyan-200 text-slate-950 font-black text-sm hover:bg-cyan-100 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            {isFull ? 'Full' : 'Play'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                  {rooms.length === 0 && (
                    <div className="text-center text-sm text-white/70 py-3">Loading rooms...</div>
                  )}
                </div>
              )}

              {!isDead && (
                <button
                  onClick={handleOpenLeaderboard}
                  className="w-full relative z-10 flex items-center justify-center gap-3 px-4 py-3 rounded-xl bg-cyan-300/15 border border-cyan-200/35 text-cyan-50 font-black hover:bg-cyan-300/25 transition-colors"
                  style={{ height: '100px' }}
                >
                  <img
                    src={leaderboardIcon}
                    alt="Leaderboard"
                    className="rounded-lg object-cover"
                    style={{ width: '100px', height: '100px' }}
                  />
                  <span className="tracking-wide">LEADERBOARD</span>
                </button>
              )}

              {isDead && (
                <button
                  onClick={handleRespawn}
                  className="w-full py-4 bg-cyan-200 text-slate-950 font-black rounded-xl hover:bg-cyan-100 transition-colors active:scale-95 relative z-10"
                >
                  RESPAWN
                </button>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <MiniMap />
    </div>
  );
}

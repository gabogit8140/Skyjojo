import { useCallback, useEffect, useRef, useState } from 'react';
import {
  installGlobalAudioUnlock,
  playBragStinger,
  playVoiceClip,
} from '../audio/voiceBrag';
import { computeBotIntent } from '../engine/bot';
import {
  applyRamiIntent,
  createRamiGame,
  DEFAULT_RAMI_CONFIG,
} from '../engine/rami/rules';
import { sanitizeRamiStateForPlayer } from '../engine/rami/sanitize';
import type { RamiGameState, RamiIntent } from '../engine/rami/types';
import {
  applyIntent,
  createLobbyGameState,
  startRound,
} from '../engine/rules';
import { sanitizeStateForPlayer } from '../engine/sanitize';
import {
  DEFAULT_RULES,
  getInitialFlipsRequired,
  type GameState,
  type PlayerIntent,
  type PlayerViewState,
  type RuleConfig,
} from '../engine/types';
import { RoomNameSchema } from '../engine/schemas';
import { AdmissionController, type PendingPeer } from '../network/admission';
import {
  generateClientId,
  generatePassphrase,
  generateRoomCode,
} from '../network/crypto';
import { buildInviteUrl, parseInviteHash } from '../network/invite';
import { connectP2PRoom, type P2PRoomHandle } from '../network/p2pRoom';
import {
  ChatTextSchema,
  VoiceDataUrlSchema,
  type ChatMessage,
  type ReactionBroadcast,
  type ReactionId,
} from '../network/protocol';
import {
  sendRoomWakePing,
  subscribeToSavedRoomPings,
  type RoomWakePing,
} from '../network/roomPing';
import {
  clearSavedMatch,
  loadSavedMatch,
  saveMatchSnapshot,
  type SavedMatch,
} from '../storage/savedGame';
import {
  clearRoomGameSnapshot,
  listSavedGameTypesForRoom,
  loadRoomGameSnapshot,
  saveRoomGameSnapshot,
  setRoomActiveGame,
  type RoomGameType,
} from '../storage/savedRoomGames';
import {
  loadSavedRooms,
  removeMemberFromSavedRoom,
  removeSavedRoom,
  renameSavedRoom as persistRenameSavedRoom,
  upsertSavedRoom,
  type SavedRoom,
} from '../storage/savedRooms';

export type SessionMode = 'idle' | 'online-host' | 'online-guest' | 'local';
export type ConnectionStatus =
  | 'disconnected'
  | 'connecting'
  | 'waiting-approval'
  | 'connected'
  | 'rejected'
  | 'kicked';

export interface GameSessionState {
  mode: SessionMode;
  status: ConnectionStatus;
  statusMessage: string | null;
  roomCode: string;
  passphrase: string;
  roomName: string;
  inviteUrl: string;
  selfPlayerId: string;
  isHost: boolean;
  roomLocked: boolean;
  pendingPeers: PendingPeer[];
  view: PlayerViewState | null;
  localActiveViewerId: string | null;
  showPassCurtain: boolean;
  errorToast: string | null;
  chatMessages: ChatMessage[];
  activeReaction: ReactionBroadcast | null;
  playingClipId: string | null;
  tickerEnabled: boolean;
  voiceEnabled: boolean;
  savedMatch: SavedMatch | null;
  savedRooms: SavedRoom[];
  activeGame: RoomGameType;
  roomSavedGames: RoomGameType[];
  ramiState: RamiGameState | null;
  missingPlayerNames: string[];
  incomingPing: { ping: RoomWakePing; room: SavedRoom } | null;
}

const QUICK_REACTION_LABELS: Record<ReactionId, string> = {
  fire: '🔥 Nice clear!',
  devil: '😈 Watch out!',
  cry: '😭 Nooo!',
  gg: '🎉 GG!',
  ice: '🥶 Shielded!',
  bolt: '⚡ Your move!',
};

const CLIENT_ID_STORAGE_KEY = 'skyjojo-client-id-v1';

function loadOrCreateClientId(): string {
  if (typeof window === 'undefined') return generateClientId();
  try {
    const existing = window.localStorage.getItem(CLIENT_ID_STORAGE_KEY);
    if (existing && /^[a-zA-Z0-9_-]{12,64}$/.test(existing)) {
      return existing;
    }
    const fresh = generateClientId();
    window.localStorage.setItem(CLIENT_ID_STORAGE_KEY, fresh);
    return fresh;
  } catch {
    return generateClientId();
  }
}

export function useGameSession() {
  const [mode, setMode] = useState<SessionMode>('idle');
  const [status, setStatus] = useState<ConnectionStatus>('disconnected');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [roomCode, setRoomCode] = useState<string>('');
  const [passphrase, setPassphrase] = useState<string>('');
  const [roomName, setRoomName] = useState<string>('');
  const [selfPlayerId, setSelfPlayerId] = useState<string>('');
  const [roomLocked, setRoomLocked] = useState<boolean>(false);
  const [pendingPeers, setPendingPeers] = useState<PendingPeer[]>([]);
  const [view, setView] = useState<PlayerViewState | null>(null);
  const [localActiveViewerId, setLocalActiveViewerId] = useState<string | null>(null);
  const [showPassCurtain, setShowPassCurtain] = useState<boolean>(false);
  const [errorToast, setErrorToast] = useState<string | null>(null);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [activeReaction, setActiveReaction] = useState<ReactionBroadcast | null>(null);
  const [playingClipId, setPlayingClipId] = useState<string | null>(null);
  const [tickerEnabled, setTickerEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem('skyjojo-ticker-open') !== '0';
    } catch {
      return true;
    }
  });
  const [voiceEnabled, setVoiceEnabled] = useState<boolean>(false);
  const [savedMatch, setSavedMatch] = useState<SavedMatch | null>(() => loadSavedMatch());
  const [savedRooms, setSavedRooms] = useState<SavedRoom[]>(() => loadSavedRooms());
  const [activeGame, setActiveGame] = useState<RoomGameType>('skyjo');
  const [roomSavedGames, setRoomSavedGames] = useState<RoomGameType[]>([]);
  const [ramiState, setRamiState] = useState<RamiGameState | null>(null);
  const ramiCanonicalRef = useRef<RamiGameState | null>(null);
  const [incomingPing, setIncomingPing] = useState<{
    ping: RoomWakePing;
    room: SavedRoom;
  } | null>(null);

  const clientIdRef = useRef<string>(loadOrCreateClientId());
  const p2pRef = useRef<P2PRoomHandle | null>(null);
  const sessionEpochRef = useRef<number>(0);
  const joinRetryTimerRef = useRef<number | null>(null);
  const pendingJoinTimeoutsRef = useRef<number[]>([]);
  const [initialInvite, setInitialInvite] = useState(() =>
    parseInviteHash(typeof window !== 'undefined' ? window.location.hash : ''),
  );
  const localAudioStreamRef = useRef<MediaStream | null>(null);
  const peerAudioElementsRef = useRef<Map<string, HTMLAudioElement>>(new Map());
  const roomCredsRef = useRef<{ code: string; pass: string; name: string }>({
    code: '',
    pass: '',
    name: '',
  });
  const admissionRef = useRef<AdmissionController>(new AdmissionController(8));
  const canonicalRef = useRef<GameState | null>(null);
  const selfNameRef = useRef<string>('Host');
  const selfIdRef = useRef<string>('');

  const showToast = useCallback((msg: string) => {
    setErrorToast(msg);
    window.setTimeout(() => {
      setErrorToast((prev) => (prev === msg ? null : prev));
    }, 3200);
  }, []);

  const pushChatMessage = useCallback((message: ChatMessage) => {
    setChatMessages((prev) => [...prev.slice(-49), message]);
    if (message.audioDataUrl && message.senderId !== selfIdRef.current) {
      setPlayingClipId(message.id);
      playVoiceClip(message.audioDataUrl, false, () => {
        setPlayingClipId((prev) => (prev === message.id ? null : prev));
      });
    }
  }, []);

  const triggerReaction = useCallback((reaction: ReactionBroadcast) => {
    playBragStinger(reaction.reactionId);
    setActiveReaction(reaction);
    window.setTimeout(() => {
      setActiveReaction((prev) => (prev?.id === reaction.id ? null : prev));
    }, 3000);
  }, []);

  const persistIfActive = useCallback(
    (nextState: GameState, activeMode: 'online-host' | 'local') => {
      const code = roomCredsRef.current.code;
      if (nextState.phase === 'GAME_END') {
        clearSavedMatch();
        setSavedMatch(null);
        if (code) {
          setRoomSavedGames(clearRoomGameSnapshot(code, 'skyjo'));
        }
        return;
      }
      if (
        nextState.phase === 'INITIAL_FLIP' ||
        nextState.phase === 'PLAYING' ||
        nextState.phase === 'ROUND_END'
      ) {
        saveMatchSnapshot({
          mode: activeMode,
          roomCode: activeMode === 'online-host' ? code : '',
          passphrase: activeMode === 'online-host' ? roomCredsRef.current.pass : '',
          hostName: selfNameRef.current,
          selfPlayerId: selfIdRef.current,
          gameState: nextState,
        });
        setSavedMatch(loadSavedMatch());
        if (activeMode === 'online-host' && code) {
          setRoomSavedGames(
            saveRoomGameSnapshot(code, 'skyjo', nextState, nextState.roundNumber),
          );
        }
      }
    },
    [],
  );

  const broadcastHostState = useCallback(
    (nextState: GameState) => {
      canonicalRef.current = nextState;
      setView(sanitizeStateForPlayer(nextState, selfIdRef.current));
      persistIfActive(nextState, 'online-host');

      if (roomCredsRef.current.code && roomCredsRef.current.pass) {
        setSavedRooms(
          upsertSavedRoom({
            roomCode: roomCredsRef.current.code,
            passphrase: roomCredsRef.current.pass,
            roomName: roomCredsRef.current.name || undefined,
            role: 'host',
            selfName: selfNameRef.current,
            memberNames: nextState.players.filter((p) => !p.isBot).map((p) => p.name),
          }),
        );
      }

      const handle = p2pRef.current;
      if (!handle) return;
      for (const peer of admissionRef.current.listApproved()) {
        handle.sendToPeer(peer.peerId, {
          type: 'STATE_SYNC',
          view: sanitizeStateForPlayer(nextState, peer.playerId),
        });
      }
    },
    [persistIfActive],
  );

  const broadcastRamiState = useCallback((nextState: RamiGameState) => {
    ramiCanonicalRef.current = nextState;
    setRamiState(sanitizeRamiStateForPlayer(nextState, selfIdRef.current));
    const code = roomCredsRef.current.code;
    if (code) {
      if (nextState.phase === 'GAME_END') {
        setRoomSavedGames(clearRoomGameSnapshot(code, 'rami'));
      } else {
        setRoomSavedGames(
          saveRoomGameSnapshot(code, 'rami', nextState, nextState.roundNumber),
        );
      }
    }
    const handle = p2pRef.current;
    if (!handle) return;
    for (const peer of admissionRef.current.listApproved()) {
      handle.sendToPeer(peer.peerId, {
        type: 'RAMI_STATE_SYNC',
        state: sanitizeRamiStateForPlayer(nextState, peer.playerId),
      });
    }
  }, []);

  const stopLocalAudio = useCallback(() => {
    const stream = localAudioStreamRef.current;
    if (stream) {
      p2pRef.current?.removeAudioStream(stream);
      stream.getTracks().forEach((track) => track.stop());
      localAudioStreamRef.current = null;
    }
    setVoiceEnabled(false);
  }, []);

  const attachPeerAudio = useCallback((peerId: string, stream: MediaStream) => {
    let audio = peerAudioElementsRef.current.get(peerId);
    if (!audio) {
      audio = document.createElement('audio');
      audio.autoplay = true;
      audio.setAttribute('playsinline', 'true');
      peerAudioElementsRef.current.set(peerId, audio);
    }
    audio.srcObject = stream;
    void audio.play().catch(() => {
      // Browser autoplay policy; will resume on next interaction
    });
  }, []);

  const removePeerAudio = useCallback((peerId: string) => {
    const audio = peerAudioElementsRef.current.get(peerId);
    if (audio) {
      audio.srcObject = null;
      peerAudioElementsRef.current.delete(peerId);
    }
  }, []);

  const disconnect = useCallback(() => {
    sessionEpochRef.current += 1;
    if (joinRetryTimerRef.current !== null) {
      window.clearInterval(joinRetryTimerRef.current);
      joinRetryTimerRef.current = null;
    }
    for (const tid of pendingJoinTimeoutsRef.current) {
      window.clearTimeout(tid);
    }
    pendingJoinTimeoutsRef.current = [];
    stopLocalAudio();
    for (const audio of peerAudioElementsRef.current.values()) {
      audio.srcObject = null;
    }
    peerAudioElementsRef.current.clear();
    p2pRef.current?.leave();
    p2pRef.current = null;
    canonicalRef.current = null;
    admissionRef.current = new AdmissionController(8);
    setMode('idle');
    setStatus('disconnected');
    setStatusMessage(null);
    setRoomCode('');
    setPassphrase('');
    setRoomName('');
    setPendingPeers([]);
    setRoomLocked(false);
    setView(null);
    setLocalActiveViewerId(null);
    setShowPassCurtain(false);
    setChatMessages([]);
    setActiveReaction(null);
    setActiveGame('skyjo');
    setRoomSavedGames([]);
    setRamiState(null);
    ramiCanonicalRef.current = null;
  }, [stopLocalAudio]);

  useEffect(() => {
    installGlobalAudioUnlock();
    const handleHashChange = () => {
      const parsed = parseInviteHash(window.location.hash);
      if (parsed) {
        setInitialInvite(parsed);
      }
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => {
      window.removeEventListener('hashchange', handleHashChange);
      sessionEpochRef.current += 1;
      if (joinRetryTimerRef.current !== null) {
        window.clearInterval(joinRetryTimerRef.current);
        joinRetryTimerRef.current = null;
      }
      for (const tid of pendingJoinTimeoutsRef.current) {
        window.clearTimeout(tid);
      }
      pendingJoinTimeoutsRef.current = [];
      if (localAudioStreamRef.current) {
        localAudioStreamRef.current.getTracks().forEach((t) => t.stop());
        localAudioStreamRef.current = null;
      }
      for (const audio of peerAudioElementsRef.current.values()) {
        audio.srcObject = null;
      }
      peerAudioElementsRef.current.clear();
      p2pRef.current?.leave();
    };
  }, []);

  const createOnlineRoom = useCallback(
    async (
      hostName: string,
      customCode?: string,
      customPass?: string,
      initialRules: RuleConfig = DEFAULT_RULES,
      customRoomName?: string,
    ) => {
      disconnect();
      const myEpoch = sessionEpochRef.current;
      const code = customCode?.trim().toUpperCase() || generateRoomCode();
      const pass = customPass?.trim() || generatePassphrase();
      const label = customRoomName?.trim() || `${hostName}'s Room`;
      const hostId = `host-${clientIdRef.current.slice(0, 10)}`;

      selfNameRef.current = hostName;
      try {
        window.localStorage.setItem('skyjojo-hub-name', hostName);
      } catch {
        // Ignore storage errors
      }
      selfIdRef.current = hostId;
      roomCredsRef.current = { code, pass, name: label };
      setSavedRooms(
        upsertSavedRoom({
          roomCode: code,
          passphrase: pass,
          roomName: label,
          role: 'host',
          selfName: hostName,
          memberNames: [hostName],
        }),
      );
      setSelfPlayerId(hostId);
      setRoomCode(code);
      setPassphrase(pass);
      setRoomName(label);
      setActiveGame('skyjo');
      setRoomActiveGame(code, 'skyjo');
      setRoomSavedGames(listSavedGameTypesForRoom(code));
      setMode('online-host');
      setStatus('connecting');

      const initial = createLobbyGameState(
        [{ id: hostId, name: hostName, isHost: true }],
        initialRules,
      );
      canonicalRef.current = initial;
      setView(sanitizeStateForPlayer(initial, hostId));

      const admission = new AdmissionController(8);
      const existingSavedRoom = loadSavedRooms().find((r) => r.roomCode === code);
      if (existingSavedRoom) {
        admission.preApproveMembers(
          existingSavedRoom.memberNames,
          existingSavedRoom.memberIds ?? [],
        );
      }
      admissionRef.current = admission;

      const handle = await connectP2PRoom(code, pass, {
        onPeerStream: (peerId, stream) => {
          if (sessionEpochRef.current !== myEpoch) return;
          if (admission.isAuthorized(peerId)) {
            attachPeerAudio(peerId, stream);
          }
        },
        onPeerLeave: (peerId) => {
          if (sessionEpochRef.current !== myEpoch) return;
          removePeerAudio(peerId);
          const approved = admission.handlePeerDisconnect(peerId);
          setPendingPeers(admission.listPending());
          if (approved && canonicalRef.current) {
            const updated: GameState = {
              ...canonicalRef.current,
              players: canonicalRef.current.players.map((p) =>
                p.id === approved.playerId ? { ...p, connected: false } : p,
              ),
            };
            broadcastHostState(updated);
          }
        },
        onClientMessage: (peerId, msg) => {
          if (sessionEpochRef.current !== myEpoch) return;
          if (!admission.checkRateLimit(peerId)) return;

          if (msg.type === 'JOIN_REQUEST') {
            const currentCount = canonicalRef.current?.players.length ?? 1;
            const decision = admission.handleJoinRequest(
              peerId,
              msg.displayName,
              msg.clientId,
              currentCount,
            );
            setPendingPeers(admission.listPending());

            if (decision.status === 'rejected') {
              p2pRef.current?.sendToPeer(peerId, {
                type: 'JOIN_REJECTED',
                reason: decision.reason,
              });
              return;
            }
            if (decision.status === 'already_approved') {
              p2pRef.current?.sendToPeer(peerId, {
                type: 'JOIN_APPROVED',
                playerId: decision.entry.playerId,
                roomLocked: admission.isLocked(),
                roomName: roomCredsRef.current.name || undefined,
              });
              if (canonicalRef.current) {
                const exists = canonicalRef.current.players.some(
                  (p) =>
                    p.id === decision.entry.playerId ||
                    (!p.isHost &&
                      p.name.trim().toLowerCase() ===
                        decision.entry.displayName.trim().toLowerCase()),
                );
                const reconnectedState: GameState = exists
                  ? {
                      ...canonicalRef.current,
                      players: canonicalRef.current.players.map((p) =>
                        p.id === decision.entry.playerId ||
                        (!p.isHost &&
                          p.name.trim().toLowerCase() ===
                            decision.entry.displayName.trim().toLowerCase())
                          ? { ...p, id: decision.entry.playerId, connected: true }
                          : p,
                      ),
                    }
                  : {
                      ...canonicalRef.current,
                      players: [
                        ...canonicalRef.current.players,
                        {
                          id: decision.entry.playerId,
                          name: decision.entry.displayName,
                          isHost: false,
                          grid: [],
                          frozenColumns: [],
                          roundScores: [],
                          totalScore: 0,
                          initialFlipsDone: 0,
                          connected: true,
                        },
                      ],
                      lastEvent: `${decision.entry.displayName} joined the table!`,
                    };
                broadcastHostState(reconnectedState);
              }
              return;
            }
            p2pRef.current?.sendToPeer(peerId, {
              type: 'JOIN_PENDING',
              hostName: selfNameRef.current,
              roomName: roomCredsRef.current.name || undefined,
            });
            return;
          }

          if (msg.type === 'PLAYER_INTENT') {
            const playerId = admission.getAuthorizedPlayerId(peerId);
            if (!playerId || !canonicalRef.current) {
              p2pRef.current?.sendToPeer(peerId, {
                type: 'ERROR_NOTICE',
                message: 'Not authorized in this room.',
              });
              return;
            }
            const result = applyIntent(canonicalRef.current, playerId, msg.intent);
            if (!result.ok) {
              p2pRef.current?.sendToPeer(peerId, {
                type: 'ERROR_NOTICE',
                message: result.error,
              });
              return;
            }
            broadcastHostState(result.state);
            return;
          }

          if (msg.type === 'RAMI_INTENT') {
            const playerId = admission.getAuthorizedPlayerId(peerId);
            if (!playerId || !ramiCanonicalRef.current) {
              p2pRef.current?.sendToPeer(peerId, {
                type: 'ERROR_NOTICE',
                message: 'Not authorized for Rami in this room.',
              });
              return;
            }
            const result = applyRamiIntent(
              ramiCanonicalRef.current,
              playerId,
              msg.intent as RamiIntent,
            );
            if (!result.ok) {
              p2pRef.current?.sendToPeer(peerId, {
                type: 'ERROR_NOTICE',
                message: result.error,
              });
              return;
            }
            broadcastRamiState(result.state);
            return;
          }

          if (msg.type === 'CHAT_SEND') {
            const playerId = admission.getAuthorizedPlayerId(peerId);
            if (!playerId || !canonicalRef.current) return;
            const sender = canonicalRef.current.players.find((p) => p.id === playerId);
            const chatMsg: ChatMessage = {
              id: generateClientId().slice(0, 12),
              senderId: playerId,
              senderName: sender?.name ?? 'Player',
              text: msg.text,
              timestamp: Date.now(),
            };
            pushChatMessage(chatMsg);
            for (const peer of admission.listApproved()) {
              p2pRef.current?.sendToPeer(peer.peerId, {
                type: 'CHAT_BROADCAST',
                message: chatMsg,
              });
            }
            return;
          }

          if (msg.type === 'REACTION_SEND') {
            const playerId = admission.getAuthorizedPlayerId(peerId);
            if (!playerId || !canonicalRef.current) return;
            const sender = canonicalRef.current.players.find((p) => p.id === playerId);
            const senderName = sender?.name ?? 'Player';
            const reaction: ReactionBroadcast = {
              id: generateClientId().slice(0, 12),
              senderId: playerId,
              senderName,
              reactionId: msg.reactionId,
            };
            const bragChat: ChatMessage = {
              id: reaction.id,
              senderId: playerId,
              senderName,
              text: QUICK_REACTION_LABELS[msg.reactionId],
              timestamp: Date.now(),
              reactionId: msg.reactionId,
            };
            pushChatMessage(bragChat);
            triggerReaction(reaction);
            for (const peer of admission.listApproved()) {
              p2pRef.current?.sendToPeer(peer.peerId, {
                type: 'CHAT_BROADCAST',
                message: bragChat,
              });
              p2pRef.current?.sendToPeer(peer.peerId, {
                type: 'REACTION_BROADCAST',
                reaction,
              });
            }
            return;
          }

          if (msg.type === 'VOICE_SEND') {
            const playerId = admission.getAuthorizedPlayerId(peerId);
            if (!playerId || !canonicalRef.current) return;
            const sender = canonicalRef.current.players.find((p) => p.id === playerId);
            const voiceMsg: ChatMessage = {
              id: generateClientId().slice(0, 12),
              senderId: playerId,
              senderName: sender?.name ?? 'Player',
              text: '🎙️ Voice brag',
              timestamp: Date.now(),
              audioDataUrl: msg.audioDataUrl,
              durationMs: msg.durationMs,
            };
            pushChatMessage(voiceMsg);
            for (const peer of admission.listApproved()) {
              p2pRef.current?.sendToPeer(peer.peerId, {
                type: 'CHAT_BROADCAST',
                message: voiceMsg,
              });
            }
            return;
          }

          if (msg.type === 'ROOM_NAME_SEND') {
            const playerId = admission.getAuthorizedPlayerId(peerId);
            if (!playerId) return;
            const clean = msg.roomName.trim();
            roomCredsRef.current.name = clean;
            setRoomName(clean);
            if (roomCredsRef.current.code) {
              setSavedRooms(persistRenameSavedRoom(roomCredsRef.current.code, clean));
            }
            for (const peer of admission.listApproved()) {
              p2pRef.current?.sendToPeer(peer.peerId, {
                type: 'ROOM_NAME_BROADCAST',
                roomName: clean,
              });
            }
            return;
          }

          if (msg.type === 'START_GAME_REQUEST') {
            const playerId = admission.getAuthorizedPlayerId(peerId);
            if (!playerId || !canonicalRef.current) return;
            const connectedHumans = canonicalRef.current.players.filter(
              (p) => !p.isBot && p.connected,
            );
            if (connectedHumans.length < 2) {
              p2pRef.current?.sendToPeer(peerId, {
                type: 'ERROR_NOTICE',
                message: "En attente d'au moins un autre joueur…",
              });
              return;
            }
            const res = startRound(canonicalRef.current);
            if (!res.ok) {
              p2pRef.current?.sendToPeer(peerId, {
                type: 'ERROR_NOTICE',
                message: res.error,
              });
              return;
            }
            broadcastHostState(res.state);
            return;
          }

          if (msg.type === 'GAME_SWITCH_REQUEST') {
            const playerId = admission.getAuthorizedPlayerId(peerId);
            if (!playerId || !canonicalRef.current) return;
            const connectedHumans = canonicalRef.current.players.filter(
              (p) => !p.isBot && p.connected,
            );
            if (msg.gameType !== 'skyjo' && connectedHumans.length < 2) {
              p2pRef.current?.sendToPeer(peerId, {
                type: 'ERROR_NOTICE',
                message: "En attente d'au moins un autre joueur…",
              });
              return;
            }
            const code = roomCredsRef.current.code;
            if (code && canonicalRef.current.phase !== 'LOBBY' && canonicalRef.current.phase !== 'GAME_END') {
              setRoomSavedGames(
                saveRoomGameSnapshot(code, 'skyjo', canonicalRef.current, canonicalRef.current.roundNumber),
              );
            }
            if (msg.gameType === 'skyjo' && code) {
              const savedSkyjo = loadRoomGameSnapshot<GameState>(code, 'skyjo');
              if (savedSkyjo) {
                broadcastHostState(savedSkyjo);
              }
            }
            setActiveGame(msg.gameType);
            if (code) {
              setRoomActiveGame(code, msg.gameType);
              setRoomSavedGames(listSavedGameTypesForRoom(code));
            }
            for (const peer of admission.listApproved()) {
              p2pRef.current?.sendToPeer(peer.peerId, {
                type: 'GAME_SWITCH_BROADCAST',
                gameType: msg.gameType,
              });
            }
            if (msg.gameType === 'rami') {
              const roomPlayers = canonicalRef.current.players.filter((p) => !p.isBot);
              let nextRami = code
                ? loadRoomGameSnapshot<RamiGameState>(code, 'rami')
                : null;
              if (!nextRami || nextRami.players.length !== roomPlayers.length) {
                nextRami = createRamiGame(
                  roomPlayers.map((p) => ({ id: p.id, name: p.name, isBot: false })),
                  DEFAULT_RAMI_CONFIG,
                );
              }
              broadcastRamiState(nextRami);
            }
            return;
          }
        },
      });

      if (sessionEpochRef.current !== myEpoch) {
        handle.leave();
        return;
      }
      p2pRef.current = handle;
      setStatus('connected');
      if (!handle.isConnected()) {
        showToast('Reconnecting to relay brokers…');
      }
    },
    [attachPeerAudio, broadcastHostState, disconnect, pushChatMessage, removePeerAudio, showToast, triggerReaction],
  );

  const joinOnlineRoom = useCallback(
    async (guestName: string, code: string, pass: string, initialRoomName?: string) => {
      disconnect();
      const myEpoch = sessionEpochRef.current;
      const normalizedCode = code.trim().toUpperCase();
      const normalizedPass = pass.trim();
      const cleanInitialName = initialRoomName?.trim() || '';
      selfNameRef.current = guestName;
      try {
        window.localStorage.setItem('skyjojo-hub-name', guestName);
      } catch {
        // Ignore storage errors
      }
      roomCredsRef.current = { code: normalizedCode, pass: normalizedPass, name: cleanInitialName };
      setRoomCode(normalizedCode);
      setPassphrase(normalizedPass);
      setRoomName(cleanInitialName);
      setMode('online-guest');
      setStatus('connecting');
      setStatusMessage(null);

      let activeHandle: P2PRoomHandle | null = null;
      let handshakeResolved = false;
      let pinnedHostPeerId: string | null = null;

      const clearRetry = () => {
        if (joinRetryTimerRef.current !== null) {
          window.clearInterval(joinRetryTimerRef.current);
          joinRetryTimerRef.current = null;
        }
      };

      const sendJoin = (handle: P2PRoomHandle, targetPeerId?: string) => {
        handle.sendToHost(
          {
            type: 'JOIN_REQUEST',
            displayName: guestName,
            clientId: clientIdRef.current,
          },
          targetPeerId,
        );
      };

      const handle = await connectP2PRoom(normalizedCode, normalizedPass, {
        onPeerStream: (peerId, stream) => {
          if (sessionEpochRef.current !== myEpoch) return;
          attachPeerAudio(peerId, stream);
        },
        onPeerLeave: (peerId) => {
          if (sessionEpochRef.current !== myEpoch) return;
          removePeerAudio(peerId);
        },
        onPeerJoin: (peerId) => {
          if (sessionEpochRef.current !== myEpoch) return;
          const target = activeHandle ?? p2pRef.current;
          if (target && !handshakeResolved) {
            // Slight delay ensures the channel is open before sending JOIN_REQUEST
            const tid = window.setTimeout(() => {
              if (!handshakeResolved && sessionEpochRef.current === myEpoch) {
                sendJoin(target, peerId);
              }
            }, 180);
            pendingJoinTimeoutsRef.current.push(tid);
          }
        },
        onHostMessage: (peerId, msg) => {
          if (sessionEpochRef.current !== myEpoch) return;
          if (pinnedHostPeerId && peerId !== pinnedHostPeerId) return;
          switch (msg.type) {
            case 'JOIN_PENDING':
              pinnedHostPeerId = peerId;
              handshakeResolved = true;
              clearRetry();
              if (msg.roomName) {
                roomCredsRef.current.name = msg.roomName;
                setRoomName(msg.roomName);
              }
              setStatus('waiting-approval');
              setStatusMessage(msg.hostName);
              break;
            case 'JOIN_APPROVED':
              pinnedHostPeerId = peerId;
              handshakeResolved = true;
              clearRetry();
              if (msg.roomName) {
                roomCredsRef.current.name = msg.roomName;
                setRoomName(msg.roomName);
              }
              selfIdRef.current = msg.playerId;
              setSelfPlayerId(msg.playerId);
              setRoomLocked(msg.roomLocked);
              setStatus('connected');
              setStatusMessage(null);
              break;
            case 'JOIN_REJECTED':
              handshakeResolved = true;
              clearRetry();
              stopLocalAudio();
              for (const audio of peerAudioElementsRef.current.values()) {
                audio.srcObject = null;
              }
              peerAudioElementsRef.current.clear();
              setStatus('rejected');
              setStatusMessage(msg.reason);
              p2pRef.current?.leave();
              p2pRef.current = null;
              break;
            case 'KICKED':
              handshakeResolved = true;
              clearRetry();
              stopLocalAudio();
              for (const audio of peerAudioElementsRef.current.values()) {
                audio.srcObject = null;
              }
              peerAudioElementsRef.current.clear();
              setStatus('kicked');
              setStatusMessage(msg.reason);
              p2pRef.current?.leave();
              p2pRef.current = null;
              break;
            case 'STATE_SYNC':
              setView(msg.view);
              setSavedRooms(
                upsertSavedRoom({
                  roomCode: normalizedCode,
                  passphrase: normalizedPass,
                  roomName: roomCredsRef.current.name || undefined,
                  role: 'guest',
                  selfName: guestName,
                  memberNames: msg.view.players.map((p) => p.name),
                }),
              );
              break;
            case 'CHAT_BROADCAST':
              pushChatMessage(msg.message);
              break;
            case 'REACTION_BROADCAST':
              triggerReaction(msg.reaction);
              break;
            case 'ROOM_NAME_BROADCAST':
              roomCredsRef.current.name = msg.roomName;
              setRoomName(msg.roomName);
              setSavedRooms(persistRenameSavedRoom(normalizedCode, msg.roomName));
              break;
            case 'GAME_SWITCH_BROADCAST':
              setActiveGame(msg.gameType);
              setRoomActiveGame(normalizedCode, msg.gameType);
              break;
            case 'RAMI_STATE_SYNC':
              setRamiState(msg.state);
              break;
            case 'ERROR_NOTICE':
              showToast(msg.message);
              break;
          }
        },
      });

      if (sessionEpochRef.current !== myEpoch) {
        handle.leave();
        return;
      }
      activeHandle = handle;
      p2pRef.current = handle;
      sendJoin(handle);

      // Periodic handshake retry while connecting so late-opening WebRTC channels always connect
      joinRetryTimerRef.current = window.setInterval(() => {
        if (handshakeResolved || !p2pRef.current || sessionEpochRef.current !== myEpoch) {
          clearRetry();
          return;
        }
        if (p2pRef.current.getPeerCount() > 0) {
          sendJoin(p2pRef.current);
        }
      }, 2200);
    },
    [attachPeerAudio, disconnect, pushChatMessage, removePeerAudio, showToast, triggerReaction],
  );

  const approvePendingPeer = useCallback(
    (peerId: string) => {
      if (!canonicalRef.current) return;
      if (canonicalRef.current.phase !== 'LOBBY') {
        admissionRef.current.rejectPeer(peerId);
        setPendingPeers(admissionRef.current.listPending());
        p2pRef.current?.sendToPeer(peerId, {
          type: 'JOIN_REJECTED',
          reason: 'A match is already in progress.',
        });
        return;
      }
      const approved = admissionRef.current.approvePeer(
        peerId,
        canonicalRef.current.players.length,
      );
      setPendingPeers(admissionRef.current.listPending());
      if (!approved) {
        p2pRef.current?.sendToPeer(peerId, {
          type: 'JOIN_REJECTED',
          reason: 'Room is full (max 8 players).',
        });
        return;
      }

      const exists = canonicalRef.current.players.some(
        (p) => p.id === approved.playerId,
      );
      const nextState: GameState = exists
        ? {
            ...canonicalRef.current,
            players: canonicalRef.current.players.map((p) =>
              p.id === approved.playerId ? { ...p, connected: true } : p,
            ),
          }
        : {
            ...canonicalRef.current,
            players: [
              ...canonicalRef.current.players,
              {
                id: approved.playerId,
                name: approved.displayName,
                isHost: false,
                grid: [],
                frozenColumns: [],
                roundScores: [],
                totalScore: 0,
                initialFlipsDone: 0,
                connected: true,
              },
            ],
            lastEvent: `${approved.displayName} joined the table!`,
          };

      p2pRef.current?.sendToPeer(peerId, {
        type: 'JOIN_APPROVED',
        playerId: approved.playerId,
        roomLocked: admissionRef.current.isLocked(),
        roomName: roomCredsRef.current.name || undefined,
      });
      if (roomCredsRef.current.code && roomCredsRef.current.pass) {
        setSavedRooms(
          upsertSavedRoom({
            roomCode: roomCredsRef.current.code,
            passphrase: roomCredsRef.current.pass,
            roomName: roomCredsRef.current.name || undefined,
            role: 'host',
            selfName: selfNameRef.current,
            memberNames: [approved.displayName],
            memberIds: approved.clientId
              ? [{ clientId: approved.clientId, displayName: approved.displayName }]
              : [],
          }),
        );
      }
      broadcastHostState(nextState);
    },
    [broadcastHostState],
  );

  const rejectPendingPeer = useCallback((peerId: string) => {
    admissionRef.current.rejectPeer(peerId);
    setPendingPeers(admissionRef.current.listPending());
    p2pRef.current?.sendToPeer(peerId, {
      type: 'JOIN_REJECTED',
      reason: 'The host declined your join request.',
    });
  }, []);

  const kickPlayer = useCallback(
    (playerId: string) => {
      const targetPeer = admissionRef.current
        .listApproved()
        .find((p) => p.playerId === playerId);
      if (targetPeer) {
        admissionRef.current.kickPeer(targetPeer.peerId);
        removePeerAudio(targetPeer.peerId);
        p2pRef.current?.sendToPeer(targetPeer.peerId, {
          type: 'KICKED',
          reason: 'You were removed from the room by the host.',
        });
      }
      if (!canonicalRef.current) return;
      const state = canonicalRef.current;
      const removedIdx = state.players.findIndex((p) => p.id === playerId);
      if (removedIdx < 0) return;
      const removedPlayer = state.players[removedIdx];
      if (removedPlayer && roomCredsRef.current.code) {
        setSavedRooms(
          removeMemberFromSavedRoom(roomCredsRef.current.code, removedPlayer.name),
        );
      }

      const remainingPlayers = state.players.filter((p) => p.id !== playerId);
      let nextCurrentIdx = state.currentPlayerIndex;
      if (remainingPlayers.length === 0) {
        nextCurrentIdx = 0;
      } else if (removedIdx < state.currentPlayerIndex) {
        nextCurrentIdx = state.currentPlayerIndex - 1;
      } else if (state.currentPlayerIndex >= remainingPlayers.length) {
        nextCurrentIdx = 0;
      }

      const nextEndingId =
        state.endingPlayerId === playerId ? null : state.endingPlayerId;
      const nextFinalTurns = state.finalTurnsTaken.filter((id) => id !== playerId);

      const nextState: GameState = {
        ...state,
        players: remainingPlayers,
        currentPlayerIndex: nextCurrentIdx,
        endingPlayerId: nextEndingId,
        finalTurnsTaken: nextFinalTurns,
        lastEvent: 'A player was removed by the host.',
      };
      broadcastHostState(nextState);
    },
    [broadcastHostState, removePeerAudio],
  );

  const toggleRoomLock = useCallback(() => {
    const next = !admissionRef.current.isLocked();
    admissionRef.current.setLocked(next);
    setRoomLocked(next);
  }, []);

  const updateRules = useCallback(
    (patch: Partial<RuleConfig>) => {
      if (!canonicalRef.current) return;
      const nextState: GameState = {
        ...canonicalRef.current,
        rules: { ...canonicalRef.current.rules, ...patch },
      };
      if (mode === 'local') {
        canonicalRef.current = nextState;
        const viewer = localActiveViewerId ?? nextState.players[0]?.id ?? '';
        setView(sanitizeStateForPlayer(nextState, viewer));
      } else {
        broadcastHostState(nextState);
      }
    },
    [broadcastHostState, localActiveViewerId, mode],
  );

  const startLocalGame = useCallback(
    (playerNames: string[], rules: RuleConfig = DEFAULT_RULES) => {
      disconnect();
      const seeds = playerNames.map((name, idx) => ({
        id: `local-${idx + 1}`,
        name: name.trim() || `Player ${idx + 1}`,
        isHost: idx === 0,
        isBot: false,
      }));
      const lobby = createLobbyGameState(seeds, rules);
      const started = startRound(lobby);
      if (!started.ok) {
        showToast(started.error);
        return;
      }
      const firstId = started.state.players[0]?.id ?? 'local-1';
      selfIdRef.current = firstId;
      canonicalRef.current = started.state;
      setSelfPlayerId(firstId);
      setLocalActiveViewerId(firstId);
      setMode('local');
      setStatus('connected');
      setShowPassCurtain(false);
      setView(sanitizeStateForPlayer(started.state, firstId));
      persistIfActive(started.state, 'local');
    },
    [disconnect, persistIfActive, showToast],
  );

  const startSoloVsBots = useCallback(
    (playerName: string, botCount: number, rules: RuleConfig = DEFAULT_RULES) => {
      disconnect();
      const botNames = ['Nova Bot', 'Atlas Bot', 'Luna Bot', 'Orion Bot', 'Echo Bot'];
      const seeds = [
        { id: 'human-1', name: playerName.trim() || 'Player 1', isHost: true, isBot: false },
        ...Array.from({ length: Math.min(5, Math.max(1, botCount)) }, (_, idx) => ({
          id: `bot-${idx + 1}`,
          name: botNames[idx] ?? `Bot ${idx + 1}`,
          isHost: false,
          isBot: true,
        })),
      ];
      const lobby = createLobbyGameState(seeds, rules);
      const started = startRound(lobby);
      if (!started.ok) {
        showToast(started.error);
        return;
      }
      selfIdRef.current = 'human-1';
      canonicalRef.current = started.state;
      setSelfPlayerId('human-1');
      setLocalActiveViewerId('human-1');
      setMode('local');
      setStatus('connected');
      setShowPassCurtain(false);
      setView(sanitizeStateForPlayer(started.state, 'human-1'));
      persistIfActive(started.state, 'local');
    },
    [disconnect, persistIfActive, showToast],
  );

  const getMissingRoomMembers = useCallback((state: GameState | null): string[] => {
    if (!state) return [];
    const code = roomCredsRef.current.code;
    const saved = code ? loadSavedRooms().find((r) => r.roomCode === code) : undefined;
    const connectedNames = new Set(
      state.players
        .filter((p) => !p.isBot && p.connected)
        .map((p) => p.name.trim().toLowerCase()),
    );
    const missing: string[] = [];
    for (const p of state.players) {
      if (!p.isBot && !p.isHost && !p.connected) {
        missing.push(p.name);
      }
    }
    if (saved) {
      const hostNameLower = selfNameRef.current.trim().toLowerCase();
      for (const memberName of saved.memberNames) {
        const key = memberName.trim().toLowerCase();
        if (key && key !== hostNameLower && !connectedNames.has(key)) {
          if (!missing.some((m) => m.trim().toLowerCase() === key)) {
            missing.push(memberName);
          }
        }
      }
    }
    return missing;
  }, []);

  const canLaunchRoomGame = useCallback(
    (state: GameState | null): boolean => {
      if (!state) return false;
      const connectedHumans = state.players.filter((p) => !p.isBot && p.connected);
      if (connectedHumans.length < 2) {
        const missing = getMissingRoomMembers(state);
        showToast(
          missing.length > 0
            ? `En attente d'au moins un autre joueur (${missing.join(', ')})…`
            : "En attente d'au moins un autre joueur…",
        );
        return false;
      }
      return true;
    },
    [getMissingRoomMembers, showToast],
  );

  const addBotToLobby = useCallback(() => {
    // Bots are strictly disabled inside online rooms.
    if (mode !== 'local') return;
  }, [mode]);

  const startOnlineGame = useCallback(() => {
    if (mode === 'online-guest') {
      p2pRef.current?.sendToHost({ type: 'START_GAME_REQUEST' });
      return;
    }
    if (!canonicalRef.current) return;
    if (mode === 'online-host' && !canLaunchRoomGame(canonicalRef.current)) return;
    const res = startRound(canonicalRef.current);
    if (!res.ok) {
      showToast(res.error);
      return;
    }
    broadcastHostState(res.state);
  }, [broadcastHostState, canLaunchRoomGame, mode, showToast]);

  const sendIntent = useCallback(
    (intent: PlayerIntent) => {
      if (mode === 'online-guest') {
        p2pRef.current?.sendToHost({ type: 'PLAYER_INTENT', intent });
        return;
      }

      if (!canonicalRef.current) return;

      if (mode === 'online-host') {
        const res = applyIntent(canonicalRef.current, selfIdRef.current, intent);
        if (!res.ok) {
          showToast(res.error);
          return;
        }
        broadcastHostState(res.state);
        return;
      }

      if (mode === 'local') {
        const actorId =
          intent.type === 'START_NEXT_ROUND' || intent.type === 'REMATCH'
            ? (canonicalRef.current.players.find((p) => p.isHost)?.id ?? '')
            : (localActiveViewerId ?? canonicalRef.current.players[0]?.id ?? '');

        const res = applyIntent(canonicalRef.current, actorId, intent);
        if (!res.ok) {
          showToast(res.error);
          return;
        }

        const nextState = res.state;
        canonicalRef.current = nextState;

        const humanPlayers = nextState.players.filter((p) => !p.isBot);
        const isSoloVsBots = humanPlayers.length === 1;

        let nextViewerId = actorId;
        if (isSoloVsBots) {
          nextViewerId = humanPlayers[0]?.id ?? actorId;
        } else if (nextState.phase === 'INITIAL_FLIP') {
          const reqFlips = getInitialFlipsRequired(nextState.rules);
          const nextUnfinished = nextState.players.find(
            (p) => !p.isBot && p.initialFlipsDone < reqFlips,
          );
          if (nextUnfinished) {
            nextViewerId = nextUnfinished.id;
          }
        } else if (nextState.phase === 'PLAYING') {
          const activeP = nextState.players[nextState.currentPlayerIndex];
          if (activeP && !activeP.isBot) {
            nextViewerId = activeP.id;
          }
        }

        if (
          !isSoloVsBots &&
          nextViewerId !== actorId &&
          nextState.phase !== 'ROUND_END' &&
          nextState.phase !== 'GAME_END'
        ) {
          setShowPassCurtain(true);
        }
        setLocalActiveViewerId(nextViewerId);
        setSelfPlayerId(nextViewerId);
        selfIdRef.current = nextViewerId;
        setView(sanitizeStateForPlayer(nextState, nextViewerId));
        persistIfActive(nextState, 'local');
      }
    },
    [broadcastHostState, localActiveViewerId, mode, persistIfActive, showToast],
  );

  const dismissPassCurtain = useCallback(() => {
    setShowPassCurtain(false);
  }, []);

  // Automatic local heuristic AI Bot runner (zero APIs, zero tokens)
  useEffect(() => {
    if (mode !== 'local' && mode !== 'online-host') return;
    const state = canonicalRef.current;
    if (!state) return;

    let botId: string | null = null;
    if (state.phase === 'INITIAL_FLIP') {
      const reqFlips = getInitialFlipsRequired(state.rules);
      const pendingBot = state.players.find((p) => p.isBot && p.initialFlipsDone < reqFlips);
      botId = pendingBot?.id ?? null;
    } else if (state.phase === 'PLAYING') {
      const active = state.players[state.currentPlayerIndex];
      if (active?.isBot) {
        botId = active.id;
      }
    }

    if (!botId) return;

    const timer = window.setTimeout(() => {
      const latest = canonicalRef.current;
      if (!latest || !botId) return;
      const botIntent = computeBotIntent(latest, botId);
      if (!botIntent) return;
      const res = applyIntent(latest, botId, botIntent);
      if (!res.ok) return;

      if (mode === 'online-host') {
        broadcastHostState(res.state);
      } else {
        canonicalRef.current = res.state;
        const viewer = selfIdRef.current || res.state.players[0]?.id || '';
        setView(sanitizeStateForPlayer(res.state, viewer));
        persistIfActive(res.state, 'local');
      }
    }, 520);

    return () => window.clearTimeout(timer);
  }, [broadcastHostState, mode, persistIfActive, view]);

  // Automatic Turn Timer fallback (auto-plays if optional timer hits 0s so AFK players never stall a room)
  useEffect(() => {
    if (mode !== 'local' && mode !== 'online-host') return;
    const state = canonicalRef.current;
    if (!state || state.phase !== 'PLAYING' || state.rules.turnTimerSeconds === 0) return;

    const active = state.players[state.currentPlayerIndex];
    if (!active || active.isBot) return;

    const remainingMs = Math.max(
      250,
      state.turnStartedAt + state.rules.turnTimerSeconds * 1000 - Date.now(),
    );

    const timer = window.setTimeout(() => {
      const latest = canonicalRef.current;
      if (!latest || latest.phase !== 'PLAYING') return;
      const current = latest.players[latest.currentPlayerIndex];
      if (!current || current.id !== active.id) return;

      const fallbackIntent = computeBotIntent(latest, current.id);
      if (!fallbackIntent) return;
      const res = applyIntent(latest, current.id, fallbackIntent);
      if (!res.ok) return;

      if (mode === 'online-host') {
        broadcastHostState(res.state);
      } else {
        canonicalRef.current = res.state;
        const humanPlayers = res.state.players.filter((p) => !p.isBot);
        const isSoloVsBots = humanPlayers.length === 1;
        let nextViewerId = selfIdRef.current || res.state.players[0]?.id || '';
        if (isSoloVsBots) {
          nextViewerId = humanPlayers[0]?.id ?? nextViewerId;
        } else if (res.state.phase === 'PLAYING') {
          const activeP = res.state.players[res.state.currentPlayerIndex];
          if (activeP && !activeP.isBot) {
            nextViewerId = activeP.id;
          }
        }
        if (
          !isSoloVsBots &&
          nextViewerId !== selfIdRef.current &&
          res.state.phase !== 'ROUND_END' &&
          res.state.phase !== 'GAME_END'
        ) {
          setShowPassCurtain(true);
        }
        selfIdRef.current = nextViewerId;
        setLocalActiveViewerId(nextViewerId);
        setSelfPlayerId(nextViewerId);
        setView(sanitizeStateForPlayer(res.state, nextViewerId));
        persistIfActive(res.state, 'local');
      }
    }, remainingMs);

    return () => window.clearTimeout(timer);
  }, [broadcastHostState, mode, persistIfActive, view]);

  const sendChatMessage = useCallback(
    (rawText: string) => {
      const parsed = ChatTextSchema.safeParse(rawText);
      if (!parsed.success) return;

      if (mode === 'online-guest') {
        p2pRef.current?.sendToHost({ type: 'CHAT_SEND', text: parsed.data });
        return;
      }

      const senderId = selfIdRef.current || 'host';
      const senderName =
        canonicalRef.current?.players.find((p) => p.id === senderId)?.name ??
        selfNameRef.current;

      const chatMsg: ChatMessage = {
        id: generateClientId().slice(0, 12),
        senderId,
        senderName,
        text: parsed.data,
        timestamp: Date.now(),
      };
      pushChatMessage(chatMsg);

      if (mode === 'online-host') {
        for (const peer of admissionRef.current.listApproved()) {
          p2pRef.current?.sendToPeer(peer.peerId, {
            type: 'CHAT_BROADCAST',
            message: chatMsg,
          });
        }
      }
    },
    [mode, pushChatMessage],
  );

  const sendReaction = useCallback(
    (reactionId: ReactionId) => {
      if (mode === 'online-guest') {
        p2pRef.current?.sendToHost({ type: 'REACTION_SEND', reactionId });
        return;
      }

      const senderId = selfIdRef.current || 'host';
      const senderName =
        canonicalRef.current?.players.find((p) => p.id === senderId)?.name ??
        selfNameRef.current;

      const reaction: ReactionBroadcast = {
        id: generateClientId().slice(0, 12),
        senderId,
        senderName,
        reactionId,
      };
      const bragChat: ChatMessage = {
        id: reaction.id,
        senderId,
        senderName,
        text: QUICK_REACTION_LABELS[reactionId],
        timestamp: Date.now(),
        reactionId,
      };
      pushChatMessage(bragChat);
      triggerReaction(reaction);

      if (mode === 'online-host') {
        for (const peer of admissionRef.current.listApproved()) {
          p2pRef.current?.sendToPeer(peer.peerId, {
            type: 'CHAT_BROADCAST',
            message: bragChat,
          });
          p2pRef.current?.sendToPeer(peer.peerId, {
            type: 'REACTION_BROADCAST',
            reaction,
          });
        }
      }
    },
    [mode, pushChatMessage, triggerReaction],
  );

  const sendVoiceMessage = useCallback(
    (audioDataUrl: string, durationMs: number) => {
      const valid = VoiceDataUrlSchema.safeParse(audioDataUrl);
      if (!valid.success) return;
      const clampedDuration = Math.min(8000, Math.max(200, Math.round(durationMs)));

      if (mode === 'online-guest') {
        p2pRef.current?.sendToHost({
          type: 'VOICE_SEND',
          audioDataUrl: valid.data,
          durationMs: clampedDuration,
        });
        return;
      }

      const senderId = selfIdRef.current || 'host';
      const senderName =
        canonicalRef.current?.players.find((p) => p.id === senderId)?.name ??
        selfNameRef.current;

      const voiceMsg: ChatMessage = {
        id: generateClientId().slice(0, 12),
        senderId,
        senderName,
        text: '🎙️ Voice brag',
        timestamp: Date.now(),
        audioDataUrl: valid.data,
        durationMs: clampedDuration,
      };
      pushChatMessage(voiceMsg);

      if (mode === 'online-host') {
        for (const peer of admissionRef.current.listApproved()) {
          p2pRef.current?.sendToPeer(peer.peerId, {
            type: 'CHAT_BROADCAST',
            message: voiceMsg,
          });
        }
      }
    },
    [mode, pushChatMessage],
  );

  const toggleTicker = useCallback(() => {
    setTickerEnabled((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('skyjojo-ticker-open', next ? '1' : '0');
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, []);

  const markClipPlaying = useCallback((msg: ChatMessage) => {
    setPlayingClipId(msg.id);
    window.setTimeout(() => {
      setPlayingClipId((prev) => (prev === msg.id ? null : prev));
    }, Math.max(1200, msg.durationMs ?? 1800));
  }, []);

  const toggleVoice = useCallback(async () => {
    if (voiceEnabled) {
      stopLocalAudio();
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      showToast('Microphone is not supported on this browser.');
      return;
    }
    try {
      const myEpoch = sessionEpochRef.current;
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
        video: false,
      });
      if (sessionEpochRef.current !== myEpoch || !p2pRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      localAudioStreamRef.current = stream;
      p2pRef.current.addAudioStream(stream);
      setVoiceEnabled(true);
    } catch {
      showToast('Microphone permission denied.');
    }
  }, [showToast, stopLocalAudio, voiceEnabled]);

  const deleteSavedMatch = useCallback(() => {
    clearSavedMatch();
    setSavedMatch(null);
  }, []);

  const deleteSavedRoom = useCallback((code: string) => {
    setSavedRooms(removeSavedRoom(code));
  }, []);

  const renameSavedRoom = useCallback(
    (code: string, newName: string) => {
      const parsed = RoomNameSchema.safeParse(newName);
      if (!parsed.success) return;
      const clean = parsed.data;
      const targetCode = (code || roomCredsRef.current.code).trim().toUpperCase();

      if (targetCode) {
        setSavedRooms(persistRenameSavedRoom(targetCode, clean));
      }

      // If renaming the currently active room (at ANY step: Lobby, In-Game, Settings, Summary), sync live!
      if (!code || targetCode === roomCredsRef.current.code) {
        roomCredsRef.current.name = clean;
        setRoomName(clean);
        if (mode === 'online-host') {
          for (const peer of admissionRef.current.listApproved()) {
            p2pRef.current?.sendToPeer(peer.peerId, {
              type: 'ROOM_NAME_BROADCAST',
              roomName: clean,
            });
          }
        } else if (mode === 'online-guest') {
          p2pRef.current?.sendToHost({
            type: 'ROOM_NAME_SEND',
            roomName: clean,
          });
        }
      }
    },
    [mode],
  );

  const reopenSavedRoom = useCallback(
    async (room: SavedRoom, customName?: string) => {
      const displayName = (customName?.trim() || room.selfName || 'Player').slice(0, 20);
      setIncomingPing(null);
      if (room.role === 'host') {
        await createOnlineRoom(
          displayName,
          room.roomCode,
          room.passphrase,
          DEFAULT_RULES,
          room.roomName,
        );
        void sendRoomWakePing(room.roomCode, room.passphrase, displayName, room.roomName);
      } else {
        await joinOnlineRoom(displayName, room.roomCode, room.passphrase, room.roomName);
      }
    },
    [createOnlineRoom, joinOnlineRoom],
  );

  const notifyRoomFriends = useCallback(
    async (
      targetCode: string,
      targetPass: string,
      senderName?: string,
      targetRoomName?: string,
    ) => {
      const who = (senderName?.trim() || selfNameRef.current || 'Host').slice(0, 20);
      const label = targetRoomName?.trim() || roomCredsRef.current.name || undefined;
      await sendRoomWakePing(targetCode, targetPass, who, label);
    },
    [],
  );

  const dismissIncomingPing = useCallback(() => {
    setIncomingPing(null);
  }, []);

  const switchRoomGame = useCallback(
    (nextGame: RoomGameType) => {
      if (mode === 'online-guest') {
        p2pRef.current?.sendToHost({ type: 'GAME_SWITCH_REQUEST', gameType: nextGame });
        return;
      }
      if (mode === 'online-host' && nextGame !== 'skyjo' && !canLaunchRoomGame(canonicalRef.current)) {
        return;
      }
      const code = roomCredsRef.current.code;
      if (code && canonicalRef.current && canonicalRef.current.phase !== 'LOBBY' && canonicalRef.current.phase !== 'GAME_END') {
        setRoomSavedGames(
          saveRoomGameSnapshot(code, 'skyjo', canonicalRef.current, canonicalRef.current.roundNumber),
        );
      }
      if (nextGame === 'skyjo' && code && mode === 'online-host') {
        const savedSkyjo = loadRoomGameSnapshot<GameState>(code, 'skyjo');
        if (savedSkyjo) {
          broadcastHostState(savedSkyjo);
        }
      }
      setActiveGame(nextGame);
      if (code) {
        setRoomActiveGame(code, nextGame);
        setRoomSavedGames(listSavedGameTypesForRoom(code));
      }
      if (mode === 'online-host') {
        for (const peer of admissionRef.current.listApproved()) {
          p2pRef.current?.sendToPeer(peer.peerId, {
            type: 'GAME_SWITCH_BROADCAST',
            gameType: nextGame,
          });
        }
        if (nextGame === 'rami') {
          const roomPlayers = (canonicalRef.current?.players ?? []).filter((p) => !p.isBot);
          let nextRami = code
            ? loadRoomGameSnapshot<RamiGameState>(code, 'rami')
            : null;
          if (!nextRami || nextRami.players.length !== roomPlayers.length) {
            const seeds = roomPlayers.map((p) => ({
              id: p.id,
              name: p.name,
              isBot: false,
            }));
            nextRami = createRamiGame(seeds, DEFAULT_RAMI_CONFIG);
          }
          broadcastRamiState(nextRami);
        }
      }
    },
    [broadcastHostState, broadcastRamiState, canLaunchRoomGame, mode],
  );

  const sendRamiIntent = useCallback(
    (intent: RamiIntent) => {
      if (mode === 'online-guest') {
        p2pRef.current?.sendToHost({ type: 'RAMI_INTENT', intent });
        return;
      }
      if (!ramiCanonicalRef.current) return;
      const res = applyRamiIntent(
        ramiCanonicalRef.current,
        selfIdRef.current,
        intent,
      );
      if (!res.ok) {
        showToast(res.error);
        return;
      }
      broadcastRamiState(res.state);
    },
    [broadcastRamiState, mode, showToast],
  );

  const refreshRoomSavedGames = useCallback(() => {
    const code = roomCredsRef.current.code;
    if (code) {
      setRoomSavedGames(listSavedGameTypesForRoom(code));
    }
  }, []);

  const resetRoomGame = useCallback(
    (gameType: RoomGameType) => {
      const code = roomCredsRef.current.code;
      if (code) {
        setRoomSavedGames(clearRoomGameSnapshot(code, gameType));
      }
      if (gameType === 'skyjo') {
        clearSavedMatch();
        setSavedMatch(null);
        if (mode === 'online-host' && canonicalRef.current) {
          const lobby = createLobbyGameState(
            canonicalRef.current.players.map((p) => ({
              id: p.id,
              name: p.name,
              isHost: p.isHost,
              isBot: Boolean(p.isBot),
            })),
            canonicalRef.current.rules,
          );
          broadcastHostState(lobby);
        }
        return;
      }
      if (gameType === 'rami') {
        ramiCanonicalRef.current = null;
        setRamiState(null);
        if (mode === 'online-host') {
          const roomPlayers = (canonicalRef.current?.players ?? []).filter((p) => !p.isBot);
          if (!canLaunchRoomGame(canonicalRef.current)) return;
          const seeds = roomPlayers.map((p) => ({
            id: p.id,
            name: p.name,
            isBot: false,
          }));
          const fresh = createRamiGame(seeds, DEFAULT_RAMI_CONFIG);
          broadcastRamiState(fresh);
        }
      }
    },
    [broadcastHostState, broadcastRamiState, canLaunchRoomGame, mode],
  );

  // Listen for live encrypted Play-Again pings from Saved Rooms while on Home screen
  useEffect(() => {
    if (mode !== 'idle' || savedRooms.length === 0) return;
    return subscribeToSavedRoomPings(savedRooms, (ping, room) => {
      setIncomingPing({ ping, room });
      if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
        try {
          new Notification('Skyjojo', {
            body: `${ping.senderName} — Room ${ping.roomCode}`,
            icon: './icons/icon-192.png',
          });
        } catch {
          // Ignore browser notification restrictions
        }
      }
    });
  }, [mode, savedRooms]);

  const resumeSavedMatch = useCallback(async () => {
    const saved = loadSavedMatch();
    if (!saved) return;

    if (saved.mode === 'local') {
      disconnect();
      const restored = saved.gameState;
      const viewer =
        restored.phase === 'PLAYING'
          ? (restored.players[restored.currentPlayerIndex]?.id ?? saved.selfPlayerId)
          : saved.selfPlayerId;
      selfIdRef.current = viewer;
      canonicalRef.current = restored;
      setSelfPlayerId(viewer);
      setLocalActiveViewerId(viewer);
      setMode('local');
      setStatus('connected');
      setShowPassCurtain(false);
      setView(sanitizeStateForPlayer(restored, viewer));
      return;
    }

    // Resume online-host room with exact saved Room Code, Passphrase, and GameState
    await createOnlineRoom(saved.hostName, saved.roomCode, saved.passphrase);
    if (canonicalRef.current === null) return;
    const restoredOnline: GameState = {
      ...saved.gameState,
      players: saved.gameState.players.map((p) => ({
        ...p,
        connected: p.isHost,
      })),
    };
    const hostId = restoredOnline.players.find((p) => p.isHost)?.id ?? selfIdRef.current;
    selfIdRef.current = hostId;
    setSelfPlayerId(hostId);
    broadcastHostState(restoredOnline);
  }, [broadcastHostState, createOnlineRoom, disconnect]);

  const inviteUrl =
    roomCode && passphrase ? buildInviteUrl(roomCode, passphrase, roomName) : '';

  return {
    state: {
      mode,
      status,
      statusMessage,
      roomCode,
      passphrase,
      roomName,
      inviteUrl,
      selfPlayerId,
      isHost: mode === 'online-host' || mode === 'local',
      roomLocked,
      pendingPeers,
      view,
      localActiveViewerId,
      showPassCurtain,
      errorToast,
      chatMessages,
      activeReaction,
      playingClipId,
      tickerEnabled,
      voiceEnabled,
      savedMatch,
      savedRooms,
      activeGame,
      roomSavedGames,
      ramiState,
      missingPlayerNames: mode === 'online-host' ? getMissingRoomMembers(canonicalRef.current) : [],
      incomingPing,
    } satisfies GameSessionState,
    initialInvite,
    actions: {
      createOnlineRoom,
      joinOnlineRoom,
      startLocalGame,
      startSoloVsBots,
      addBotToLobby,
      startOnlineGame,
      resumeSavedMatch,
      deleteSavedMatch,
      reopenSavedRoom,
      renameSavedRoom,
      deleteSavedRoom,
      notifyRoomFriends,
      dismissIncomingPing,
      switchRoomGame,
      refreshRoomSavedGames,
      resetRoomGame,
      sendRamiIntent,
      approvePendingPeer,
      rejectPendingPeer,
      kickPlayer,
      toggleRoomLock,
      updateRules,
      sendIntent,
      sendChatMessage,
      sendReaction,
      sendVoiceMessage,
      toggleTicker,
      markClipPlaying,
      toggleVoice,
      dismissPassCurtain,
      disconnect,
    },
  };
}

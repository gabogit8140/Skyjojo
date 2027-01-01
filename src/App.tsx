import { AlertCircle, ArrowLeft, Loader2, ShieldAlert } from 'lucide-react';
import { useEffect, useState } from 'react';
import { BrandMark } from './components/common/BrandMark';
import { Flip7Table } from './components/flip7/Flip7Table';
import { GameTable } from './components/game/GameTable';
import { SafeViewport } from './components/layout/SafeViewport';
import { GameHub } from './components/lobby/GameHub';
import { HomeScreen } from './components/lobby/HomeScreen';
import { LobbyScreen } from './components/lobby/LobbyScreen';
import { RamiTable } from './components/rami/RamiTable';
import type { RamiConfig } from './engine/rami/types';
import { useGameSession } from './hooks/useGameSession';
import { LanguageProvider, useI18n } from './i18n/LanguageContext';
import { ThemeProvider } from './theme/ThemeContext';

function SkyjojoShell() {
  const { lang, t } = useI18n();
  const { state, initialInvite, actions } = useGameSession();
  const [selectedView, setSelectedView] = useState<'hub' | 'skyjo'>(() =>
    initialInvite ? 'skyjo' : 'hub',
  );
  const [skyjoTab, setSkyjoTab] = useState<'create' | 'join' | 'local'>(() =>
    initialInvite ? 'join' : 'create',
  );
  const [flip7Config, setFlip7Config] = useState<{
    playerNames: string[];
    vsBots: boolean;
    botCount: number;
  } | null>(null);
  const [ramiConfig, setRamiConfig] = useState<{
    playerNames: string[];
    vsBots: boolean;
    botCount: number;
    config: RamiConfig;
  } | null>(null);
  const [slowConnect, setSlowConnect] = useState(false);

  useEffect(() => {
    if (initialInvite) setSelectedView('skyjo');
  }, [initialInvite]);

  useEffect(() => {
    if (state.status !== 'connecting') {
      setSlowConnect(false);
      return;
    }
    const timer = window.setTimeout(() => setSlowConnect(true), 8000);
    return () => window.clearTimeout(timer);
  }, [state.status]);

  const renderContent = () => {
    if (ramiConfig) {
      return (
        <RamiTable
          playerNames={ramiConfig.playerNames}
          vsBots={ramiConfig.vsBots}
          botCount={ramiConfig.botCount}
          config={ramiConfig.config}
          onExit={() => setRamiConfig(null)}
        />
      );
    }

    if (flip7Config) {
      return (
        <Flip7Table
          playerNames={flip7Config.playerNames}
          vsBots={flip7Config.vsBots}
          botCount={flip7Config.botCount}
          onExit={() => setFlip7Config(null)}
        />
      );
    }

    if (state.mode === 'idle' && selectedView === 'hub') {
      return (
        <GameHub
          savedRooms={state.savedRooms}
          incomingPing={state.incomingPing}
          onSelectSkyjo={(tab = 'create') => {
            setSkyjoTab(tab);
            setSelectedView('skyjo');
          }}
          onReopenSavedRoom={(room) => void actions.reopenSavedRoom(room)}
          onStartFlip7={(playerNames, vsBots, botCount) =>
            setFlip7Config({ playerNames, vsBots, botCount })
          }
          onStartRami={(playerNames, vsBots, botCount, config) =>
            setRamiConfig({ playerNames, vsBots, botCount, config })
          }
        />
      );
    }

    if (state.mode === 'idle') {
      return (
        <div className="flex-1 min-h-0 flex flex-col">
          <div className="px-3 pt-2 shrink-0 flex items-center">
            <button
              type="button"
              onClick={() => setSelectedView('hub')}
              data-testid="btn-back-to-hub"
              className="min-h-[34px] px-2.5 rounded-xl bg-slate-900/85 border border-slate-700 text-xs font-bold text-slate-200 flex items-center gap-1"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              {lang === 'fr' ? 'Jeux' : 'Games'}
            </button>
          </div>
          <HomeScreen
          initialInvite={initialInvite}
          initialTab={skyjoTab}
          savedMatch={state.savedMatch}
          savedRooms={state.savedRooms}
          incomingPing={state.incomingPing}
          onCreateOnline={(hostName, rules, roomName) =>
            void actions.createOnlineRoom(hostName, undefined, undefined, rules, roomName)
          }
          onJoinOnline={(guestName, code, pass, roomName) =>
            void actions.joinOnlineRoom(guestName, code, pass, roomName)
          }
          onStartLocal={actions.startLocalGame}
          onStartSoloBots={actions.startSoloVsBots}
          onStartFlip7={(playerNames, vsBots, botCount) =>
            setFlip7Config({ playerNames, vsBots, botCount })
          }
          onResumeSaved={() => void actions.resumeSavedMatch()}
          onDeleteSaved={actions.deleteSavedMatch}
          onReopenSavedRoom={(room, displayName) =>
            void actions.reopenSavedRoom(room, displayName)
          }
          onRenameSavedRoom={actions.renameSavedRoom}
          onDeleteSavedRoom={actions.deleteSavedRoom}
          onNotifyRoom={actions.notifyRoomFriends}
          onDismissPing={actions.dismissIncomingPing}
        />
        </div>
      );
    }

    if (
      state.status === 'connecting' ||
      state.status === 'waiting-approval' ||
      state.status === 'rejected' ||
      state.status === 'kicked'
    ) {
      const isError = state.status === 'rejected' || state.status === 'kicked';
      return (
        <div className="flex-1 min-h-0 flex flex-col items-center justify-center p-6 text-center gap-4">
          <BrandMark size="md" />
          <div className="max-w-sm w-full p-5 rounded-2xl bg-slate-900/90 border border-slate-800 space-y-3">
            <div className="flex justify-center">
              {isError ? (
                <ShieldAlert className="w-10 h-10 text-rose-400" />
              ) : (
                <Loader2 className="w-10 h-10 text-emerald-400 animate-spin" />
              )}
            </div>
            <h2 className="text-base font-extrabold text-white">
              {state.status === 'waiting-approval'
                ? t.connecting.approvalTitle
                : isError
                  ? t.connecting.deniedTitle
                  : t.connecting.connectingTitle}
            </h2>
            {(state.roomCode || state.roomName) && (
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-950 border border-slate-700 text-[11px] font-bold text-emerald-300 max-w-full truncate">
                {state.roomName && <span className="truncate">{state.roomName}</span>}
                {state.roomCode && (
                  <span className="font-mono text-slate-400 shrink-0">{state.roomCode}</span>
                )}
              </div>
            )}
            <p className="text-xs text-slate-400">
              {state.status === 'waiting-approval' && state.statusMessage
                ? lang === 'fr'
                  ? `En attente de validation par ${state.statusMessage}...`
                  : `Waiting for ${state.statusMessage} to approve your entry...`
                : state.status === 'rejected'
                  ? lang === 'fr'
                    ? 'L’hôte a refusé votre demande d’accès.'
                    : (state.statusMessage ?? t.connecting.defaultMsg)
                  : state.status === 'kicked'
                    ? lang === 'fr'
                      ? 'Vous avez été retiré de la table par l’hôte.'
                      : (state.statusMessage ?? t.connecting.defaultMsg)
                    : t.connecting.defaultMsg}
            </p>
            {slowConnect && state.status === 'connecting' && (
              <p className="text-[11px] font-semibold text-amber-300 bg-amber-500/15 border border-amber-400/40 rounded-xl px-3 py-2">
                {lang === 'fr'
                  ? 'La connexion prend plus de temps que prévu. Vérifiez que l’hôte a bien ouvert le salon et que le code/clé est exact.'
                  : 'Taking longer than usual. Make sure the host has the room open and the room code/key is exact.'}
              </p>
            )}
            <button
              type="button"
              onClick={actions.disconnect}
              className="w-full min-h-[44px] rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-white"
            >
              {t.connecting.backHome}
            </button>
          </div>
        </div>
      );
    }

    if (!state.view) return null;

    // Room-scoped game switching: host can switch between Skyjojo, Flip 7, and Rami
    // while keeping each game's in-progress match saved per room!
    if (state.roomCode && state.activeGame === 'flip7') {
      const names = state.view.players.map((p) => p.name);
      return (
        <Flip7Table
          playerNames={names.length >= 2 ? names : [names[0] || 'Player 1']}
          vsBots={names.length < 2}
          botCount={3}
          roomCode={state.roomCode}
          isHost={state.isHost}
          savedGames={state.roomSavedGames}
          onSwitchGame={actions.switchRoomGame}
          onResetGame={() => actions.resetRoomGame('flip7')}
          onExit={() => actions.disconnect()}
        />
      );
    }

    if (state.roomCode && state.activeGame === 'rami') {
      const names = state.view.players.map((p) => p.name);
      return (
        <RamiTable
          playerNames={names.length >= 2 ? names : [names[0] || 'Player 1']}
          vsBots={names.length < 2}
          botCount={2}
          roomCode={state.roomCode}
          isHost={state.isHost}
          savedGames={state.roomSavedGames}
          externalState={state.ramiState}
          selfPlayerId={state.selfPlayerId}
          onSendIntent={actions.sendRamiIntent}
          onSwitchGame={actions.switchRoomGame}
          onResetGame={() => actions.resetRoomGame('rami')}
          onExit={() => actions.disconnect()}
        />
      );
    }

    if (state.view.phase === 'LOBBY') {
      return (
        <LobbyScreen
          roomCode={state.roomCode}
          passphrase={state.passphrase}
          roomName={state.roomName}
          inviteUrl={state.inviteUrl}
          isHost={state.isHost}
          roomLocked={state.roomLocked}
          activeGame={state.activeGame}
          savedGames={state.roomSavedGames}
          onSwitchGame={actions.switchRoomGame}
          pendingPeers={state.pendingPeers}
          view={state.view}
          chatMessages={state.chatMessages}
          playingClipId={state.playingClipId}
          tickerEnabled={state.tickerEnabled}
          onToggleTicker={actions.toggleTicker}
          onPlayClip={actions.markClipPlaying}
          onSendChat={actions.sendChatMessage}
          onSendReaction={actions.sendReaction}
          onSendVoice={actions.sendVoiceMessage}
          onRenameRoom={(newName) => actions.renameSavedRoom(state.roomCode, newName)}
          onNotifyFriends={() =>
            void actions.notifyRoomFriends(
              state.roomCode,
              state.passphrase,
              undefined,
              state.roomName,
            )
          }
          onApprove={actions.approvePendingPeer}
          onReject={actions.rejectPendingPeer}
          onKick={actions.kickPlayer}
          onAddBot={actions.addBotToLobby}
          onToggleLock={actions.toggleRoomLock}
          onUpdateRules={actions.updateRules}
          onStartGame={actions.startOnlineGame}
          onLeave={actions.disconnect}
        />
      );
    }

    return (
      <GameTable
        view={state.view}
        isHost={state.isHost}
        roomName={state.roomName}
        onRenameRoom={(newName) => actions.renameSavedRoom(state.roomCode, newName)}
        showPassCurtain={state.showPassCurtain}
        chatMessages={state.chatMessages}
        activeReaction={state.activeReaction}
        playingClipId={state.playingClipId}
        tickerEnabled={state.tickerEnabled}
        onToggleTicker={actions.toggleTicker}
        onPlayClip={actions.markClipPlaying}
        onDismissPassCurtain={actions.dismissPassCurtain}
        onIntent={actions.sendIntent}
        onSendChat={actions.sendChatMessage}
        onSendReaction={actions.sendReaction}
        onSendVoice={actions.sendVoiceMessage}
        onLeave={actions.disconnect}
      />
    );
  };

  return (
    <SafeViewport>
      {renderContent()}
      {state.errorToast && (
        <div
          role="alert"
          className="fixed left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-xl bg-rose-950/95 border border-rose-500/70 text-rose-100 text-xs font-bold flex items-center gap-2 shadow-2xl"
          style={{ bottom: 'calc(var(--sab) + 16px)' }}
        >
          <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
          <span>{state.errorToast}</span>
        </div>
      )}
    </SafeViewport>
  );
}

export function App() {
  return (
    <ThemeProvider>
      <LanguageProvider>
        <SkyjojoShell />
      </LanguageProvider>
    </ThemeProvider>
  );
}

export default App;

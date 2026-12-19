import { AlertCircle, Loader2, ShieldAlert } from 'lucide-react';
import { useState } from 'react';
import { BrandMark } from './components/common/BrandMark';
import { Flip7Table } from './components/flip7/Flip7Table';
import { GameTable } from './components/game/GameTable';
import { SafeViewport } from './components/layout/SafeViewport';
import { HomeScreen } from './components/lobby/HomeScreen';
import { LobbyScreen } from './components/lobby/LobbyScreen';
import { useGameSession } from './hooks/useGameSession';
import { LanguageProvider, useI18n } from './i18n/LanguageContext';
import { ThemeProvider } from './theme/ThemeContext';

function SkyjojoShell() {
  const { lang, t } = useI18n();
  const { state, initialInvite, actions } = useGameSession();
  const [flip7Config, setFlip7Config] = useState<{
    playerNames: string[];
    vsBots: boolean;
    botCount: number;
  } | null>(null);

  const renderContent = () => {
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

    if (state.mode === 'idle') {
      return (
        <HomeScreen
          initialInvite={initialInvite}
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

    if (state.view.phase === 'LOBBY') {
      return (
        <LobbyScreen
          roomCode={state.roomCode}
          passphrase={state.passphrase}
          roomName={state.roomName}
          inviteUrl={state.inviteUrl}
          isHost={state.isHost}
          roomLocked={state.roomLocked}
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

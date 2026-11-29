import type { QueueMode } from './types/game';
import { hubRequest } from './services/hub';
import SceneAudio from './components/SceneAudio';
import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import DeveloperTools, {type DeveloperMode} from './components/DeveloperTools';
import type { AuthToken } from './services/auth';
import { GameSocket, gameSocketUrl, type SocketLike } from './services/gameSocket';
import ScreenTransition from './components/ScreenTransition';
import HubPage from './pages/HubPage';
import type { HubSection } from './services/hub';
import './services/preferences';
import StartPage from './pages/StartPage';
import AuthPage from './pages/AuthPage';
import LobbyPage from './pages/LobbyPage';
import DeckPage from './pages/DeckPage';
import CharacterSelectPage from './pages/CharacterSelectPage';
import MatchmakingPage from './pages/MatchmakingPage';
import GamePage from './pages/GamePage';
import ResultPage from './pages/ResultPage';
import RankingPage from './pages/RankingPage';

const SCREEN_DEPTH = {
  start: 0,
  auth: 1,
  lobby: 2,
  character: 3,
  deck: 3,
  ranking: 3,
  matching: 4,
  game: 5,
  result: 6,
} as const;

export default function App() {
  const [token, setToken] = useState<AuthToken | null>(null);
  const [isStarted, setIsStarted] = useState(false);
  const [isSelectingCharacter, setIsSelectingCharacter] = useState(false);
  const [isRanking, setIsRanking] = useState(false);
  const [isEditingDeck, setIsEditingDeck] = useState(false);
  const [hubSection, setHubSection] = useState<HubSection | null>(null);
  const [matchCharacterId, setMatchCharacterId] = useState<string | null>(null);
  const [gameSocket] = useState(() => new GameSocket((url) => new WebSocket(url) as unknown as SocketLike, gameSocketUrl(window.location)));
  const match = useSyncExternalStore(gameSocket.subscribe, gameSocket.getState);

  function developerEnter(next: AuthToken, mode: DeveloperMode, characterId: string) {
    gameSocket.close();
    setIsStarted(true); setToken(next); setHubSection(null); setIsRanking(false); setIsEditingDeck(false);
    setIsSelectingCharacter(mode === 'queue'); setMatchCharacterId(mode === 'queue' ? characterId : null);
    if (mode === 'queue') gameSocket.start(next.access_token, characterId);
    else gameSocket.resume(next.access_token);
  }
  function shell(page: ReactNode) {
    const track=match.phase==='finished'||match.result?'result'
      :match.room?.status==='DEATHMATCH'?'deathmatch'
      :match.phase==='started'?'battle':(matchCharacterId!==null||match.room?.status==='READY')?'matching':'menu';
    return <><SceneAudio track={track} muffled={isStarted && (!token || hubSection === "settings")}/>{page}<DeveloperTools token={token} onEnter={developerEnter} inRoom={match.roomId !== null} /></>;
  }

  function goLobby() {
    setIsSelectingCharacter(false);
    setMatchCharacterId(null);
  }

  function startMatch(characterId: string, mode: QueueMode) {
    if (!token) return;
    setMatchCharacterId(characterId);
    gameSocket.start(token.access_token, characterId, mode);
  }

  async function startSolo(characterId: string) {
    if (!token) return;
    await hubRequest<{room_id: string}>('/api/solo', token, {
      method: 'POST', body: JSON.stringify({ character_id: characterId }),
    });
    gameSocket.close();
    gameSocket.resume(token.access_token);
  }

  async function leaveSolo() {
    if (!token) return;
    await hubRequest<{left: boolean}>('/api/solo/leave', token, { method: 'POST' });
    gameSocket.close();
    goLobby();
    gameSocket.resume(token.access_token);
  }

  function login(next: AuthToken) {
    setToken(next);
    gameSocket.resume(next.access_token);
  }

  function leaveGame() {
    gameSocket.release();
    setMatchCharacterId(null);
  }

  function finishResult() {
    gameSocket.release();
    goLobby();
  }

  function backToCharacterSelect() {
    gameSocket.release();
    setMatchCharacterId(null);
  }

  useEffect(() => {
    if (matchCharacterId !== null && (match.phase === 'cancelled' || match.phase === 'idle')) backToCharacterSelect();
  }, [match.phase, matchCharacterId]);

  if (!isStarted) {
    return shell(
      <ScreenTransition screenKey="start" depth={SCREEN_DEPTH.start}>
        <StartPage onStart={() => setIsStarted(true)} />
      </ScreenTransition>
    );
  }

  if (!token) {
    return shell(
      <ScreenTransition screenKey="auth" depth={SCREEN_DEPTH.auth}>
        <AuthPage onLogin={login} onBack={() => setIsStarted(false)} />
      </ScreenTransition>
    );
  }

  const inRoom = match.roomId !== null && match.phase !== 'idle';
  const inResult = inRoom && (match.phase === 'finished' || match.room?.status === 'FINISHED' || match.result !== null);
  const inGame = inRoom && match.room !== null
    && (match.phase === 'started' || match.phase === 'finished' || (match.phase === 'error' && match.room.status !== 'READY'));

  if (inResult) {
    return shell(
      <ScreenTransition screenKey="result" depth={SCREEN_DEPTH.result}>
        <ResultPage session={match} socket={gameSocket} onLeft={finishResult} />
      </ScreenTransition>
    );
  }

  if (inGame) {
    return shell(
      <ScreenTransition screenKey="game" depth={SCREEN_DEPTH.game}>
        <GamePage session={match} socket={gameSocket} onExit={leaveGame} onSoloExit={match.room?.isSolo ? leaveSolo : undefined} />
      </ScreenTransition>
    );
  }

  if ((isSelectingCharacter && matchCharacterId !== null) || inRoom || match.error?.code === 'game_aborted') {
    return shell(
      <ScreenTransition screenKey="matching" depth={SCREEN_DEPTH.matching}>
        <MatchmakingPage
          session={match}
          onCancel={() => gameSocket.cancel()}
          onRetry={() => gameSocket.retry()}
          onBack={backToCharacterSelect}
          onLeaveRoom={() => gameSocket.leaveRoom()}
        />
      </ScreenTransition>
    );
  }

  if (isSelectingCharacter) {
    return shell(
      <ScreenTransition screenKey="character" depth={SCREEN_DEPTH.character}>
        <CharacterSelectPage token={token} confirmedCharacterId={matchCharacterId} onHome={goLobby} onPlay={startMatch} onSolo={startSolo} />
      </ScreenTransition>
    );
  }

  if (hubSection) return shell(<ScreenTransition screenKey={hubSection} depth={3}><HubPage key={hubSection} section={hubSection} token={token} onBack={() => setHubSection(null)} onDeck={() => { setHubSection(null); setIsEditingDeck(true); }} /></ScreenTransition>);

  if (isRanking) {
    return shell(
      <ScreenTransition screenKey="ranking" depth={SCREEN_DEPTH.ranking}>
        <RankingPage token={token} onBack={() => setIsRanking(false)} />
      </ScreenTransition>
    );
  }

  if (isEditingDeck) {
    return shell(
      <ScreenTransition screenKey="deck" depth={SCREEN_DEPTH.deck}>
        <DeckPage token={token} onBack={() => setIsEditingDeck(false)} />
      </ScreenTransition>
    );
  }

  return shell(
    <ScreenTransition screenKey="lobby" depth={SCREEN_DEPTH.lobby}>
      <LobbyPage
        token={token}
        onGame={() => setIsSelectingCharacter(true)}
        onRanking={() => setIsRanking(true)}
        onDeck={() => setIsEditingDeck(true)}
        onHub={setHubSection}
        onLogout={() => { gameSocket.close(); goLobby(); setIsRanking(false); setToken(null); }}
      />
    </ScreenTransition>
  );
}

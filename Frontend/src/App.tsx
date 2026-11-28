import { useEffect, useState, useSyncExternalStore } from 'react';
import type { AuthToken } from './services/auth';
import { GameSocket, gameSocketUrl, type SocketLike } from './services/gameSocket';
import ScreenTransition from './components/ScreenTransition';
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
  const [matchCharacterId, setMatchCharacterId] = useState<string | null>(null);
  const [gameSocket] = useState(() => new GameSocket((url) => new WebSocket(url) as unknown as SocketLike, gameSocketUrl(window.location)));
  const match = useSyncExternalStore(gameSocket.subscribe, gameSocket.getState);

  function goLobby() {
    setIsSelectingCharacter(false);
    setMatchCharacterId(null);
  }

  function startMatch(characterId: string) {
    if (!token) return;
    setMatchCharacterId(characterId);
    gameSocket.start(token.access_token, characterId);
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
    return (
      <ScreenTransition screenKey="start" depth={SCREEN_DEPTH.start}>
        <StartPage onStart={() => setIsStarted(true)} />
      </ScreenTransition>
    );
  }

  if (!token) {
    return (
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
    return (
      <ScreenTransition screenKey="result" depth={SCREEN_DEPTH.result}>
        <ResultPage session={match} socket={gameSocket} onLeft={finishResult} />
      </ScreenTransition>
    );
  }

  if (inGame) {
    return (
      <ScreenTransition screenKey="game" depth={SCREEN_DEPTH.game}>
        <GamePage session={match} socket={gameSocket} onExit={leaveGame} />
      </ScreenTransition>
    );
  }

  if ((isSelectingCharacter && matchCharacterId !== null) || inRoom || match.error?.code === 'game_aborted') {
    return (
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
    return (
      <ScreenTransition screenKey="character" depth={SCREEN_DEPTH.character}>
        <CharacterSelectPage token={token} confirmedCharacterId={matchCharacterId} onHome={goLobby} onPlay={startMatch} />
      </ScreenTransition>
    );
  }

  if (isRanking) {
    return (
      <ScreenTransition screenKey="ranking" depth={SCREEN_DEPTH.ranking}>
        <RankingPage token={token} onBack={() => setIsRanking(false)} />
      </ScreenTransition>
    );
  }

  if (isEditingDeck) {
    return (
      <ScreenTransition screenKey="deck" depth={SCREEN_DEPTH.deck}>
        <DeckPage token={token} onBack={() => setIsEditingDeck(false)} />
      </ScreenTransition>
    );
  }

  return (
    <ScreenTransition screenKey="lobby" depth={SCREEN_DEPTH.lobby}>
      <LobbyPage
        token={token}
        onGame={() => setIsSelectingCharacter(true)}
        onRanking={() => setIsRanking(true)}
        onDeck={() => setIsEditingDeck(true)}
        onLogout={() => { gameSocket.close(); goLobby(); setIsRanking(false); setToken(null); }}
      />
    </ScreenTransition>
  );
}


import React, { useState, useEffect, useCallback } from 'react';
import { GameCanvas } from './components/GameCanvas';
import { GameState, CharacterType, LeaderboardEntry } from './types';
import { generateGameOverMessage } from './services/geminiService';
import { COLORS } from './constants';

const LEADERBOARD_KEY = 'puzzleJumpLeaderboard_v1';
const MAX_LEADERBOARD_ENTRIES = 20;

const App: React.FC = () => {
  const [gameState, setGameState] = useState<GameState>(GameState.START);
  const [score, setScore] = useState(0);
  const [highScore, setHighScore] = useState(0);
  const [character, setCharacter] = useState<CharacterType>(CharacterType.YELLOW);
  const [gameOverMessage, setGameOverMessage] = useState<string>('');
  const [loadingMsg, setLoadingMsg] = useState(false);
  const [resetTrigger, setResetTrigger] = useState(0);
  const [isMuted, setIsMuted] = useState(false);
  
  // Leaderboard State
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [showLeaderboard, setShowLeaderboard] = useState(false);
  const [isNewRecord, setIsNewRecord] = useState(false);
  const [playerName, setPlayerName] = useState('');

  // Load Leaderboard on Mount
  useEffect(() => {
    const saved = localStorage.getItem(LEADERBOARD_KEY);
    if (saved) {
      try {
        const parsed: LeaderboardEntry[] = JSON.parse(saved);
        setLeaderboard(parsed);
        if (parsed.length > 0) {
          setHighScore(parsed[0].score);
        }
      } catch (e) {
        console.error("Failed to load leaderboard");
      }
    }
  }, []);

  const handleScoreUpdate = useCallback((newScore: number) => {
    const actualScore = Math.floor(newScore / 10);
    setScore(actualScore);
  }, []);

  const handleGameOver = useCallback(async () => {
    setGameState(GameState.GAME_OVER);
    
    // Check Leaderboard Qualification
    const lowestScore = leaderboard.length < MAX_LEADERBOARD_ENTRIES 
      ? 0 
      : leaderboard[leaderboard.length - 1].score;
      
    if (score > 0 && (leaderboard.length < MAX_LEADERBOARD_ENTRIES || score > lowestScore)) {
      setIsNewRecord(true);
      setShowLeaderboard(false);
    } else {
      setIsNewRecord(false);
    }

    // Optional: Fetch fun message from Gemini
    if (process.env.API_KEY) {
      setLoadingMsg(true);
      const msg = await generateGameOverMessage(score);
      setGameOverMessage(msg);
      setLoadingMsg(false);
    } else {
        setGameOverMessage("Awesome run! Can you beat it?");
    }
  }, [leaderboard, score]);

  const submitScore = (e: React.FormEvent) => {
    e.preventDefault();
    if (!playerName.trim()) return;

    const newEntry: LeaderboardEntry = {
      name: playerName.trim().substring(0, 10), // Limit name length
      score: score,
      character: character,
      timestamp: Date.now()
    };

    const newLeaderboard = [...leaderboard, newEntry]
      .sort((a, b) => b.score - a.score)
      .slice(0, MAX_LEADERBOARD_ENTRIES);

    setLeaderboard(newLeaderboard);
    localStorage.setItem(LEADERBOARD_KEY, JSON.stringify(newLeaderboard));
    
    // Update top high score display
    if (newLeaderboard.length > 0) {
      setHighScore(newLeaderboard[0].score);
    }

    setIsNewRecord(false);
    setShowLeaderboard(true);
  };

  const startGame = () => {
    setScore(0);
    setGameOverMessage('');
    setGameState(GameState.PLAYING);
    setIsNewRecord(false);
    setShowLeaderboard(false);
    setPlayerName('');
    setResetTrigger(prev => prev + 1); // Trigger reset in canvas
  };

  return (
    <div className="min-h-screen h-[100dvh] flex flex-col items-center justify-center p-4 bg-slate-950 font-sans select-none overflow-hidden relative">
      
      {/* Sound Toggle Button */}
      <button 
        onClick={() => setIsMuted(!isMuted)}
        className="absolute top-4 right-4 z-50 p-2 bg-slate-800/80 rounded-full text-white hover:bg-slate-700 transition-colors border border-slate-700"
        title={isMuted ? "Unmute" : "Mute"}
      >
        {isMuted ? (
          <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-6 h-6">
            <path strokeLinecap="round" strokeLinejoin="round" d="M17.25 9.75 19.5 12m0 0 2.25 2.25M19.5 12l2.25-2.25M19.5 12l-2.25 2.25m-10.5-6 4.72-4.72a.75.75 0 0 1 1.28.53v15.88a.75.75 0 0 1-1.28.53l-4.72-4.72H4.51c-.88 0-1.704-.507-1.938-1.354A9.009 9.009 0 0 1 2.25 12c0-.83.112-1.633.322-2.396C2.806 8.756 3.63 8.25 4.51 8.25H6.75Z" />
          </svg>
        ) : (
          <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-6 h-6">
            <path strokeLinecap="round" strokeLinejoin="round" d="M19.114 5.636a9 9 0 0 1 0 12.728M16.463 8.288a5.25 5.25 0 0 1 0 7.424M6.75 8.25l4.72-4.72a.75.75 0 0 1 1.28.53v15.88a.75.75 0 0 1-1.28.53l-4.72-4.72H4.51c-.88 0-1.704-.507-1.938-1.354A9.009 9.009 0 0 1 2.25 12c0-.83.112-1.633.322-2.396C2.806 8.756 3.63 8.25 4.51 8.25H6.75Z" />
          </svg>
        )}
      </button>

      {/* Header - Hidden on very small screens to save space */}
      <div className="text-center mb-2 md:mb-6 relative z-10 shrink-0">
        <h1 className="text-xl md:text-3xl font-black tracking-wide mb-1 drop-shadow-lg text-white leading-tight">
          <span style={{ color: COLORS.yellowBody }}>스파키</span>와 <span style={{ color: COLORS.blueBody }}>유니</span>가 함께하는<br />
          <span className="text-2xl md:text-4xl mt-1 block">벽돌게임</span>
        </h1>
        <p className="text-slate-400 font-bold tracking-widest text-xs md:text-sm">전국전력노동조합</p>
      </div>

      <div className="relative shrink-0 flex items-center justify-center max-h-[75vh] w-full aspect-[2/3]">
        {/* Game Canvas */}
        <GameCanvas 
          gameState={gameState} 
          characterType={character}
          onScoreUpdate={handleScoreUpdate}
          onGameOver={handleGameOver}
          resetTrigger={resetTrigger}
          isMuted={isMuted}
        />

        {/* UI Overlay: Score HUD */}
        <div className="absolute top-4 left-4 right-4 flex justify-between items-start pointer-events-none z-10">
          <div className="bg-slate-800/80 p-2 rounded-lg border border-slate-700 backdrop-blur-sm">
            <span className="text-xs text-slate-400 block uppercase">Score</span>
            <span className="text-2xl font-bold text-white">{score}</span>
          </div>
          <div className="bg-slate-800/80 p-2 rounded-lg border border-slate-700 text-right backdrop-blur-sm">
             <span className="text-xs text-slate-400 block uppercase">Top Score</span>
             <span className="text-xl font-bold text-yellow-400">{highScore}</span>
          </div>
        </div>

        {/* UI Overlay: Start Screen */}
        {gameState === GameState.START && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-900/90 backdrop-blur-sm rounded-lg z-20 p-6 text-center animate-fadeIn">
            <h2 className="text-2xl text-white font-bold mb-6">Select Character</h2>
            
            <div className="flex gap-8 mb-8">
              <div className="flex flex-col items-center">
                <button 
                  onClick={() => setCharacter(CharacterType.YELLOW)}
                  className={`w-24 h-24 rounded-2xl flex items-center justify-center transition-all transform hover:scale-105 border-4 ${character === CharacterType.YELLOW ? 'border-white shadow-[0_0_20px_rgba(252,211,77,0.5)] scale-110' : 'border-transparent opacity-60'}`}
                  style={{ backgroundColor: COLORS.yellowBody }}
                >
                  <svg viewBox="0 0 50 50" className="w-16 h-16 fill-slate-900">
                    <path d="M 15 40 L 12 48" stroke="black" strokeWidth="2" strokeLinecap="round" />
                    <path d="M 35 40 L 38 48" stroke="black" strokeWidth="2" strokeLinecap="round" />
                    <path d="M 10 30 L 5 20" stroke="black" strokeWidth="2" strokeLinecap="round" />
                    <path d="M 40 30 L 45 20" stroke="black" strokeWidth="2" strokeLinecap="round" />
                    <rect x="10" y="10" width="30" height="30" rx="5" fill={COLORS.yellowBody}/>
                    <circle cx="25" cy="10" r="6" fill={COLORS.yellowBody}/>
                    <circle cx="40" cy="25" r="6" fill={COLORS.yellowBody}/>
                    <circle cx="20" cy="22" r="2.5" fill="#1F2937" />
                    <circle cx="30" cy="22" r="2.5" fill="#1F2937" />
                    <path d="M 20 28 Q 25 32 30 28" stroke="#1F2937" strokeWidth="2" fill="none" strokeLinecap="round"/>
                    <path d="M 25 33 L 23 38 L 25 38 L 24 42 L 28 37 L 26 37 Z" fill="white" />
                  </svg>
                </button>
                <span className="mt-2 text-yellow-400 font-bold text-lg drop-shadow-md">스파키</span>
              </div>

              <div className="flex flex-col items-center">
                <button 
                  onClick={() => setCharacter(CharacterType.BLUE)}
                  className={`w-24 h-24 rounded-2xl flex items-center justify-center transition-all transform hover:scale-105 border-4 ${character === CharacterType.BLUE ? 'border-white shadow-[0_0_20px_rgba(94,234,212,0.5)] scale-110' : 'border-transparent opacity-60'}`}
                  style={{ backgroundColor: COLORS.blueBody }}
                >
                  <svg viewBox="0 0 50 50" className="w-16 h-16 fill-slate-900">
                    <path d="M 15 40 L 12 48" stroke="black" strokeWidth="2" strokeLinecap="round" />
                    <path d="M 35 40 L 38 48" stroke="black" strokeWidth="2" strokeLinecap="round" />
                    <path d="M 10 30 L 5 20" stroke="black" strokeWidth="2" strokeLinecap="round" />
                    <path d="M 40 30 L 45 20" stroke="black" strokeWidth="2" strokeLinecap="round" />
                      <rect x="10" y="10" width="30" height="30" rx="5" fill={COLORS.blueBody}/>
                      <circle cx="25" cy="10" r="6" fill={COLORS.blueBody}/>
                      <circle cx="10" cy="25" r="6" fill={COLORS.blueBody}/>
                      <circle cx="20" cy="22" r="2.5" fill="#1F2937" />
                      <circle cx="30" cy="22" r="2.5" fill="#1F2937" />
                      <path d="M 20 28 Q 25 32 30 28" stroke="#1F2937" strokeWidth="2" fill="none" strokeLinecap="round"/>
                      <path d="M 25 33 L 23 38 L 25 38 L 24 42 L 28 37 L 26 37 Z" fill="white" />
                  </svg>
                </button>
                <span className="mt-2 text-teal-400 font-bold text-lg drop-shadow-md">유니</span>
              </div>
            </div>

            <button 
              onClick={startGame}
              className="px-8 py-3 bg-gradient-to-r from-yellow-400 to-amber-500 text-slate-900 font-black text-xl rounded-full shadow-lg hover:shadow-yellow-400/50 hover:scale-105 active:scale-95 transition-all w-full max-w-xs mb-4"
            >
              PLAY NOW
            </button>
            
            <button
                onClick={() => setShowLeaderboard(true)}
                className="text-slate-400 hover:text-white underline text-sm"
            >
                View Leaderboard
            </button>
          </div>
        )}

        {/* UI Overlay: New High Score Entry */}
        {gameState === GameState.GAME_OVER && isNewRecord && !showLeaderboard && (
             <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-900/95 backdrop-blur-md rounded-lg z-20 p-6 text-center animate-fadeIn">
                <div className="text-5xl mb-2">🏆</div>
                <h2 className="text-2xl text-yellow-400 font-black mb-2">NEW RECORD!</h2>
                <div className="text-4xl text-white font-bold mb-6">{score}</div>
                
                <form onSubmit={submitScore} className="w-full max-w-xs">
                    <label className="block text-slate-400 text-sm mb-2">Enter Your Name</label>
                    <input 
                        type="text" 
                        value={playerName}
                        onChange={(e) => setPlayerName(e.target.value)}
                        placeholder="Player 1"
                        maxLength={10}
                        autoFocus
                        className="w-full px-4 py-3 rounded-lg bg-slate-800 border border-slate-600 text-white text-center text-xl focus:border-yellow-400 focus:outline-none mb-4 uppercase font-bold tracking-widest"
                    />
                    <button 
                        type="submit"
                        className="w-full px-8 py-3 bg-gradient-to-r from-yellow-400 to-amber-500 text-slate-900 font-black text-xl rounded-lg shadow-lg hover:brightness-110 active:scale-95 transition-all"
                    >
                        SUBMIT
                    </button>
                </form>
             </div>
        )}

        {/* UI Overlay: Leaderboard */}
        {(showLeaderboard && (gameState === GameState.START || gameState === GameState.GAME_OVER)) && (
            <div className="absolute inset-0 flex flex-col bg-slate-900/95 backdrop-blur-md rounded-lg z-30 p-4 animate-fadeIn">
                <div className="flex justify-between items-center mb-4">
                    <h2 className="text-xl text-yellow-400 font-black tracking-wider">TOP 20 PLAYERS</h2>
                    <button onClick={() => setShowLeaderboard(false)} className="text-slate-400 hover:text-white p-2">✕</button>
                </div>
                
                <div className="flex-1 overflow-y-auto pr-2 custom-scrollbar">
                    {leaderboard.length === 0 ? (
                        <div className="flex flex-col items-center justify-center h-full text-slate-500">
                            <p>No records yet.</p>
                            <p className="text-sm">Be the first!</p>
                        </div>
                    ) : (
                        <table className="w-full text-left border-collapse">
                            <thead>
                                <tr className="text-xs text-slate-500 border-b border-slate-800">
                                    <th className="pb-2 pl-2">#</th>
                                    <th className="pb-2">NAME</th>
                                    <th className="pb-2 text-right pr-2">SCORE</th>
                                </tr>
                            </thead>
                            <tbody>
                                {leaderboard.map((entry, idx) => (
                                    <tr key={idx} className={`border-b border-slate-800/50 ${idx < 3 ? 'text-white font-bold' : 'text-slate-300'}`}>
                                        <td className="py-2 pl-2 w-8">
                                            {idx === 0 && '🥇'}
                                            {idx === 1 && '🥈'}
                                            {idx === 2 && '🥉'}
                                            {idx > 2 && idx + 1}
                                        </td>
                                        <td className="py-2">
                                            <div className="flex items-center gap-2">
                                                <span 
                                                  className="w-3 h-3 rounded-full inline-block" 
                                                  style={{background: entry.character === CharacterType.YELLOW ? COLORS.yellowBody : COLORS.blueBody}}
                                                ></span>
                                                {entry.name}
                                            </div>
                                        </td>
                                        <td className="py-2 text-right pr-2 font-mono text-yellow-500">{entry.score}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    )}
                </div>

                <div className="mt-4 pt-4 border-t border-slate-800 text-center">
                    <button 
                        onClick={startGame}
                        className="px-8 py-3 bg-gradient-to-r from-teal-400 to-teal-600 text-white font-black text-xl rounded-full shadow-lg hover:shadow-teal-400/50 hover:scale-105 active:scale-95 transition-all w-full max-w-xs"
                    >
                        {gameState === GameState.START ? 'START GAME' : 'TRY AGAIN'}
                    </button>
                </div>
            </div>
        )}

        {/* UI Overlay: Game Over (Regular) */}
        {gameState === GameState.GAME_OVER && !isNewRecord && !showLeaderboard && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-900/90 backdrop-blur-md rounded-lg z-20 p-6 text-center animate-fadeIn">
            <div className="mb-2 text-6xl">😢</div>
            <h2 className="text-3xl text-white font-bold mb-2">Game Over!</h2>
            <div className="text-4xl font-black text-yellow-400 mb-6 drop-shadow-md">{score} Points</div>
            
            {loadingMsg ? (
               <div className="h-6 w-full flex justify-center items-center mb-8">
                 <div className="w-2 h-2 bg-white rounded-full animate-bounce mr-1"></div>
                 <div className="w-2 h-2 bg-white rounded-full animate-bounce mr-1 delay-75"></div>
                 <div className="w-2 h-2 bg-white rounded-full animate-bounce delay-150"></div>
               </div>
            ) : (
               <p className="text-slate-300 italic mb-8 min-h-[1.5rem] px-4">{gameOverMessage}</p>
            )}

            <button 
              onClick={startGame}
              className="px-8 py-3 bg-gradient-to-r from-teal-400 to-teal-600 text-white font-black text-xl rounded-full shadow-lg hover:shadow-teal-400/50 hover:scale-105 active:scale-95 transition-all w-full max-w-xs mb-4"
            >
              TRY AGAIN
            </button>
            
            <button 
               onClick={() => setShowLeaderboard(true)}
               className="text-slate-400 hover:text-white text-sm underline px-4 py-2"
            >
                View Leaderboard
            </button>

             <button 
               onClick={() => setGameState(GameState.START)}
               className="mt-2 text-slate-500 hover:text-white text-sm underline px-4 py-2"
            >
                Change Character
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default App;

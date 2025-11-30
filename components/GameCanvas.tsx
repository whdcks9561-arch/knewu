
import React, { useRef, useEffect, useCallback } from 'react';
import { GameState, Player, Platform, CharacterType, Particle, PowerUpType } from '../types';
import { 
  CANVAS_WIDTH, 
  CANVAS_HEIGHT, 
  GRAVITY, 
  JUMP_STRENGTH, 
  PLAYER_SIZE, 
  PLATFORM_WIDTH, 
  PLATFORM_HEIGHT, 
  COLORS,
  FRICTION,
  POWERUP_SIZE,
  POWERUP_SPAWN_CHANCE,
  POWERUP_DURATION
} from '../constants';

interface GameCanvasProps {
  gameState: GameState;
  characterType: CharacterType;
  onScoreUpdate: (score: number) => void;
  onGameOver: () => void;
  resetTrigger: number;
  isMuted: boolean;
}

export const GameCanvas: React.FC<GameCanvasProps> = ({ 
  gameState, 
  characterType, 
  onScoreUpdate, 
  onGameOver,
  resetTrigger,
  isMuted
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const requestRef = useRef<number>(0);
  const audioCtxRef = useRef<AudioContext | null>(null);
  
  // Refs to hold latest callback functions
  const onScoreUpdateRef = useRef(onScoreUpdate);
  const onGameOverRef = useRef(onGameOver);

  useEffect(() => {
    onScoreUpdateRef.current = onScoreUpdate;
    onGameOverRef.current = onGameOver;
  }, [onScoreUpdate, onGameOver]);

  // Mutable game state
  const playerRef = useRef<Player>({
    x: CANVAS_WIDTH / 2 - PLAYER_SIZE / 2,
    y: CANVAS_HEIGHT - 150,
    vx: 0,
    vy: 0,
    width: PLAYER_SIZE,
    height: PLAYER_SIZE,
    type: characterType,
    isJumping: false,
    hasShield: false,
    doubleJumpActive: false,
    doubleJumpUsed: false,
    scoreMultiplierActive: false
  });
  
  const platformsRef = useRef<Platform[]>([]);
  const particlesRef = useRef<Particle[]>([]);
  const scoreRef = useRef(0);
  const keysPressed = useRef<{ [key: string]: boolean }>({});
  const frameCountRef = useRef(0);
  
  // Power-up timers
  const doubleJumpTimerRef = useRef<number | null>(null);
  const multiplierTimerRef = useRef<number | null>(null);

  // --- Sound Effects & Music (Web Audio API) ---
  const musicGainRef = useRef<GainNode | null>(null);
  const nextNoteTimeRef = useRef(0);
  const timerIDRef = useRef<number | null>(null);
  const melodyRef = useRef([
    261.63, 329.63, 392.00, 523.25, // C E G C
    329.63, 392.00, 523.25, 659.25, // E G C E
    392.00, 523.25, 659.25, 783.99, // G C E G
    523.25, 392.00, 329.63, 261.63  // C G E C
  ]);
  const currentNoteIndexRef = useRef(0);

  const initAudio = () => {
    if (!audioCtxRef.current) {
      const AudioContext = window.AudioContext || (window as any).webkitAudioContext;
      if (AudioContext) {
        audioCtxRef.current = new AudioContext();
        musicGainRef.current = audioCtxRef.current.createGain();
        musicGainRef.current.connect(audioCtxRef.current.destination);
        musicGainRef.current.gain.value = isMuted ? 0 : 0.05;
      }
    }
    if (audioCtxRef.current?.state === 'suspended') {
      audioCtxRef.current.resume();
    }
  };

  useEffect(() => {
    if (musicGainRef.current) {
        musicGainRef.current.gain.setValueAtTime(isMuted ? 0 : 0.05, audioCtxRef.current?.currentTime || 0);
    }
  }, [isMuted]);

  const scheduleNote = (pitch: number, time: number) => {
    if (!audioCtxRef.current || !musicGainRef.current) return;
    const osc = audioCtxRef.current.createOscillator();
    const gain = audioCtxRef.current.createGain();
    osc.type = 'triangle';
    osc.frequency.value = pitch;
    gain.connect(musicGainRef.current);
    osc.connect(gain);
    gain.gain.setValueAtTime(0, time);
    gain.gain.linearRampToValueAtTime(0.5, time + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.01, time + 0.2);
    osc.start(time);
    osc.stop(time + 0.25);
  };

  const scheduler = useCallback(() => {
    if (!audioCtxRef.current) return;
    while (nextNoteTimeRef.current < audioCtxRef.current.currentTime + 0.1) {
        if (gameState === GameState.PLAYING) {
            const pitch = melodyRef.current[currentNoteIndexRef.current];
            scheduleNote(pitch, nextNoteTimeRef.current);
            currentNoteIndexRef.current = (currentNoteIndexRef.current + 1) % melodyRef.current.length;
            nextNoteTimeRef.current += 0.25; 
        } else {
            nextNoteTimeRef.current = audioCtxRef.current.currentTime + 0.1;
        }
    }
    timerIDRef.current = window.setTimeout(scheduler, 25);
  }, [gameState]);

  useEffect(() => {
    if (gameState === GameState.PLAYING) {
        if (audioCtxRef.current) {
            nextNoteTimeRef.current = audioCtxRef.current.currentTime + 0.1;
            currentNoteIndexRef.current = 0;
            if (!timerIDRef.current) scheduler();
        }
    }
    return () => {
        if (timerIDRef.current && gameState !== GameState.PLAYING) {
             clearTimeout(timerIDRef.current);
             timerIDRef.current = null;
        }
    };
  }, [gameState, scheduler]);

  const playSound = (type: 'jump' | 'die' | 'powerup' | 'shield' | 'doublejump') => {
    if (!audioCtxRef.current || isMuted) return;
    try {
      const ctx = audioCtxRef.current;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);

      const t = ctx.currentTime;

      if (type === 'jump') {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(300, t);
        osc.frequency.exponentialRampToValueAtTime(600, t + 0.1);
        gain.gain.setValueAtTime(0.1, t);
        gain.gain.exponentialRampToValueAtTime(0.01, t + 0.1);
        osc.start();
        osc.stop(t + 0.1);
      } else if (type === 'die') {
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(200, t);
        osc.frequency.exponentialRampToValueAtTime(50, t + 0.5);
        gain.gain.setValueAtTime(0.1, t);
        gain.gain.linearRampToValueAtTime(0, t + 0.5);
        osc.start();
        osc.stop(t + 0.5);
      } else if (type === 'powerup') {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(600, t);
        osc.frequency.linearRampToValueAtTime(1200, t + 0.1);
        gain.gain.setValueAtTime(0.1, t);
        gain.gain.linearRampToValueAtTime(0, t + 0.2);
        osc.start();
        osc.stop(t + 0.2);
      } else if (type === 'shield') {
         osc.type = 'square';
         osc.frequency.setValueAtTime(100, t);
         osc.frequency.linearRampToValueAtTime(300, t + 0.2);
         gain.gain.setValueAtTime(0.05, t);
         gain.gain.linearRampToValueAtTime(0, t + 0.3);
         osc.start();
         osc.stop(t + 0.3);
      } else if (type === 'doublejump') {
         osc.type = 'triangle';
         osc.frequency.setValueAtTime(400, t);
         osc.frequency.exponentialRampToValueAtTime(800, t + 0.1);
         gain.gain.setValueAtTime(0.1, t);
         gain.gain.exponentialRampToValueAtTime(0.01, t + 0.15);
         osc.start();
         osc.stop(t + 0.15);
      }
    } catch (e) {}
  };

  // --- Game Logic ---

  const resetGame = useCallback(() => {
    initAudio();

    if (doubleJumpTimerRef.current) clearTimeout(doubleJumpTimerRef.current);
    if (multiplierTimerRef.current) clearTimeout(multiplierTimerRef.current);

    playerRef.current = {
      x: CANVAS_WIDTH / 2 - PLAYER_SIZE / 2,
      y: CANVAS_HEIGHT - 150,
      vx: 0,
      vy: 0,
      width: PLAYER_SIZE,
      height: PLAYER_SIZE,
      type: characterType,
      isJumping: false,
      hasShield: false,
      doubleJumpActive: false,
      doubleJumpUsed: false,
      scoreMultiplierActive: false
    };

    platformsRef.current = [
      { x: CANVAS_WIDTH / 2 - PLATFORM_WIDTH / 2, y: CANVAS_HEIGHT - 50, width: PLATFORM_WIDTH, height: PLATFORM_HEIGHT, id: 0 },
      { x: CANVAS_WIDTH / 2 - PLATFORM_WIDTH / 2, y: CANVAS_HEIGHT - 170, width: PLATFORM_WIDTH, height: PLATFORM_HEIGHT, id: 1 },
      { x: CANVAS_WIDTH / 2 - PLATFORM_WIDTH / 2 - 60, y: CANVAS_HEIGHT - 290, width: PLATFORM_WIDTH, height: PLATFORM_HEIGHT, id: 2 },
      { x: CANVAS_WIDTH / 2 - PLATFORM_WIDTH / 2 + 60, y: CANVAS_HEIGHT - 410, width: PLATFORM_WIDTH, height: PLATFORM_HEIGHT, id: 3 },
      { x: CANVAS_WIDTH / 2 - PLATFORM_WIDTH / 2, y: CANVAS_HEIGHT - 530, width: PLATFORM_WIDTH, height: PLATFORM_HEIGHT, id: 4 },
    ];
    
    scoreRef.current = 0;
    particlesRef.current = [];
    
    if (onScoreUpdateRef.current) onScoreUpdateRef.current(0);
  }, [characterType]);

  useEffect(() => {
    resetGame();
  }, [resetTrigger, resetGame]);

  // Jump Action (shared between keyboard and touch)
  const performJump = useCallback(() => {
    const p = playerRef.current;
    if (p.doubleJumpActive && !p.doubleJumpUsed && p.vy > -5 && p.y < CANVAS_HEIGHT - 50) {
        // Double Jump execution
        p.vy = JUMP_STRENGTH;
        p.doubleJumpUsed = true;
        createParticles(p.x + p.width/2, p.y + p.height, COLORS.doubleJump);
        playSound('doublejump');
    }
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => { 
        keysPressed.current[e.code] = true; 
        if (e.code === 'Space' || e.code === 'ArrowUp') {
            performJump();
        }
    };
    const handleKeyUp = (e: KeyboardEvent) => { keysPressed.current[e.code] = false; };
    
    const handleTouchStart = (e: TouchEvent) => {
      initAudio();
      if (timerIDRef.current === null) scheduler();

      const touchX = e.touches[0].clientX;
      const touchY = e.touches[0].clientY;
      const rect = canvasRef.current?.getBoundingClientRect();
      
      // If tapping on the canvas (but not on buttons which stop propagation), interpret as jump if needed or movement
      // Actually, let's keep movement to buttons and screen sides, and tap for jump? 
      // Current design: Left/Right side of screen controls movement. 
      // Let's add: Tap both or center to jump? Or just Space.
      // For mobile: The "Double Jump" needs a trigger.
      // Let's make "Tap anywhere" trigger double jump if active.
      
      if (rect && touchY < rect.bottom - 100) { // Avoid button area approx
          performJump();
      }

      if (!rect) return;
      const canvasX = touchX - rect.left;
      if (canvasX < rect.width / 2) {
        keysPressed.current['ArrowLeft'] = true;
        keysPressed.current['ArrowRight'] = false;
      } else {
        keysPressed.current['ArrowRight'] = true;
        keysPressed.current['ArrowLeft'] = false;
      }
    };

    const handleTouchEnd = () => {
      keysPressed.current['ArrowLeft'] = false;
      keysPressed.current['ArrowRight'] = false;
    };
    
    const startAudioContext = () => {
        initAudio();
        if (timerIDRef.current === null) scheduler();
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    const cvs = canvasRef.current;
    if(cvs) {
        cvs.addEventListener('touchstart', handleTouchStart);
        cvs.addEventListener('touchend', handleTouchEnd);
        cvs.addEventListener('mousedown', startAudioContext);
    }

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      if(cvs) {
          cvs.removeEventListener('touchstart', handleTouchStart);
          cvs.removeEventListener('touchend', handleTouchEnd);
          cvs.removeEventListener('mousedown', startAudioContext);
      }
    };
  }, [scheduler, performJump]);

  useEffect(() => {
    if (gameState !== GameState.PLAYING) {
        playerRef.current.type = characterType;
    }

    const animate = () => {
      frameCountRef.current++;
      if (gameState === GameState.PLAYING) {
        updatePhysics();
      }
      draw();
      requestRef.current = requestAnimationFrame(animate);
    };

    requestRef.current = requestAnimationFrame(animate);

    return () => {
      if (requestRef.current) cancelAnimationFrame(requestRef.current);
    };
  }, [gameState, characterType]);

  const createParticles = (x: number, y: number, color: string) => {
    for (let i = 0; i < 6; i++) {
      particlesRef.current.push({
        x,
        y,
        vx: (Math.random() - 0.5) * 6,
        vy: (Math.random() - 0.5) * 6,
        life: 1.0,
        color
      });
    }
  };

  const activatePowerUp = (type: PowerUpType) => {
      const p = playerRef.current;
      playSound('powerup');
      
      if (type === PowerUpType.SHIELD) {
          p.hasShield = true;
      } else if (type === PowerUpType.DOUBLE_JUMP) {
          p.doubleJumpActive = true;
          if (doubleJumpTimerRef.current) clearTimeout(doubleJumpTimerRef.current);
          doubleJumpTimerRef.current = window.setTimeout(() => {
              playerRef.current.doubleJumpActive = false;
          }, POWERUP_DURATION);
      } else if (type === PowerUpType.SCORE_MULTIPLIER) {
          p.scoreMultiplierActive = true;
          if (multiplierTimerRef.current) clearTimeout(multiplierTimerRef.current);
          multiplierTimerRef.current = window.setTimeout(() => {
              playerRef.current.scoreMultiplierActive = false;
          }, POWERUP_DURATION);
      }
  };

  const updatePhysics = () => {
    const player = playerRef.current;
    const platforms = platformsRef.current;
    const currentScore = scoreRef.current;

    // Moving Platforms
    platforms.forEach(p => {
      if (p.isMoving && p.moveSpeed && p.initialX !== undefined && p.moveRange !== undefined) {
        p.x += p.moveSpeed;
        if (p.x > p.initialX + p.moveRange || p.x < p.initialX - p.moveRange) p.moveSpeed = -p.moveSpeed;
        if (p.x < 0) { p.x = 0; p.moveSpeed = Math.abs(p.moveSpeed); }
        if (p.x + p.width > CANVAS_WIDTH) { p.x = CANVAS_WIDTH - p.width; p.moveSpeed = -Math.abs(p.moveSpeed); }
      }
    });

    // Player Movement
    if (keysPressed.current['ArrowLeft'] || keysPressed.current['KeyA']) player.vx -= 1;
    if (keysPressed.current['ArrowRight'] || keysPressed.current['KeyD']) player.vx += 1;

    player.vx *= FRICTION;
    player.x += player.vx;
    
    if (player.x + player.width < 0) player.x = CANVAS_WIDTH;
    if (player.x > CANVAS_WIDTH) player.x = -player.width;

    player.vy += GRAVITY;
    player.y += player.vy;

    // Collision with Platforms
    if (player.vy > 0) {
      platforms.forEach(plat => {
        const playerLeft = player.x + 5;
        const playerRight = player.x + player.width - 5;
        const platLeft = plat.x;
        const platRight = plat.x + plat.width;

        // Platform collision
        if (
          playerRight > platLeft && 
          playerLeft < platRight &&
          player.y + player.height >= plat.y &&
          player.y + player.height <= plat.y + 20 
        ) {
          player.vy = JUMP_STRENGTH;
          player.y = plat.y - player.height;
          player.vx *= 0.5; 
          player.doubleJumpUsed = false; // Reset double jump on land
          
          playSound('jump');
          createParticles(player.x + player.width/2, player.y + player.height, '#fff');
        }

        // PowerUp Collection
        if (plat.powerUp) {
            const puX = plat.x + plat.width / 2;
            const puY = plat.y - POWERUP_SIZE;
            const dist = Math.hypot((player.x + player.width/2) - puX, (player.y + player.height/2) - puY);
            
            if (dist < PLAYER_SIZE) {
                activatePowerUp(plat.powerUp);
                plat.powerUp = undefined; // Remove powerup
                createParticles(puX, puY, COLORS.yellowBody);
            }
        }
      });
    }

    // Scrolling
    if (player.y < CANVAS_HEIGHT / 2) {
      const diff = CANVAS_HEIGHT / 2 - player.y;
      player.y = CANVAS_HEIGHT / 2;
      platforms.forEach(p => p.y += diff);
      
      const multiplier = player.scoreMultiplierActive ? 2 : 1;
      scoreRef.current += Math.floor(diff * multiplier);
      
      if (onScoreUpdateRef.current) onScoreUpdateRef.current(scoreRef.current);

      platformsRef.current = platforms.filter(p => p.y < CANVAS_HEIGHT);
      
      const lastPlat = platformsRef.current[platformsRef.current.length - 1];
      if (lastPlat && lastPlat.y > 70) { 
        // Generation Logic
        const gapY = Math.random() * 50 + 60;
        const y = lastPlat.y - gapY;
        
        let newWidth = PLATFORM_WIDTH;
        if (currentScore > 500) {
           const shrinkFactor = Math.min((currentScore - 500) / 5000, 0.5);
           newWidth = Math.max(PLATFORM_WIDTH * (1 - shrinkFactor), 45);
        }

        const minX = Math.max(0, lastPlat.x - 200);
        const maxX = Math.min(CANVAS_WIDTH - newWidth, lastPlat.x + 200);
        let x = Math.max(0, Math.min(Math.random() * (maxX - minX) + minX, CANVAS_WIDTH - newWidth));

        // Moving Platform Chance
        let isMoving = false;
        let moveSpeed = 0;
        let moveRange = 0;
        let initialX = x;

        if (currentScore > 1500) {
             const chance = currentScore > 3000 ? 0.6 : 0.3;
             if (Math.random() < chance) {
                 isMoving = true;
                 const baseSpeed = currentScore > 3000 ? 2.5 : 1.5;
                 moveSpeed = (Math.random() > 0.5 ? 1 : -1) * baseSpeed;
                 moveRange = Math.random() * 50 + 50;
                 if (initialX - moveRange < 0) initialX = moveRange;
                 if (initialX + moveRange + newWidth > CANVAS_WIDTH) initialX = CANVAS_WIDTH - newWidth - moveRange;
                 x = initialX;
             }
        }

        // PowerUp Spawn
        let powerUp: PowerUpType | undefined;
        if (Math.random() < POWERUP_SPAWN_CHANCE) {
            const rand = Math.random();
            if (rand < 0.33) powerUp = PowerUpType.SHIELD;
            else if (rand < 0.66) powerUp = PowerUpType.DOUBLE_JUMP;
            else powerUp = PowerUpType.SCORE_MULTIPLIER;
        }

        platformsRef.current.push({ 
            x, y, width: newWidth, height: PLATFORM_HEIGHT, id: Math.random(),
            isMoving, moveSpeed, moveRange, initialX, powerUp
        });
      }
    }

    // Game Over / Shield Logic
    if (player.y > CANVAS_HEIGHT) {
       if (player.hasShield) {
           player.hasShield = false;
           player.vy = JUMP_STRENGTH * 1.5; // Super jump save
           playSound('shield');
           createParticles(player.x + player.width/2, player.y, COLORS.shield);
       } else {
           playSound('die');
           if (onGameOverRef.current) onGameOverRef.current();
       }
    }

    particlesRef.current.forEach(p => {
      p.x += p.vx;
      p.y += p.vy;
      p.life -= 0.05;
    });
    particlesRef.current = particlesRef.current.filter(p => p.life > 0);
  };

  const draw = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

    // Platforms
    platformsRef.current.forEach(p => {
      ctx.fillStyle = p.isMoving ? '#64748B' : COLORS.platform;
      ctx.beginPath();
      ctx.roundRect(p.x, p.y, p.width, p.height, 5);
      ctx.fill();
      
      ctx.fillStyle = p.isMoving ? '#94A3B8' : '#CBD5E1';
      ctx.beginPath();
      ctx.roundRect(p.x + 2, p.y + 2, p.width - 4, p.height / 2, 3);
      ctx.fill();

      if (p.isMoving) {
          ctx.fillStyle = '#334155';
          ctx.beginPath();
          ctx.arc(p.x + 5, p.y + p.height/2, 2, 0, Math.PI*2);
          ctx.arc(p.x + p.width - 5, p.y + p.height/2, 2, 0, Math.PI*2);
          ctx.fill();
      }

      // Draw PowerUp Item
      if (p.powerUp) {
          const px = p.x + p.width / 2;
          const py = p.y - 15;
          ctx.textAlign = 'center';
          ctx.font = '20px Fredoka';
          if (p.powerUp === PowerUpType.SHIELD) ctx.fillText('🛡️', px, py + Math.sin(frameCountRef.current * 0.1) * 5);
          else if (p.powerUp === PowerUpType.DOUBLE_JUMP) ctx.fillText('🪽', px, py + Math.sin(frameCountRef.current * 0.1) * 5);
          else if (p.powerUp === PowerUpType.SCORE_MULTIPLIER) ctx.fillText('⭐', px, py + Math.sin(frameCountRef.current * 0.1) * 5);
      }
    });

    // Particles
    particlesRef.current.forEach(p => {
      ctx.fillStyle = p.color;
      ctx.globalAlpha = p.life;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    });

    drawCharacter(ctx, playerRef.current);
  };

  const drawCharacter = (ctx: CanvasRenderingContext2D, p: Player) => {
    const bodyColor = p.type === CharacterType.YELLOW ? COLORS.yellowBody : COLORS.blueBody;
    
    ctx.save();
    ctx.translate(p.x, p.y);

    // PowerUp Auras
    if (p.hasShield) {
        ctx.strokeStyle = COLORS.shield;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(p.width/2, p.height/2, p.width * 0.8, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = COLORS.shield + '33'; // 20% opacity
        ctx.fill();
    }
    if (p.doubleJumpActive) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
        // Tiny wings
        ctx.beginPath();
        ctx.moveTo(-10, 10); ctx.lineTo(-20, -5); ctx.lineTo(0, 5);
        ctx.moveTo(p.width + 10, 10); ctx.lineTo(p.width + 20, -5); ctx.lineTo(p.width, 5);
        ctx.fill();
    }
    if (p.scoreMultiplierActive) {
        ctx.fillStyle = COLORS.multiplier;
        ctx.font = 'bold 12px sans-serif';
        ctx.fillText('x2', p.width + 5, 0);
    }
    
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const time = frameCountRef.current * 0.2;
    const isMoving = Math.abs(p.vx) > 0.1;
    const legOffset = (isMoving && gameState === GameState.PLAYING) ? Math.sin(time) * 3 : 0;
    const armOffset = (isMoving && gameState === GameState.PLAYING) ? Math.cos(time) * 5 : 0;

    // Legs
    ctx.beginPath();
    ctx.moveTo(p.width * 0.3, p.height * 0.7); 
    ctx.lineTo(p.width * 0.2, p.height + (legOffset > 0 ? -legOffset : legOffset)); 
    ctx.moveTo(p.width * 0.7, p.height * 0.7);
    ctx.lineTo(p.width * 0.8, p.height + (legOffset < 0 ? legOffset : -legOffset));
    ctx.stroke();

    // Arms
    ctx.beginPath();
    ctx.moveTo(p.width * 0.1, p.height * 0.6);
    ctx.lineTo(-5, p.height * 0.4 + armOffset);
    ctx.moveTo(p.width * 0.9, p.height * 0.6);
    ctx.lineTo(p.width + 5, p.height * 0.4 - armOffset);
    ctx.stroke();

    // Body
    const isFacingLeft = p.vx < -0.1;
    if (isFacingLeft) {
        ctx.translate(p.width, 0);
        ctx.scale(-1, 1);
    }

    ctx.fillStyle = bodyColor;
    ctx.beginPath();
    ctx.roundRect(0, 0, p.width, p.height, 8);
    ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.1)';
    ctx.beginPath();
    ctx.roundRect(0, p.height - 5, p.width, 5, 4);
    ctx.fill();
    ctx.fillStyle = bodyColor;

    ctx.beginPath();
    ctx.arc(p.width / 2, 0, 8, Math.PI, 0); 
    ctx.fill();
    
    ctx.beginPath();
    if (p.type === CharacterType.YELLOW) {
        ctx.arc(p.width, p.height / 2, 8, -Math.PI/2, Math.PI/2);
    } else {
        ctx.arc(0, p.height / 2, 8, Math.PI/2, -Math.PI/2);
    }
    ctx.fill();

    // Eyes
    const eyeXOffset = 0; 
    ctx.fillStyle = '#1F2937'; 
    ctx.beginPath();
    ctx.ellipse(p.width * 0.35 + eyeXOffset, p.height * 0.4, 3, 4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(p.width * 0.65 + eyeXOffset, p.height * 0.4, 3, 4, 0, 0, Math.PI * 2);
    ctx.fill();
    
    ctx.fillStyle = '#FFF';
    ctx.beginPath();
    ctx.arc(p.width * 0.35 + eyeXOffset - 1, p.height * 0.4 - 1, 1.5, 0, Math.PI * 2);
    ctx.arc(p.width * 0.65 + eyeXOffset - 1, p.height * 0.4 - 1, 1.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#F472B6';
    ctx.globalAlpha = 0.6;
    ctx.beginPath();
    ctx.arc(p.width * 0.2 + eyeXOffset, p.height * 0.5, 4, 0, Math.PI * 2);
    ctx.arc(p.width * 0.8 + eyeXOffset, p.height * 0.5, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    // Smile
    ctx.strokeStyle = '#1F2937';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(p.width / 2 + eyeXOffset, p.height * 0.48, 6, 0.4, Math.PI - 0.4);
    ctx.stroke();

    // Lightning Bolt
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    const bx = p.width / 2;
    const by = p.height * 0.75;
    const scale = 0.8;
    ctx.save();
    ctx.translate(bx, by);
    ctx.scale(scale, scale);
    ctx.moveTo(0, -6);
    ctx.lineTo(-4, 0);
    ctx.lineTo(-1, 0);
    ctx.lineTo(-2, 6);
    ctx.lineTo(4, -1);
    ctx.lineTo(1, -1);
    ctx.lineTo(3, -6);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.restore();
  };

  return (
    <div className="relative group outline-none" style={{ width: CANVAS_WIDTH, height: CANVAS_HEIGHT, maxWidth: '100%' }}>
      {/* Canvas Logic Container */}
      <canvas 
        ref={canvasRef} 
        width={CANVAS_WIDTH} 
        height={CANVAS_HEIGHT}
        className="rounded-lg shadow-2xl bg-opacity-90 backdrop-blur-sm block w-full h-full object-contain bg-slate-800"
        style={{
          background: 'radial-gradient(circle at center, #1e293b 0%, #0f172a 100%)',
          touchAction: 'none'
        }}
      />
      
      {/* PowerUp HUD */}
      {gameState === GameState.PLAYING && (
          <div className="absolute top-2 left-0 right-0 flex justify-center gap-2 pointer-events-none">
              {playerRef.current.hasShield && <span className="text-2xl animate-pulse" title="Shield Active">🛡️</span>}
              {playerRef.current.doubleJumpActive && <span className="text-2xl animate-bounce" title="Double Jump Active">🪽</span>}
              {playerRef.current.scoreMultiplierActive && <span className="text-2xl text-yellow-400 font-bold animate-pulse" title="2x Points">x2</span>}
          </div>
      )}
      
      {gameState === GameState.PLAYING && (
        <>
          {/* Left Button - Fixed position relative to viewport or safely absolute */}
          <button
            className="fixed bottom-6 left-6 w-20 h-20 bg-white/20 hover:bg-white/30 active:bg-white/40 active:scale-95 backdrop-blur-md border border-white/30 rounded-full flex items-center justify-center transition-all z-50 touch-none select-none shadow-lg"
            onPointerDown={(e) => {
              e.preventDefault();
              keysPressed.current['ArrowLeft'] = true;
            }}
            onPointerUp={(e) => {
              e.preventDefault();
              keysPressed.current['ArrowLeft'] = false;
            }}
            onPointerLeave={() => {
              keysPressed.current['ArrowLeft'] = false;
            }}
            onContextMenu={(e) => e.preventDefault()}
            aria-label="Move Left"
          >
            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={3} stroke="currentColor" className="w-10 h-10 text-white">
              <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5 8.25 12l7.5-7.5" />
            </svg>
          </button>

          {/* Right Button */}
          <button
            className="fixed bottom-6 right-6 w-20 h-20 bg-white/20 hover:bg-white/30 active:bg-white/40 active:scale-95 backdrop-blur-md border border-white/30 rounded-full flex items-center justify-center transition-all z-50 touch-none select-none shadow-lg"
            onPointerDown={(e) => {
              e.preventDefault();
              keysPressed.current['ArrowRight'] = true;
            }}
            onPointerUp={(e) => {
              e.preventDefault();
              keysPressed.current['ArrowRight'] = false;
            }}
            onPointerLeave={() => {
              keysPressed.current['ArrowRight'] = false;
            }}
            onContextMenu={(e) => e.preventDefault()}
            aria-label="Move Right"
          >
            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={3} stroke="currentColor" className="w-10 h-10 text-white">
              <path strokeLinecap="round" strokeLinejoin="round" d="m8.25 4.5 7.5 7.5-7.5 7.5" />
            </svg>
          </button>
        </>
      )}
    </div>
  );
};

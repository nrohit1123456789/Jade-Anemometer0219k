/**
 * G1415 Jade Anemometer
 * Main 2D game screen: Imperial Terrace Garden scene (no gameplay yet).
 */

(() => {
  'use strict';

  /* --------------------------------------------------------------------------
   * Configuration
   * -------------------------------------------------------------------------- */
  const CONFIG = {
    logicalWidth: 960,
    logicalHeight: 540,
    windSpeed: 1.0, // Base visual wind multiplier for ambient motion
    balanceToleranceMs: 0.6, // Allowed spread (m/s) from mean for equalized gauges
    balanceHoldSeconds: 0.75, // How long all gauges must stay balanced to win
  };

  /* --------------------------------------------------------------------------
   * DOM & Canvas Setup
   * -------------------------------------------------------------------------- */
  const canvas = document.getElementById('game-canvas');
  const container = document.getElementById('game-container');
  const ctx = canvas ? canvas.getContext('2d') : null;

  if (!canvas || !container || !ctx) {
    console.error('Failed to initialize G1415 Jade Anemometer: missing canvas or 2D context.');
    return;
  }

  /* --------------------------------------------------------------------------
   * Scene Data & Ambient Entities
   * -------------------------------------------------------------------------- */
  const clouds = [
    { x: 110, y: 88, scale: 1.05, speed: 9 },
    { x: 430, y: 66, scale: 0.85, speed: 7 },
    { x: 760, y: 112, scale: 1.2, speed: 11 },
    { x: 910, y: 158, scale: 0.75, speed: 6 },
  ];

  const petals = Array.from({ length: 22 }, (_, i) => ({
    x: (i * 53) % CONFIG.logicalWidth,
    y: (i * 37) % (CONFIG.logicalHeight - 80),
    size: 2.2 + (i % 4) * 0.9,
    speedX: 28 + (i % 5) * 9,
    speedY: 12 + (i % 3) * 6,
    phase: i * 0.7,
    hue: i % 3 === 0 ? '#76ecc4' : '#f4d9c6',
  }));

  const windRibbons = [
    { x: -180, y: 150, len: 150, speed: 110, amp: 8, alpha: 0.14 },
    { x: 240, y: 225, len: 190, speed: 135, amp: 10, alpha: 0.16 },
    { x: 640, y: 195, len: 140, speed: 98, amp: 7, alpha: 0.12 },
    { x: -60, y: 310, len: 210, speed: 125, amp: 9, alpha: 0.11 },
  ];

  /* --------------------------------------------------------------------------
   * Reusable Anemometer Tower Factory
   * -------------------------------------------------------------------------- */
  function createAnemometerTower({
    id,
    label,
    x,
    y,
    height = 165,
    scale = 1.0,
    spinSpeed = 2.4,
    phase = 0,
    power = 1.0,
    targetPower = 1.0,
    cupCount = 3,
    rotorAngle = 0,
    targetAngle = 90,
  }) {
    return {
      id,
      label,
      x,
      y,
      height,
      scale,
      spinSpeed,
      phase,
      power,
      targetPower,
      cupCount,
      rotorAngle,
      targetAngle,
      efficiency: 0,
      crackProgress: 0, // 0..1 cracking stone counterweight integrity
      angle: phase,
      pulse: 0,
    };
  }

  function normalizeAngle(deg) {
    return ((deg % 360) + 360) % 360;
  }

  function computeTowerEfficiency(tower) {
    const diffRad = ((tower.rotorAngle - tower.targetAngle) * Math.PI) / 180;
    // 1.0 when aligned with targetAngle, smoothly drops to 0.0 at 180° off
    return (Math.cos(diffRad) + 1) * 0.5;
  }

  function computeTowerWindSpeed(tower, includeGust = true) {
    const baseMs = CONFIG.windSpeed * 12; // Level base wind in m/s
    const eff = computeTowerEfficiency(tower);
    const gust = includeGust
      ? Math.sin(state.time * 1.45 + tower.phase) * 0.25 * CONFIG.windSpeed
      : 0;
    const raw = baseMs * (0.22 + 0.78 * eff) * tower.power + gust;
    return Math.max(0, Number(raw.toFixed(1)));
  }

  function evaluateBalance() {
    if (anemometerTowers.length === 0) {
      return { avgMs: 0, allBalanced: false, balancedCount: 0 };
    }
    let sum = 0;
    for (const t of anemometerTowers) {
      if (t.windSpeedMs == null) t.windSpeedMs = computeTowerWindSpeed(t, false);
      sum += t.windSpeedMs;
    }
    const avgMs = sum / anemometerTowers.length;
    let balancedCount = 0;
    for (const t of anemometerTowers) {
      const wasBalanced = Boolean(t.isBalanced);
      t.isBalanced = Math.abs(t.windSpeedMs - avgMs) <= CONFIG.balanceToleranceMs;
      if (t.isBalanced) {
        balancedCount++;
        if (!wasBalanced && state.gameState === GAME_STATES.PLAYING) {
          playBalancedSfx();
        }
      }
    }
    return {
      avgMs,
      balancedCount,
      allBalanced: balancedCount === anemometerTowers.length,
    };
  }

  // Active towers for the currently loaded level (repopulated by applyLevel)
  let anemometerTowers = [];

  const lanterns = [
    { x: 112, y: 392, scale: 0.95 },
    { x: 300, y: 392, scale: 0.88 },
    { x: 398, y: 338, scale: 0.92 },
    { x: 562, y: 338, scale: 0.92 },
    { x: 660, y: 392, scale: 0.88 },
    { x: 848, y: 392, scale: 0.95 },
  ];

  /* --------------------------------------------------------------------------
   * Levels & Game States
   * -------------------------------------------------------------------------- */
  const GAME_STATES = Object.freeze({
    MENU: 'menu',
    INSTRUCTIONS: 'instructions',
    LEVEL_SELECT: 'level_select',
    PLAYING: 'playing',
    PAUSED: 'paused',
    LEVEL_COMPLETED: 'level_completed',
    GAME_OVER: 'game_over',
    VICTORY: 'victory',
  });

  const LEVELS = [
    {
      id: 1,
      name: 'Dawn Courtyard',
      windLabel: 'Gentle · E',
      windSpeed: 0.9,
      counterweightsEnabled: false,
      introHint: 'Select a tower (Click / 1–2) and rotate (Scroll / ↑↓) until both gauges match',
      towers: [
        { id: 1, label: 'I', x: 300, y: 392, height: 168, scale: 1.04, spinSpeed: 2.3, phase: 0.0, power: 1.0, rotorAngle: 90, targetAngle: 90, cupCount: 3 },
        { id: 2, label: 'II', x: 660, y: 392, height: 168, scale: 1.04, spinSpeed: 2.5, phase: 1.1, power: 1.0, rotorAngle: 150, targetAngle: 90, cupCount: 3 },
      ],
    },
    {
      id: 2,
      name: 'Jade Bridge',
      windLabel: 'Breeze · E',
      windSpeed: 1.15,
      counterweightsEnabled: true,
      spotlightEnabled: true,
      crackRate: 0.011,
      towers: [
        { id: 1, label: 'I', x: 165, y: 392, height: 152, scale: 0.94, spinSpeed: 2.2, phase: 0.0, power: 1.0, rotorAngle: 45, targetAngle: 90, cupCount: 3 },
        { id: 2, label: 'II', x: 375, y: 334, height: 186, scale: 1.04, spinSpeed: 2.6, phase: 0.9, power: 1.08, rotorAngle: 210, targetAngle: 75, cupCount: 4 },
        { id: 3, label: 'III', x: 585, y: 334, height: 186, scale: 1.04, spinSpeed: 2.5, phase: 1.8, power: 0.95, rotorAngle: 150, targetAngle: 105, cupCount: 4 },
        { id: 4, label: 'IV', x: 795, y: 392, height: 152, scale: 0.94, spinSpeed: 2.4, phase: 2.6, power: 1.05, rotorAngle: 285, targetAngle: 90, cupCount: 3 },
      ],
    },
    {
      id: 3,
      name: 'Misty Pavilion',
      windLabel: 'Brisk · NE',
      windSpeed: 1.45,
      counterweightsEnabled: true,
      spotlightEnabled: true,
      crackRate: 0.013,
      towers: [
        { id: 1, label: 'I', x: 155, y: 392, height: 150, scale: 0.92, spinSpeed: 2.3, phase: 0.0, power: 1.02, rotorAngle: 180, targetAngle: 75, cupCount: 3 },
        { id: 2, label: 'II', x: 370, y: 334, height: 184, scale: 1.02, spinSpeed: 2.7, phase: 0.8, power: 1.08, rotorAngle: 15, targetAngle: 90, cupCount: 4 },
        { id: 3, label: 'III', x: 590, y: 334, height: 196, scale: 1.08, spinSpeed: 2.8, phase: 1.6, power: 0.94, rotorAngle: 255, targetAngle: 75, cupCount: 4 },
        { id: 4, label: 'IV', x: 805, y: 392, height: 150, scale: 0.92, spinSpeed: 2.5, phase: 2.4, power: 1.05, rotorAngle: 120, targetAngle: 105, cupCount: 3 },
      ],
    },
    {
      id: 4,
      name: 'Twin Spires',
      windLabel: 'Gusty · E',
      windSpeed: 1.75,
      counterweightsEnabled: true,
      spotlightEnabled: true,
      crackRate: 0.015,
      towers: [
        { id: 1, label: 'I', x: 120, y: 392, height: 146, scale: 0.88, spinSpeed: 2.4, phase: 0.0, power: 0.96, rotorAngle: 30, targetAngle: 90, cupCount: 3 },
        { id: 2, label: 'II', x: 300, y: 392, height: 176, scale: 0.98, spinSpeed: 2.6, phase: 0.7, power: 1.08, rotorAngle: 210, targetAngle: 105, cupCount: 4 },
        { id: 3, label: 'III', x: 480, y: 334, height: 200, scale: 1.08, spinSpeed: 2.9, phase: 1.4, power: 1.0, rotorAngle: 150, targetAngle: 75, cupCount: 5 },
        { id: 4, label: 'IV', x: 660, y: 392, height: 176, scale: 0.98, spinSpeed: 2.7, phase: 2.1, power: 0.94, rotorAngle: 285, targetAngle: 105, cupCount: 4 },
        { id: 5, label: 'V', x: 840, y: 392, height: 146, scale: 0.88, spinSpeed: 2.5, phase: 2.8, power: 1.05, rotorAngle: 195, targetAngle: 90, cupCount: 3 },
      ],
    },
    {
      id: 5,
      name: 'Imperial Summit',
      windLabel: 'Gale · ENE',
      windSpeed: 2.05,
      counterweightsEnabled: true,
      spotlightEnabled: true,
      crackRate: 0.017,
      towers: [
        { id: 1, label: 'I', x: 120, y: 392, height: 152, scale: 0.9, spinSpeed: 2.5, phase: 0.2, power: 1.06, rotorAngle: 240, targetAngle: 60, cupCount: 4 },
        { id: 2, label: 'II', x: 305, y: 342, height: 184, scale: 1.0, spinSpeed: 2.8, phase: 0.9, power: 0.95, rotorAngle: 15, targetAngle: 90, cupCount: 4 },
        { id: 3, label: 'III', x: 480, y: 334, height: 208, scale: 1.12, spinSpeed: 3.0, phase: 1.6, power: 1.02, rotorAngle: 165, targetAngle: 75, cupCount: 5 },
        { id: 4, label: 'IV', x: 655, y: 342, height: 184, scale: 1.0, spinSpeed: 2.7, phase: 2.3, power: 1.08, rotorAngle: 300, targetAngle: 90, cupCount: 4 },
        { id: 5, label: 'V', x: 840, y: 392, height: 152, scale: 0.9, spinSpeed: 2.6, phase: 3.0, power: 0.94, rotorAngle: 135, targetAngle: 60, cupCount: 4 },
      ],
    },
  ];

  /* --------------------------------------------------------------------------
   * Application State
   * -------------------------------------------------------------------------- */
  const state = {
    time: 0,
    levelElapsedSeconds: 0,
    lastTimestamp: 0,
    rafId: null,
    gameState: GAME_STATES.MENU,
    soundEnabled: true,
    selectedLevel: LEVELS[0],
    selectedTowerIndex: 0,
    hoveredTowerIndex: -1,
    balanceHoldTimer: 0,
    levelAvgMs: 0,
    tutorialStep: 0, // 0: select, 1: rotate, 2: equalize, 3: done
    tutorialDismissed: false,
    celebrationParticles: [],
    celebrationRings: [],
    audioCtx: null,
  };

  const TUTORIAL_STEPS = [
    { label: 'Step 1 of 3 · Select', text: 'Click Tower II (or press 2 / →) to select it.' },
    { label: 'Step 2 of 3 · Rotate', text: 'Rotate its rotor with ↑/↓, W/S, scroll wheel, or clicking it again.' },
    { label: 'Step 3 of 3 · Equalize', text: 'Match both wind-speed gauges until they glow BALANCED!' },
  ];

  function spawnSuccessAnimation() {
    state.celebrationParticles = [];
    state.celebrationRings = [];
    for (const t of anemometerTowers) {
      const hubY = t.y - (t.height + 8) * t.scale;
      state.celebrationRings.push({ x: t.x, y: hubY, r: 12, alpha: 1.0 });
      for (let i = 0; i < 18; i++) {
        const angle = (Math.PI * 2 * i) / 18 + Math.random() * 0.2;
        const speed = 75 + Math.random() * 115;
        state.celebrationParticles.push({
          x: t.x,
          y: hubY,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 35,
          size: 3 + Math.random() * 3.5,
          life: 1.0,
          color: i % 2 === 0 ? '#6ef0c2' : '#ffe092',
        });
      }
    }
  }

  function formatTimer(totalSeconds) {
    const secs = Math.max(0, Math.floor(totalSeconds));
    const m = String(Math.floor(secs / 60)).padStart(2, '0');
    const s = String(secs % 60).padStart(2, '0');
    return `${m}:${s}`;
  }

  /* --------------------------------------------------------------------------
   * Web Audio UI Chimes (No external audio files required)
   * -------------------------------------------------------------------------- */
  function playChime(frequency = 523.25, duration = 0.14, gainValue = 0.045) {
    if (!state.soundEnabled) return;
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;

    if (!state.audioCtx) {
      state.audioCtx = new AudioContextClass();
    }
    if (state.audioCtx.state === 'suspended') {
      state.audioCtx.resume().catch(() => {});
    }

    const now = state.audioCtx.currentTime;
    const osc = state.audioCtx.createOscillator();
    const gain = state.audioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(frequency, now);
    gain.gain.setValueAtTime(gainValue, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(state.audioCtx.destination);
    osc.start(now);
    osc.stop(now + duration);
  }

  /* --------------------------------------------------------------------------
   * Ambient Pentatonic Background Music (Web Audio API, no external files)
   * -------------------------------------------------------------------------- */
  const PENTATONIC_NOTES = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25];
  let musicTimerId = null;
  let musicStep = 0;

  function playAmbientNote() {
    if (!state.soundEnabled || state.gameState === GAME_STATES.PAUSED) return;
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;
    if (!state.audioCtx) state.audioCtx = new AudioContextClass();
    if (state.audioCtx.state === 'suspended') return;

    const freq = PENTATONIC_NOTES[(musicStep * 2 + (musicStep % 3)) % PENTATONIC_NOTES.length];
    musicStep++;
    const now = state.audioCtx.currentTime;
    const osc = state.audioCtx.createOscillator();
    const gain = state.audioCtx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.016, now + 0.18);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.6);

    osc.connect(gain);
    gain.connect(state.audioCtx.destination);
    osc.start(now);
    osc.stop(now + 1.65);
  }

  function startBackgroundMusic() {
    if (musicTimerId !== null) return;
    musicTimerId = window.setInterval(playAmbientNote, 1800);
  }

  function stopBackgroundMusic() {
    if (musicTimerId === null) return;
    window.clearInterval(musicTimerId);
    musicTimerId = null;
  }

  function playCrackSfx() {
    playChime(135, 0.09, 0.032);
  }

  function playBalancedSfx() {
    playChime(659.25, 0.16, 0.045);
    window.setTimeout(() => playChime(880, 0.2, 0.04), 90);
  }

  /* --------------------------------------------------------------------------
   * Centralized State Management & UI Transitions
   * -------------------------------------------------------------------------- */
  function setupMenu() {
    const panels = {
      [GAME_STATES.MENU]: document.getElementById('main-menu'),
      [GAME_STATES.INSTRUCTIONS]: document.getElementById('instructions-modal'),
      [GAME_STATES.LEVEL_SELECT]: document.getElementById('levels-modal'),
      [GAME_STATES.PAUSED]: document.getElementById('paused-modal'),
      [GAME_STATES.LEVEL_COMPLETED]: document.getElementById('level-complete-modal'),
      [GAME_STATES.GAME_OVER]: document.getElementById('game-over-modal'),
      [GAME_STATES.VICTORY]: document.getElementById('victory-modal'),
    };
    const gameHud = document.getElementById('game-hud');
    const gameHudBottom = document.getElementById('game-hud-bottom');
    const levelGrid = document.getElementById('level-grid');

    const btnPlay = document.getElementById('btn-play');
    const btnLevels = document.getElementById('btn-levels');
    const btnInstructions = document.getElementById('btn-instructions');
    const btnSound = document.getElementById('btn-sound');
    const btnSoundLabel = document.getElementById('btn-sound-label');
    const btnHudRestart = document.getElementById('btn-hud-restart');
    const btnHudSound = document.getElementById('btn-hud-sound');
    const btnPause = document.getElementById('btn-pause');
    const btnBackMenu = document.getElementById('btn-back-menu');
    const btnTutorialSkip = document.getElementById('btn-tutorial-skip');

    const btnResume = document.getElementById('btn-resume');
    const btnPauseRestart = document.getElementById('btn-pause-restart');
    const btnPauseMenu = document.getElementById('btn-pause-menu');

    const btnNextLevel = document.getElementById('btn-next-level');
    const btnReplayLevel = document.getElementById('btn-replay-level');
    const btnCompleteMenu = document.getElementById('btn-complete-menu');

    const btnRetryLevel = document.getElementById('btn-retry-level');
    const btnGameoverLevels = document.getElementById('btn-gameover-levels');
    const btnGameoverMenu = document.getElementById('btn-gameover-menu');

    const btnPlayAgain = document.getElementById('btn-play-again');
    const btnVictoryLevels = document.getElementById('btn-victory-levels');
    const btnVictoryMenu = document.getElementById('btn-victory-menu');

    const hudLevelCode = document.getElementById('hud-level-code');
    const hudLevelName = document.getElementById('hud-level-name');
    const hudWindLabel = document.getElementById('hud-wind-label');
    const levelCompleteMsg = document.getElementById('level-complete-msg');
    const gameOverMsg = document.getElementById('game-over-msg');

    function updateSoundUI() {
      const pressed = String(state.soundEnabled);
      if (btnSound) btnSound.setAttribute('aria-pressed', pressed);
      if (btnHudSound) btnHudSound.setAttribute('aria-pressed', pressed);
      if (btnSoundLabel) btnSoundLabel.textContent = state.soundEnabled ? 'Sound: On' : 'Sound: Off';
    }

    function applyLevel(level) {
      state.selectedLevel = level;
      CONFIG.windSpeed = level.windSpeed;
      anemometerTowers = (level.towers || []).map((cfg) => createAnemometerTower(cfg));
      state.selectedTowerIndex = 0;
      state.hoveredTowerIndex = -1;
      state.balanceHoldTimer = 0;
      state.levelElapsedSeconds = 0;
      state.tutorialStep = 0;
      state.tutorialDismissed = false;
      state.celebrationParticles = [];
      state.celebrationRings = [];
      const { avgMs } = evaluateBalance();
      state.levelAvgMs = avgMs;

      if (hudLevelCode) hudLevelCode.textContent = `Level ${level.id}`;
      if (hudLevelName) hudLevelName.textContent = level.name;
      if (hudWindLabel) hudWindLabel.textContent = level.windLabel;

      if (levelGrid) {
        levelGrid.querySelectorAll('.level-card').forEach((card) => {
          card.classList.toggle('is-selected', Number(card.dataset.levelId) === level.id);
        });
      }
    }

    function setState(nextState, payload = {}) {
      if (!Object.values(GAME_STATES).includes(nextState)) return;
      state.gameState = nextState;

      // Hide all overlay panels first
      Object.values(panels).forEach((el) => el?.classList.add('is-hidden'));

      // Show HUD during active/post-level gameplay states
      const showHud = [
        GAME_STATES.PLAYING,
        GAME_STATES.PAUSED,
        GAME_STATES.LEVEL_COMPLETED,
        GAME_STATES.GAME_OVER,
        GAME_STATES.VICTORY,
      ].includes(nextState);
      gameHud?.classList.toggle('is-hidden', !showHud);
      gameHudBottom?.classList.toggle('is-hidden', !showHud);

      // Show the panel for the current state
      if (panels[nextState]) {
        panels[nextState].classList.remove('is-hidden');
      }

      if (nextState === GAME_STATES.LEVEL_COMPLETED && levelCompleteMsg) {
        levelCompleteMsg.textContent = payload.message
          || `Level ${state.selectedLevel.id}: ${state.selectedLevel.name} complete!`;
      }
      if (nextState === GAME_STATES.GAME_OVER && gameOverMsg && payload.message) {
        gameOverMsg.textContent = payload.message;
      }
    }

    function startLevel(level) {
      applyLevel(level);
      playChime(659.25, 0.22, 0.055);
      setState(GAME_STATES.PLAYING);
    }

    function togglePause() {
      if (state.gameState === GAME_STATES.PLAYING) {
        playChime(440, 0.12, 0.04);
        setState(GAME_STATES.PAUSED);
      } else if (state.gameState === GAME_STATES.PAUSED) {
        playChime(587.33, 0.14, 0.04);
        setState(GAME_STATES.PLAYING);
      }
    }

    function goToNextLevel() {
      const idx = LEVELS.findIndex((lvl) => lvl.id === state.selectedLevel.id);
      if (idx >= 0 && idx < LEVELS.length - 1) {
        startLevel(LEVELS[idx + 1]);
      } else {
        playChime(783.99, 0.28, 0.06);
        setState(GAME_STATES.VICTORY);
      }
    }

    // Expose a minimal API for future gameplay triggers without reloading
    window.JadeGameState = {
      STATES: GAME_STATES,
      getState: () => state.gameState,
      setState,
      startLevel,
      completeLevel: (message) => {
        if (state.gameState !== GAME_STATES.PLAYING) return;
        playChime(783.99, 0.24, 0.055);
        setState(GAME_STATES.LEVEL_COMPLETED, { message });
      },
      triggerGameOver: (message) => {
        if (state.gameState !== GAME_STATES.PLAYING) return;
        playChime(293.66, 0.28, 0.055);
        setState(GAME_STATES.GAME_OVER, { message });
      },
      triggerVictory: () => {
        if (state.gameState === GAME_STATES.VICTORY) return;
        playChime(880, 0.32, 0.06);
        setState(GAME_STATES.VICTORY);
      },
    };

    // Build level cards
    if (levelGrid) {
      levelGrid.innerHTML = '';
      for (const level of LEVELS) {
        const card = document.createElement('button');
        card.type = 'button';
        card.className = 'level-card';
        card.dataset.levelId = String(level.id);
        card.setAttribute('role', 'listitem');
        if (level.id === state.selectedLevel.id) {
          card.classList.add('is-selected');
        }
        card.innerHTML = `
          <span class="level-num">Level ${level.id}</span>
          <span class="level-name">${level.name}</span>
          <span class="level-wind">${level.windLabel}</span>
        `;
        card.addEventListener('click', () => startLevel(level));
        levelGrid.appendChild(card);
      }
    }

    // Main menu buttons
    btnPlay?.addEventListener('click', () => startLevel(state.selectedLevel));
    btnLevels?.addEventListener('click', () => {
      playChime(587.33, 0.14, 0.04);
      setState(GAME_STATES.LEVEL_SELECT);
    });
    btnInstructions?.addEventListener('click', () => {
      playChime(587.33, 0.14, 0.04);
      setState(GAME_STATES.INSTRUCTIONS);
    });

    // HUD buttons
    btnHudRestart?.addEventListener('click', () => startLevel(state.selectedLevel));
    btnPause?.addEventListener('click', togglePause);
    btnBackMenu?.addEventListener('click', () => {
      playChime(440, 0.14, 0.04);
      setState(GAME_STATES.MENU);
    });
    btnTutorialSkip?.addEventListener('click', () => {
      state.tutorialDismissed = true;
      updateTutorialUI();
    });

    // Paused buttons
    btnResume?.addEventListener('click', togglePause);
    btnPauseRestart?.addEventListener('click', () => startLevel(state.selectedLevel));
    btnPauseMenu?.addEventListener('click', () => {
      playChime(440, 0.14, 0.04);
      setState(GAME_STATES.MENU);
    });

    // Level Completed buttons
    btnNextLevel?.addEventListener('click', goToNextLevel);
    btnReplayLevel?.addEventListener('click', () => startLevel(state.selectedLevel));
    btnCompleteMenu?.addEventListener('click', () => {
      playChime(440, 0.14, 0.04);
      setState(GAME_STATES.MENU);
    });

    // Game Over buttons
    btnRetryLevel?.addEventListener('click', () => startLevel(state.selectedLevel));
    btnGameoverLevels?.addEventListener('click', () => {
      playChime(587.33, 0.14, 0.04);
      setState(GAME_STATES.LEVEL_SELECT);
    });
    btnGameoverMenu?.addEventListener('click', () => {
      playChime(440, 0.14, 0.04);
      setState(GAME_STATES.MENU);
    });

    // Victory buttons
    btnPlayAgain?.addEventListener('click', () => startLevel(LEVELS[0]));
    btnVictoryLevels?.addEventListener('click', () => {
      playChime(587.33, 0.14, 0.04);
      setState(GAME_STATES.LEVEL_SELECT);
    });
    btnVictoryMenu?.addEventListener('click', () => {
      playChime(440, 0.14, 0.04);
      setState(GAME_STATES.MENU);
    });

    // Sound toggles
    const toggleSound = () => {
      state.soundEnabled = !state.soundEnabled;
      updateSoundUI();
      if (state.soundEnabled) {
        startBackgroundMusic();
        playChime(783.99, 0.16, 0.045);
      } else {
        stopBackgroundMusic();
      }
    };
    btnSound?.addEventListener('click', toggleSound);
    btnHudSound?.addEventListener('click', toggleSound);

    // Start ambient music after the first user interaction (browser autoplay policy)
    const unlockAudio = () => {
      if (state.soundEnabled) startBackgroundMusic();
      window.removeEventListener('pointerdown', unlockAudio);
      window.removeEventListener('keydown', unlockAudio);
    };
    window.addEventListener('pointerdown', unlockAudio, { once: true });
    window.addEventListener('keydown', unlockAudio, { once: true });

    // Close buttons on Instructions & Level Select return to Menu
    document.querySelectorAll('[data-close-modal]').forEach((btn) => {
      btn.addEventListener('click', () => {
        playChime(392, 0.12, 0.035);
        setState(GAME_STATES.MENU);
      });
    });

    // Backdrop click closes Instructions / Level Select
    [panels[GAME_STATES.INSTRUCTIONS], panels[GAME_STATES.LEVEL_SELECT]].forEach((modal) => {
      modal?.addEventListener('click', (event) => {
        if (event.target === modal) {
          playChime(392, 0.12, 0.035);
          setState(GAME_STATES.MENU);
        }
      });
    });

    // Keyboard shortcuts (Escape / P to pause or close modals)
    window.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        if (state.gameState === GAME_STATES.INSTRUCTIONS || state.gameState === GAME_STATES.LEVEL_SELECT) {
          playChime(392, 0.12, 0.035);
          setState(GAME_STATES.MENU);
        } else if (state.gameState === GAME_STATES.PLAYING || state.gameState === GAME_STATES.PAUSED) {
          togglePause();
        }
      } else if ((event.key === 'p' || event.key === 'P')
        && (state.gameState === GAME_STATES.PLAYING || state.gameState === GAME_STATES.PAUSED)) {
        togglePause();
      }
    });

    updateSoundUI();
    applyLevel(state.selectedLevel);
    setState(GAME_STATES.MENU);
  }

  /* --------------------------------------------------------------------------
   * Viewport & Resize Handling
   * -------------------------------------------------------------------------- */
  function handleResize() {
    const rect = container.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.max(1, Math.round(rect.width));
    const height = Math.max(1, Math.round(rect.height));

    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);

    // Map logical 960x540 space to physical canvas pixels
    const scaleX = canvas.width / CONFIG.logicalWidth;
    const scaleY = canvas.height / CONFIG.logicalHeight;
    ctx.setTransform(scaleX, 0, 0, scaleY, 0, 0);
  }

  /* --------------------------------------------------------------------------
   * Background Layers
   * -------------------------------------------------------------------------- */
  function drawSky() {
    const { logicalWidth: w, logicalHeight: h } = CONFIG;

    const skyGrad = ctx.createLinearGradient(0, 0, 0, h);
    skyGrad.addColorStop(0, '#0f2b2d');
    skyGrad.addColorStop(0.38, '#1e504d');
    skyGrad.addColorStop(0.66, '#4c8e7c');
    skyGrad.addColorStop(0.84, '#b8c9a3');
    skyGrad.addColorStop(1, '#1b3530');
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, w, h);

    // Soft glowing sun / moon disc in the upper-right sky
    const sunX = 710;
    const sunY = 148;
    const halo = ctx.createRadialGradient(sunX, sunY, 12, sunX, sunY, 165);
    halo.addColorStop(0, 'rgba(255, 244, 210, 0.92)');
    halo.addColorStop(0.24, 'rgba(244, 224, 162, 0.42)');
    halo.addColorStop(0.55, 'rgba(130, 216, 186, 0.14)');
    halo.addColorStop(1, 'rgba(130, 216, 186, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(sunX, sunY, 165, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#fff5d6';
    ctx.beginPath();
    ctx.arc(sunX, sunY, 34, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawCloud(x, y, scale) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.fillStyle = 'rgba(232, 246, 238, 0.18)';
    ctx.beginPath();
    ctx.ellipse(0, 0, 56, 12, 0, 0, Math.PI * 2);
    ctx.ellipse(-26, -6, 28, 10, 0, 0, Math.PI * 2);
    ctx.ellipse(22, -5, 32, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawMountainRange(points, color, mistColor, mistY) {
    const { logicalWidth: w, logicalHeight: h } = CONFIG;
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (let i = 0; i < points.length; i++) {
      ctx.lineTo(points[i][0], points[i][1]);
    }
    ctx.lineTo(w, h);
    ctx.closePath();

    const grad = ctx.createLinearGradient(0, mistY - 120, 0, h);
    grad.addColorStop(0, color);
    grad.addColorStop(1, mistColor);
    ctx.fillStyle = grad;
    ctx.fill();
  }

  function drawDistantPagoda(x, y, scale) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.fillStyle = 'rgba(18, 44, 42, 0.52)';

    // Three tiered silhouettes
    for (let tier = 0; tier < 3; tier++) {
      const w = 34 - tier * 7;
      const ty = -tier * 16;
      ctx.fillRect(-w * 0.45, ty - 11, w * 0.9, 12);
      ctx.beginPath();
      ctx.moveTo(-w * 0.85, ty - 10);
      ctx.quadraticCurveTo(0, ty - 22, w * 0.85, ty - 10);
      ctx.lineTo(w * 0.55, ty - 6);
      ctx.lineTo(-w * 0.55, ty - 6);
      ctx.closePath();
      ctx.fill();
    }
    // Spire
    ctx.fillRect(-1.5, -62, 3, 18);
    ctx.restore();
  }

  function drawBackground() {
    drawSky();

    for (const cloud of clouds) {
      drawCloud(cloud.x, cloud.y, cloud.scale);
    }

    // Far misty peaks
    drawMountainRange(
      [
        [0, 290], [95, 228], [185, 254], [295, 198], [415, 248],
        [520, 212], [635, 256], [760, 192], [865, 232], [960, 215],
      ],
      '#285c58',
      '#588c80',
      290
    );

    // Mid peaks
    drawMountainRange(
      [
        [0, 328], [120, 274], [230, 305], [350, 252], [470, 298],
        [595, 260], [720, 306], [835, 268], [960, 296],
      ],
      '#1e4844',
      '#3a6e64',
      330
    );

    drawDistantPagoda(348, 258, 0.82);

    // Low valley mist band
    const mistGrad = ctx.createLinearGradient(0, 285, 0, 410);
    mistGrad.addColorStop(0, 'rgba(202, 232, 218, 0)');
    mistGrad.addColorStop(0.55, 'rgba(202, 232, 218, 0.16)');
    mistGrad.addColorStop(1, 'rgba(202, 232, 218, 0)');
    ctx.fillStyle = mistGrad;
    ctx.fillRect(0, 285, CONFIG.logicalWidth, 125);
  }

  /* --------------------------------------------------------------------------
   * Imperial Terrace Garden Architecture
   * -------------------------------------------------------------------------- */
  function drawStonePlatform(x, y, width, height, hasStairs) {
    // Drop shadow under deck edge
    ctx.fillStyle = 'rgba(7, 18, 16, 0.45)';
    ctx.fillRect(x - 4, y + 6, width + 8, height);

    // Main stone wall body
    const wallGrad = ctx.createLinearGradient(x, y, x, y + height);
    wallGrad.addColorStop(0, '#5a6f69');
    wallGrad.addColorStop(0.35, '#415550');
    wallGrad.addColorStop(1, '#263632');
    ctx.fillStyle = wallGrad;
    ctx.fillRect(x, y, width, height);

    // Subtle stone block seams
    ctx.strokeStyle = 'rgba(19, 31, 28, 0.45)';
    ctx.lineWidth = 1;
    const rowH = 22;
    for (let ry = y + 16; ry < y + height; ry += rowH) {
      ctx.beginPath();
      ctx.moveTo(x, ry);
      ctx.lineTo(x + width, ry);
      ctx.stroke();

      const offset = ((ry - y) / rowH) % 2 === 0 ? 0 : 28;
      for (let rx = x + offset + 56; rx < x + width; rx += 56) {
        ctx.beginPath();
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx, Math.min(ry + rowH, y + height));
        ctx.stroke();
      }
    }

    // Carved jade inlay strip along upper terrace wall
    const stripY = y + 13;
    ctx.fillStyle = '#1f6a56';
    ctx.fillRect(x + 8, stripY, width - 16, 5);
    ctx.fillStyle = 'rgba(104, 232, 188, 0.42)';
    ctx.fillRect(x + 8, stripY, width - 16, 1.5);

    // Beveled stone top ledge
    const topGrad = ctx.createLinearGradient(x, y - 10, x, y + 6);
    topGrad.addColorStop(0, '#9fb5ac');
    topGrad.addColorStop(0.55, '#7c948b');
    topGrad.addColorStop(1, '#4f645e');
    ctx.fillStyle = topGrad;
    ctx.fillRect(x - 10, y - 8, width + 20, 12);

    // Top highlight line
    ctx.fillStyle = 'rgba(235, 248, 240, 0.45)';
    ctx.fillRect(x - 10, y - 8, width + 20, 2);

    // Optional center stone stairs
    if (hasStairs) {
      const stairW = 92;
      const sx = x + (width - stairW) / 2;
      const steps = 5;
      for (let i = 0; i < steps; i++) {
        const sw = stairW + i * 10;
        const sy = y + 4 + i * 10;
        ctx.fillStyle = i % 2 === 0 ? '#738b82' : '#637a72';
        ctx.fillRect(sx - i * 5, sy, sw, 10);
        ctx.fillStyle = 'rgba(230, 245, 236, 0.25)';
        ctx.fillRect(sx - i * 5, sy, sw, 2);
      }
    }

    // Small moss accents along corners
    ctx.fillStyle = 'rgba(63, 138, 96, 0.55)';
    ctx.beginPath();
    ctx.ellipse(x + 26, y + 4, 18, 4, 0, 0, Math.PI * 2);
    ctx.ellipse(x + width - 34, y + 4, 22, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawBalustrade(x, y, width, posts) {
    // Top rail
    ctx.fillStyle = '#89a198';
    ctx.fillRect(x, y - 24, width, 5);
    ctx.fillStyle = 'rgba(235, 248, 240, 0.35)';
    ctx.fillRect(x, y - 24, width, 1.5);

    // Bottom rail
    ctx.fillStyle = '#5c736b';
    ctx.fillRect(x, y - 8, width, 4);

    // Vertical posts with jade orb finials
    const step = width / (posts - 1);
    for (let i = 0; i < posts; i++) {
      const px = x + i * step;
      ctx.fillStyle = '#6c847b';
      ctx.fillRect(px - 4, y - 30, 8, 26);

      // Jade finial orb
      ctx.fillStyle = '#3cc497';
      ctx.beginPath();
      ctx.arc(px, y - 34, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(210, 255, 236, 0.65)';
      ctx.beginPath();
      ctx.arc(px - 1.3, y - 35.3, 1.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawJadeLantern(x, y, scale) {
    const pulse = 0.85 + Math.sin(state.time * 2.2 + x * 0.05) * 0.15;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);

    // Stone pedestal
    ctx.fillStyle = '#536862';
    ctx.fillRect(-10, -8, 20, 8);
    ctx.fillRect(-4, -36, 8, 28);

    // Soft jade glow
    const glow = ctx.createRadialGradient(0, -44, 3, 0, -44, 28);
    glow.addColorStop(0, `rgba(102, 242, 194, ${0.42 * pulse})`);
    glow.addColorStop(1, 'rgba(102, 242, 194, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, -44, 28, 0, Math.PI * 2);
    ctx.fill();

    // Lantern firebox
    ctx.fillStyle = '#2d4741';
    ctx.fillRect(-8, -52, 16, 16);
    ctx.fillStyle = `rgba(124, 248, 206, ${0.82 * pulse})`;
    ctx.fillRect(-5, -49, 10, 10);

    // Pagoda roof cap
    ctx.fillStyle = '#255f50';
    ctx.beginPath();
    ctx.moveTo(-15, -52);
    ctx.quadraticCurveTo(0, -64, 15, -52);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#e6c67c';
    ctx.beginPath();
    ctx.arc(0, -60, 2.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function drawJadeMedallion(x, y, radius) {
    ctx.save();
    ctx.translate(x, y);

    // Outer bronze ring
    ctx.fillStyle = '#a88f53';
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.fill();

    // Jade disc
    const jadeGrad = ctx.createRadialGradient(-radius * 0.3, -radius * 0.3, 2, 0, 0, radius - 3);
    jadeGrad.addColorStop(0, '#72ecc2');
    jadeGrad.addColorStop(0.65, '#2b9c79');
    jadeGrad.addColorStop(1, '#144d3e');
    ctx.fillStyle = jadeGrad;
    ctx.beginPath();
    ctx.arc(0, 0, radius - 3.5, 0, Math.PI * 2);
    ctx.fill();

    // Center cutout (bi disc motif)
    ctx.fillStyle = '#2b3e39';
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.3, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(230, 198, 124, 0.7)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.3, 0, Math.PI * 2);
    ctx.stroke();

    ctx.restore();
  }

  function drawAnemometerTower(tower, index) {
    const { x, y, height, scale } = tower;
    const angle = tower.angle;
    const isPlaying = state.gameState === GAME_STATES.PLAYING;
    const isSelected = isPlaying && index === state.selectedTowerIndex;
    const isHovered = isPlaying && index === state.hoveredTowerIndex && !isSelected;

    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);

    // Ground selection / hover halo
    if (isSelected || isHovered) {
      const haloGrad = ctx.createRadialGradient(0, -10, 6, 0, -10, 56);
      if (isSelected) {
        haloGrad.addColorStop(0, 'rgba(110, 240, 194, 0.38)');
        haloGrad.addColorStop(0.65, 'rgba(230, 198, 124, 0.16)');
        haloGrad.addColorStop(1, 'rgba(230, 198, 124, 0)');
      } else {
        haloGrad.addColorStop(0, 'rgba(110, 240, 194, 0.22)');
        haloGrad.addColorStop(1, 'rgba(110, 240, 194, 0)');
      }
      ctx.fillStyle = haloGrad;
      ctx.beginPath();
      ctx.ellipse(0, -10, 56, 18, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Stone base plinth
    ctx.fillStyle = '#5e736c';
    ctx.fillRect(-26, -14, 52, 14);
    ctx.fillStyle = isSelected ? '#9fd0bf' : '#7f968e';
    ctx.fillRect(-30, -18, 60, 5);

    // Tapered timber & jade tower body
    const topY = -height;
    ctx.fillStyle = '#263834';
    ctx.beginPath();
    ctx.moveTo(-18, -18);
    ctx.lineTo(-9, topY + 34);
    ctx.lineTo(9, topY + 34);
    ctx.lineTo(18, -18);
    ctx.closePath();
    ctx.fill();

    // Cross-bracing highlights (brighter when selected/hovered)
    ctx.strokeStyle = isSelected
      ? 'rgba(110, 240, 194, 0.85)'
      : isHovered
        ? 'rgba(110, 240, 194, 0.58)'
        : 'rgba(76, 212, 169, 0.35)';
    ctx.lineWidth = isSelected ? 2.6 : 2;
    ctx.beginPath();
    ctx.moveTo(-14, -36);
    ctx.lineTo(12, -74);
    ctx.moveTo(14, -36);
    ctx.lineTo(-12, -74);
    ctx.stroke();

    // Curved jade roof eave beneath anemometer mast
    const eaveY = topY + 36;
    ctx.fillStyle = isSelected ? '#28856c' : '#1f6a56';
    ctx.beginPath();
    ctx.moveTo(-34, eaveY + 4);
    ctx.quadraticCurveTo(0, eaveY - 16, 34, eaveY + 4);
    ctx.lineTo(24, eaveY + 8);
    ctx.lineTo(-24, eaveY + 8);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = isSelected ? '#ffe092' : '#e6c67c';
    ctx.lineWidth = isSelected ? 2 : 1.5;
    ctx.beginPath();
    ctx.moveTo(-34, eaveY + 4);
    ctx.quadraticCurveTo(0, eaveY - 16, 34, eaveY + 4);
    ctx.stroke();

    // Central brass mast
    ctx.fillStyle = '#c8aa66';
    ctx.fillRect(-2.5, topY - 16, 5, 48);

    // Rotating anemometer arms & jade cups (pseudo-3D foreshortened spin)
    const hubY = topY - 8;

    // Selection ring & angle protractor dial around rotor hub
    if (isSelected || isHovered) {
      const ringRadius = 38 + Math.sin(state.time * 4) * (isSelected ? 2 : 0.8);
      ctx.save();
      ctx.strokeStyle = isSelected ? 'rgba(230, 198, 124, 0.9)' : 'rgba(110, 240, 194, 0.55)';
      ctx.lineWidth = isSelected ? 2 : 1.4;
      ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.arc(0, hubY, ringRadius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Current rotorAngle pointer needle (controlled angular orientation)
    const dirRad = ((tower.rotorAngle - 90) * Math.PI) / 180;
    const ptrLen = 36;
    const px = Math.cos(dirRad) * ptrLen;
    const py = hubY + Math.sin(dirRad) * ptrLen;
    ctx.save();
    ctx.strokeStyle = isSelected ? '#ffe092' : 'rgba(230, 198, 124, 0.65)';
    ctx.lineWidth = isSelected ? 2.4 : 1.6;
    ctx.beginPath();
    ctx.moveTo(0, hubY);
    ctx.lineTo(px, py);
    ctx.stroke();

    // Small arrowhead tip at the rotorAngle heading
    ctx.fillStyle = isSelected ? '#ffe092' : '#e6c67c';
    ctx.beginPath();
    ctx.arc(px, py, isSelected ? 3.5 : 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Activation pulse ripple
    if (tower.pulse > 0.01) {
      const r = 18 + (1 - tower.pulse) * 44;
      ctx.strokeStyle = `rgba(110, 240, 194, ${tower.pulse * 0.85})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, hubY, r, 0, Math.PI * 2);
      ctx.stroke();
    }

    const armRadius = 28;
    const cupCount = tower.cupCount || 3;
    for (let i = 0; i < cupCount; i++) {
      const a = angle + (i * Math.PI * 2) / cupCount;
      const cx = Math.cos(a) * armRadius;
      const cy = hubY + Math.sin(a) * 6;
      const cupRadius = 5.5 + Math.sin(a) * 1.4;

      // Arm
      ctx.strokeStyle = '#e6c67c';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(0, hubY);
      ctx.lineTo(cx, cy);
      ctx.stroke();

      // Jade wind cup
      ctx.fillStyle = Math.sin(a) >= 0 ? '#50dfb0' : '#248265';
      ctx.beginPath();
      ctx.arc(cx, cy, cupRadius, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(230, 198, 124, 0.8)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    // Center finial hub
    ctx.fillStyle = isSelected ? '#ffe59c' : '#e6c67c';
    ctx.beginPath();
    ctx.arc(0, hubY, isSelected ? 5.2 : 4.5, 0, Math.PI * 2);
    ctx.fill();

    // Floating jade-tablet indicator above selected tower (angle & efficiency)
    if (isSelected) {
      const badgeY = hubY - 56;
      ctx.fillStyle = 'rgba(9, 24, 21, 0.88)';
      ctx.strokeStyle = 'rgba(230, 198, 124, 0.86)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.roundRect(-38, badgeY - 13, 76, 24, 6);
      ctx.fill();
      ctx.stroke();

      // Tower numeral & degree readout
      ctx.fillStyle = '#e6c67c';
      ctx.font = '700 10px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(tower.label, -31, badgeY - 1);

      ctx.fillStyle = '#eef7f3';
      ctx.textAlign = 'right';
      ctx.fillText(`${Math.round(tower.rotorAngle)}°`, 31, badgeY - 1);

      // Efficiency bar based on angle alignment
      const eff = Math.max(0, Math.min(1, tower.efficiency));
      ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
      ctx.fillRect(-31, badgeY + 6, 62, 3);
      ctx.fillStyle = eff > 0.85 ? '#6ef0c2' : '#4cd4a9';
      ctx.fillRect(-31, badgeY + 6, 62 * eff, 3);
    }

    ctx.restore();
  }

  function drawTowerWindGauge(tower, isSelected, avgMs) {
    const gaugeW = 98;
    const gaugeH = 40;
    const gx = tower.x - gaugeW / 2;
    const gy = tower.y + 14;
    const maxMs = 32;
    const speed = tower.windSpeedMs ?? computeTowerWindSpeed(tower, false);
    const fillRatio = Math.max(0, Math.min(1, speed / maxMs));
    const avgRatio = Math.max(0, Math.min(1, avgMs / maxMs));
    const balanced = Boolean(tower.isBalanced);

    ctx.save();
    // Gauge panel
    ctx.fillStyle = isSelected ? 'rgba(11, 32, 27, 0.94)' : 'rgba(9, 24, 21, 0.84)';
    ctx.strokeStyle = balanced
      ? 'rgba(110, 240, 194, 0.92)'
      : isSelected
        ? 'rgba(230, 198, 124, 0.88)'
        : 'rgba(240, 156, 138, 0.45)';
    ctx.lineWidth = isSelected || balanced ? 1.7 : 1.1;
    ctx.beginPath();
    ctx.roundRect(gx, gy, gaugeW, gaugeH, 6);
    ctx.fill();
    ctx.stroke();

    // Status indicator dot
    ctx.fillStyle = balanced ? '#6ef0c2' : '#f0a97a';
    ctx.beginPath();
    ctx.arc(gx + 10, gy + 11, 3.2, 0, Math.PI * 2);
    ctx.fill();

    // Label & m/s readout
    ctx.textBaseline = 'middle';
    ctx.font = '700 9px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#e6c67c';
    ctx.textAlign = 'left';
    ctx.fillText(`T${tower.label}`, gx + 17, gy + 11);

    ctx.font = '600 10px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = balanced ? '#b8ffe6' : '#eef7f3';
    ctx.textAlign = 'right';
    ctx.fillText(`${speed.toFixed(1)} m/s`, gx + gaugeW - 7, gy + 11);

    // Gauge bar track
    const barX = gx + 7;
    const barY = gy + 21;
    const barW = gaugeW - 14;
    const barH = 5;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.beginPath();
    ctx.roundRect(barX, barY, barW, barH, 3);
    ctx.fill();

    // Active wind-speed fill gradient
    const fillGrad = ctx.createLinearGradient(barX, 0, barX + barW, 0);
    if (balanced) {
      fillGrad.addColorStop(0, '#38c89a');
      fillGrad.addColorStop(1, '#7cf7cb');
    } else {
      fillGrad.addColorStop(0, '#c4835a');
      fillGrad.addColorStop(1, '#e6c67c');
    }
    ctx.fillStyle = fillGrad;
    ctx.beginPath();
    ctx.roundRect(barX, barY, Math.max(3, barW * fillRatio), barH, 3);
    ctx.fill();

    // Target mean tick marker on the bar
    const tickX = barX + barW * avgRatio;
    ctx.fillStyle = '#fff5d6';
    ctx.fillRect(tickX - 1, barY - 2, 2, barH + 4);

    // Status caption
    ctx.font = '600 8px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = balanced ? '#6ef0c2' : 'rgba(240, 180, 145, 0.88)';
    ctx.fillText(balanced ? 'BALANCED' : 'ADJUST ROTOR', tower.x, gy + 33);

    ctx.restore();
  }

  function drawCrackingCounterweight(tower) {
    if (!state.selectedLevel?.counterweightsEnabled) return;
    if (state.gameState === GAME_STATES.MENU
      || state.gameState === GAME_STATES.INSTRUCTIONS
      || state.gameState === GAME_STATES.LEVEL_SELECT) {
      return;
    }

    const progress = Math.max(0, Math.min(1, tower.crackProgress || 0));
    const isCritical = progress >= 0.66;
    const isWarning = progress >= 0.33 && !isCritical;
    const shakeX = isCritical ? Math.sin(state.time * 36 + tower.id) * 1.6 : 0;

    const cx = tower.x + 34 * tower.scale + shakeX;
    const cy = tower.y - 12;
    const bw = 20;
    const bh = 22;

    ctx.save();
    // Iron chain attaching counterweight to plinth
    ctx.strokeStyle = 'rgba(195, 190, 175, 0.55)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(tower.x + 18 * tower.scale, tower.y - 26);
    ctx.lineTo(cx, cy - bh);
    ctx.stroke();

    // Stone block body (darkens slightly as it cracks)
    ctx.fillStyle = isCritical ? '#4b3f3d' : isWarning ? '#525b56' : '#5e6f68';
    ctx.strokeStyle = isCritical
      ? 'rgba(240, 120, 96, 0.92)'
      : isWarning
        ? 'rgba(230, 198, 124, 0.78)'
        : 'rgba(155, 180, 170, 0.45)';
    ctx.lineWidth = isCritical ? 1.8 : 1.2;
    ctx.beginPath();
    ctx.roundRect(cx - bw / 2, cy - bh, bw, bh, 3);
    ctx.fill();
    ctx.stroke();

    // Stage 1 cracks
    if (progress >= 0.25) {
      ctx.strokeStyle = isCritical ? '#ff8b6b' : '#182421';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(cx - 4, cy - bh);
      ctx.lineTo(cx - 1, cy - bh + 8);
      ctx.lineTo(cx + 3, cy - bh + 13);
      ctx.stroke();
    }

    // Stage 2 deep branching cracks
    if (progress >= 0.55) {
      ctx.strokeStyle = isCritical ? '#ffb088' : '#141d1b';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(cx + 5, cy - bh + 2);
      ctx.lineTo(cx + 1, cy - bh + 11);
      ctx.lineTo(cx - 6, cy - 3);
      ctx.stroke();
    }

    // Integrity bar beneath counterweight
    const barW = 24;
    const barX = cx - barW / 2;
    const barY = cy + 3;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.fillRect(barX, barY, barW, 3);
    ctx.fillStyle = isCritical ? '#f07860' : isWarning ? '#e6c67c' : '#4cd4a9';
    ctx.fillRect(barX, barY, barW * (1 - progress), 3);

    // Pulsing warning icon when warning/critical
    if (isWarning || isCritical) {
      const pulse = 0.65 + Math.sin(state.time * (isCritical ? 10 : 5)) * 0.35;
      ctx.fillStyle = isCritical
        ? `rgba(255, 118, 92, ${pulse})`
        : `rgba(230, 198, 124, ${pulse})`;
      ctx.font = '700 11px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('!', cx, cy - bh - 9);
    }

    ctx.restore();
  }

  function drawTerraceEnvironment() {
    // Upper central imperial terrace
    drawStonePlatform(330, 340, 300, 90, true);
    drawBalustrade(338, 332, 68, 3);
    drawBalustrade(554, 332, 68, 3);
    drawJadeMedallion(480, 385, 22);

    // Left & right side terraces
    drawStonePlatform(40, 392, 290, 148, false);
    drawStonePlatform(630, 392, 290, 148, false);
    drawBalustrade(52, 384, 92, 3);
    drawBalustrade(816, 384, 92, 3);

    // Multi-node jade conduit links between towers on multi-tower levels (3+)
    if (anemometerTowers.length >= 3) {
      ctx.save();
      for (let i = 0; i < anemometerTowers.length - 1; i++) {
        const a = anemometerTowers[i];
        const b = anemometerTowers[i + 1];
        const bothBalanced = a.isBalanced && b.isBalanced;
        const ay = a.y - (a.height + 8) * a.scale;
        const by = b.y - (b.height + 8) * b.scale;
        ctx.strokeStyle = bothBalanced
          ? 'rgba(110, 240, 194, 0.58)'
          : 'rgba(230, 198, 124, 0.24)';
        ctx.lineWidth = bothBalanced ? 2.4 : 1.5;
        ctx.setLineDash([7, 6]);
        ctx.beginPath();
        ctx.moveTo(a.x, ay);
        ctx.lineTo(b.x, by);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Anemometer towers & cracking stone counterweights (Level 2+)
    for (let i = 0; i < anemometerTowers.length; i++) {
      drawAnemometerTower(anemometerTowers[i], i);
      drawCrackingCounterweight(anemometerTowers[i]);
    }

    // Separate live wind-speed gauge for every tower during active play
    if (state.gameState !== GAME_STATES.MENU
      && state.gameState !== GAME_STATES.INSTRUCTIONS
      && state.gameState !== GAME_STATES.LEVEL_SELECT) {
      for (let i = 0; i < anemometerTowers.length; i++) {
        drawTowerWindGauge(anemometerTowers[i], i === state.selectedTowerIndex, state.levelAvgMs);
      }
    }

    // Foreground grand terrace floor
    drawStonePlatform(0, 444, CONFIG.logicalWidth, 96, false);
    drawJadeMedallion(240, 492, 18);
    drawJadeMedallion(720, 492, 18);

    // Decorative jade lanterns
    for (const lantern of lanterns) {
      drawJadeLantern(lantern.x, lantern.y, lantern.scale);
    }
  }

  /* --------------------------------------------------------------------------
   * Ambient Wind & Floating Petals
   * -------------------------------------------------------------------------- */
  function drawWindRibbons() {
    ctx.save();
    ctx.lineCap = 'round';
    for (const r of windRibbons) {
      ctx.strokeStyle = `rgba(182, 244, 222, ${r.alpha})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      const segments = 16;
      for (let i = 0; i <= segments; i++) {
        const t = i / segments;
        const px = r.x + t * r.len;
        const py = r.y + Math.sin(t * Math.PI * 2 + state.time * 2.4) * r.amp;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawPetals() {
    for (const p of petals) {
      const sway = Math.sin(state.time * 2.5 + p.phase) * 0.6;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(sway + state.time * 0.8);
      ctx.fillStyle = p.hue;
      ctx.globalAlpha = 0.72;
      ctx.beginPath();
      ctx.ellipse(0, 0, p.size, p.size * 0.48, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  /* --------------------------------------------------------------------------
   * Player Interaction (Mouse & Keyboard Controls)
   * -------------------------------------------------------------------------- */
  function getLogicalPoint(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * CONFIG.logicalWidth,
      y: ((event.clientY - rect.top) / rect.height) * CONFIG.logicalHeight,
    };
  }

  function hitTestTower(lx, ly) {
    if (!Number.isFinite(lx) || !Number.isFinite(ly)) return -1;
    let bestIndex = -1;
    let bestDistSq = Infinity;
    for (let i = 0; i < anemometerTowers.length; i++) {
      const t = anemometerTowers[i];
      const halfW = 46 * t.scale;
      const topY = t.y - (t.height + 52) * t.scale;
      if (lx >= t.x - halfW && lx <= t.x + halfW && ly >= topY && ly <= t.y + 8) {
        const dx = lx - t.x;
        const dy = ly - (t.y - t.height * 0.5 * t.scale);
        const distSq = dx * dx + dy * dy;
        if (distSq < bestDistSq) {
          bestDistSq = distSq;
          bestIndex = i;
        }
      }
    }
    return bestIndex;
  }

  function selectTower(index, playFeedback = true) {
    if (state.gameState !== GAME_STATES.PLAYING || anemometerTowers.length === 0) return;
    const clamped = ((index % anemometerTowers.length) + anemometerTowers.length) % anemometerTowers.length;
    state.selectedTowerIndex = clamped;
    const tower = anemometerTowers[clamped];
    if (playFeedback) {
      tower.pulse = Math.max(tower.pulse, 0.55);
      playChime(440 + clamped * 110, 0.12, 0.04);
    }
    if (state.selectedLevel?.id === 1 && state.tutorialStep === 0 && clamped === 1) {
      state.tutorialStep = 1;
      updateTutorialUI();
    }
  }

  function rotateSelectedTower(deltaDeg) {
    if (state.gameState !== GAME_STATES.PLAYING) return;
    const tower = anemometerTowers[state.selectedTowerIndex];
    if (!tower || !Number.isFinite(deltaDeg)) return;
    tower.rotorAngle = normalizeAngle(tower.rotorAngle + deltaDeg);
    tower.efficiency = computeTowerEfficiency(tower);
    tower.windSpeedMs = computeTowerWindSpeed(tower);
    tower.pulse = Math.max(tower.pulse, 0.72);
    const pitch = 360 + tower.efficiency * 340;
    playChime(pitch, 0.1, 0.038);
    if (state.selectedLevel?.id === 1 && state.tutorialStep < 2) {
      state.tutorialStep = 2;
      updateTutorialUI();
    }
  }

  function adjustTowerPower(delta) {
    const tower = anemometerTowers[state.selectedTowerIndex];
    if (!tower) return;
    tower.power = Math.max(0.4, Math.min(2.0, Number((tower.power + delta).toFixed(2))));
    tower.pulse = 0.85;
    const pitch = 392 + ((tower.power - 0.4) / 1.6) * 392;
    playChime(pitch, 0.12, 0.042);
  }

  function pulseSelectedTower() {
    const tower = anemometerTowers[state.selectedTowerIndex];
    if (!tower) return;
    tower.angle += 0.9;
    tower.pulse = 1.0;
    const pitch = 523.25 + state.selectedTowerIndex * 88;
    playChime(pitch, 0.18, 0.055);
  }

  function setupInteractions() {
    canvas.addEventListener('pointermove', (event) => {
      if (state.gameState !== GAME_STATES.PLAYING) {
        state.hoveredTowerIndex = -1;
        canvas.style.cursor = 'default';
        return;
      }
      const pt = getLogicalPoint(event);
      const hit = hitTestTower(pt.x, pt.y);
      state.hoveredTowerIndex = hit;
      canvas.style.cursor = hit >= 0 ? 'pointer' : 'default';
    });

    canvas.addEventListener('pointerleave', () => {
      state.hoveredTowerIndex = -1;
      canvas.style.cursor = 'default';
    });

    canvas.addEventListener('click', (event) => {
      if (state.gameState !== GAME_STATES.PLAYING) return;
      const pt = getLogicalPoint(event);
      const hit = hitTestTower(pt.x, pt.y);
      if (hit >= 0) {
        if (hit === state.selectedTowerIndex) {
          rotateSelectedTower(15);
        } else {
          selectTower(hit, true);
        }
      }
    });

    canvas.addEventListener('wheel', (event) => {
      if (state.gameState !== GAME_STATES.PLAYING) return;
      const pt = getLogicalPoint(event);
      const hit = hitTestTower(pt.x, pt.y);
      if (hit >= 0) {
        event.preventDefault();
        if (hit !== state.selectedTowerIndex) selectTower(hit, false);
        rotateSelectedTower(event.deltaY < 0 ? 15 : -15);
      }
    }, { passive: false });

    window.addEventListener('keydown', (event) => {
      if (state.gameState !== GAME_STATES.PLAYING) return;

      switch (event.key) {
        case 'ArrowLeft':
        case 'a':
        case 'A':
          event.preventDefault();
          selectTower(state.selectedTowerIndex - 1);
          break;
        case 'ArrowRight':
        case 'd':
        case 'D':
          event.preventDefault();
          selectTower(state.selectedTowerIndex + 1);
          break;
        case 'ArrowUp':
        case 'w':
        case 'W':
          event.preventDefault();
          rotateSelectedTower(15);
          break;
        case 'ArrowDown':
        case 's':
        case 'S':
          event.preventDefault();
          rotateSelectedTower(-15);
          break;
        case ' ':
        case 'Enter':
          event.preventDefault();
          pulseSelectedTower();
          break;
        case '1':
        case '2':
        case '3':
        case '4':
        case '5': {
          const idx = Number(event.key) - 1;
          if (idx < anemometerTowers.length) selectTower(idx);
          break;
        }
        default:
          break;
      }
    });
  }

  /* --------------------------------------------------------------------------
   * Dynamic HUD Sync
   * -------------------------------------------------------------------------- */
  const hudRefs = {
    timer: null,
    objective: null,
    objectiveText: null,
    towerReadouts: null,
    tutorialBanner: null,
    tutorialStepLabel: null,
    tutorialText: null,
    tutorialDots: null,
  };

  function updateTutorialUI() {
    if (!hudRefs.tutorialBanner) {
      hudRefs.tutorialBanner = document.getElementById('tutorial-banner');
      hudRefs.tutorialStepLabel = document.getElementById('tutorial-step-label');
      hudRefs.tutorialText = document.getElementById('tutorial-text');
      hudRefs.tutorialDots = Array.from(document.querySelectorAll('.tutorial-dot'));
    }
    const show = state.gameState === GAME_STATES.PLAYING
      && state.selectedLevel?.id === 1
      && !state.tutorialDismissed
      && state.tutorialStep < TUTORIAL_STEPS.length;

    hudRefs.tutorialBanner?.classList.toggle('is-hidden', !show);
    if (!show) return;

    const current = TUTORIAL_STEPS[state.tutorialStep];
    if (hudRefs.tutorialStepLabel) hudRefs.tutorialStepLabel.textContent = current.label;
    if (hudRefs.tutorialText) hudRefs.tutorialText.textContent = current.text;
    hudRefs.tutorialDots?.forEach((dot, idx) => {
      dot.classList.toggle('is-active', idx === state.tutorialStep);
      dot.classList.toggle('is-done', idx < state.tutorialStep);
    });
  }

  function updateHudTelemetry() {
    if (!hudRefs.timer) {
      hudRefs.timer = document.getElementById('hud-timer');
      hudRefs.objective = document.getElementById('hud-objective');
      hudRefs.objectiveText = document.getElementById('hud-objective-text');
      hudRefs.towerReadouts = document.getElementById('hud-tower-readouts');
    }

    if (hudRefs.timer) {
      hudRefs.timer.textContent = formatTimer(state.levelElapsedSeconds);
    }

    const total = anemometerTowers.length;
    let balancedCount = 0;
    for (const t of anemometerTowers) {
      if (t.isBalanced) balancedCount++;
    }
    const allBalanced = total > 0 && balancedCount === total;

    if (hudRefs.objective && hudRefs.objectiveText) {
      hudRefs.objective.classList.toggle('is-complete', allBalanced);
      hudRefs.objectiveText.textContent = allBalanced
        ? `Balanced! (${state.levelAvgMs.toFixed(1)} m/s)`
        : `Equalize Gauges (${balancedCount}/${total})`;
    }

    if (hudRefs.towerReadouts) {
      hudRefs.towerReadouts.innerHTML = anemometerTowers
        .map((t, idx) => {
          const classes = ['hud-tower-chip'];
          if (t.isBalanced) classes.push('is-balanced');
          if (idx === state.selectedTowerIndex) classes.push('is-selected');
          const speed = (t.windSpeedMs ?? 0).toFixed(1);
          return `<span class="${classes.join(' ')}"><strong>T${t.label}</strong> ${Math.round(t.rotorAngle)}° · ${speed} m/s</span>`;
        })
        .join('');
    }
  }

  /* --------------------------------------------------------------------------
   * Core Loop (Update & Render)
   * -------------------------------------------------------------------------- */
  function update(dt) {
    if (state.gameState === GAME_STATES.PAUSED) return;
    state.time += dt;
    if (state.gameState === GAME_STATES.PLAYING) {
      state.levelElapsedSeconds += dt;
    }

    for (const tower of anemometerTowers) {
      tower.efficiency = computeTowerEfficiency(tower);
      tower.windSpeedMs = computeTowerWindSpeed(tower);
      const effectiveSpin = 0.28 + 0.72 * tower.efficiency;
      tower.angle += tower.spinSpeed * tower.power * effectiveSpin * CONFIG.windSpeed * dt;
      if (tower.pulse > 0) {
        tower.pulse = Math.max(0, tower.pulse - dt * 1.9);
      }
    }

    // Evaluate main puzzle objective: all tower wind-speed gauges equalized
    if (state.gameState === GAME_STATES.PLAYING && anemometerTowers.length > 0) {
      const { avgMs, allBalanced } = evaluateBalance();
      state.levelAvgMs = avgMs;

      if (allBalanced) {
        state.balanceHoldTimer += dt;
        if (state.balanceHoldTimer >= CONFIG.balanceHoldSeconds) {
          state.balanceHoldTimer = 0;
          state.tutorialStep = TUTORIAL_STEPS.length;
          spawnSuccessAnimation();
          window.JadeGameState?.completeLevel(
            `All gauges equalized at ${avgMs.toFixed(1)} m/s in ${formatTimer(state.levelElapsedSeconds)}!`
          );
        }
      } else {
        state.balanceHoldTimer = 0;
      }

      updateHudTelemetry();
    }

    // Update cracking stone counterweights on levels where enabled (e.g. Level 2+)
    if (state.gameState === GAME_STATES.PLAYING && state.selectedLevel?.counterweightsEnabled) {
      const baseRate = state.selectedLevel.crackRate ?? 0.014;
      for (const tower of anemometerTowers) {
        // Balanced towers crack much more slowly than unbalanced ones
        const crackRate = tower.isBalanced ? baseRate * 0.2 : baseRate;
        const prev = tower.crackProgress || 0;
        tower.crackProgress = Math.min(1, prev + crackRate * dt);
        if ((prev < 0.33 && tower.crackProgress >= 0.33)
          || (prev < 0.66 && tower.crackProgress >= 0.66)) {
          playCrackSfx();
        }
        if (tower.crackProgress >= 1) {
          window.JadeGameState?.triggerGameOver(
            `Tower ${tower.label}'s stone counterweight cracked and broke!`
          );
          break;
        }
      }
    }

    updateTutorialUI();

    // Update celebratory success particles & rings
    for (let i = state.celebrationParticles.length - 1; i >= 0; i--) {
      const p = state.celebrationParticles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 120 * dt;
      p.life -= dt * 0.9;
      if (p.life <= 0) state.celebrationParticles.splice(i, 1);
    }
    for (let i = state.celebrationRings.length - 1; i >= 0; i--) {
      const r = state.celebrationRings[i];
      r.r += 140 * dt;
      r.alpha -= dt * 1.1;
      if (r.alpha <= 0) state.celebrationRings.splice(i, 1);
    }

    for (const cloud of clouds) {
      cloud.x += cloud.speed * CONFIG.windSpeed * dt;
      if (cloud.x > CONFIG.logicalWidth + 90) cloud.x = -90;
    }

    for (const r of windRibbons) {
      r.x += r.speed * CONFIG.windSpeed * dt;
      if (r.x > CONFIG.logicalWidth + 40) r.x = -r.len - 40;
    }

    for (const p of petals) {
      p.x += p.speedX * CONFIG.windSpeed * dt;
      p.y += (p.speedY + Math.sin(state.time * 2 + p.phase) * 6) * dt;
      if (p.x > CONFIG.logicalWidth + 16) p.x = -16;
      if (p.y > CONFIG.logicalHeight + 12) {
        p.y = -12;
        p.x = (p.x + 190) % CONFIG.logicalWidth;
      }
    }
  }

  function drawIntroHintBanner() {
    if (state.gameState !== GAME_STATES.PLAYING) return;
    const hint = state.selectedLevel?.introHint;
    if (!hint) return;

    ctx.save();
    ctx.font = '600 11px system-ui, -apple-system, sans-serif';
    const textW = ctx.measureText(hint).width;
    const padX = 16;
    const boxW = Math.min(textW + padX * 2, CONFIG.logicalWidth - 80);
    const boxH = 26;
    const bx = (CONFIG.logicalWidth - boxW) / 2;
    const by = 82;

    ctx.fillStyle = 'rgba(9, 24, 21, 0.72)';
    ctx.strokeStyle = 'rgba(76, 212, 169, 0.36)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(bx, by, boxW, boxH, 999);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#e6f4ef';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(hint, CONFIG.logicalWidth / 2, by + boxH / 2 + 0.5);
    ctx.restore();
  }

  function drawSuccessAnimation() {
    ctx.save();
    for (const r of state.celebrationRings) {
      ctx.strokeStyle = `rgba(110, 240, 194, ${Math.max(0, r.alpha)})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
      ctx.stroke();
    }
    for (const p of state.celebrationParticles) {
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Dedicated offscreen canvas for the Level 2 rotating spotlight cone mask
  const spotlightCanvas = document.createElement('canvas');
  spotlightCanvas.width = CONFIG.logicalWidth;
  spotlightCanvas.height = CONFIG.logicalHeight;
  const spotlightCtx = spotlightCanvas.getContext('2d');

  function drawRotatingSpotlight() {
    if (state.gameState === GAME_STATES.MENU
      || state.gameState === GAME_STATES.INSTRUCTIONS
      || state.gameState === GAME_STATES.LEVEL_SELECT) {
      return;
    }
    if (!state.selectedLevel?.spotlightEnabled || !spotlightCtx) return;

    const { logicalWidth: w, logicalHeight: h } = CONFIG;
    const originX = w / 2;
    const originY = 48;
    // Continuously sweep the spotlight cone across the terrace garden
    const sweepAngle = Math.PI * 0.5 + Math.sin(state.time * 0.5) * 0.9;
    const halfCone = 0.36;
    const range = 640;

    // 1. Darken the entire scene on the offscreen mask (kept readable for fair play)
    spotlightCtx.globalCompositeOperation = 'source-over';
    spotlightCtx.clearRect(0, 0, w, h);
    spotlightCtx.fillStyle = 'rgba(4, 12, 11, 0.64)';
    spotlightCtx.fillRect(0, 0, w, h);

    // 2. Cut out the rotating spotlight cone with a soft radial falloff
    spotlightCtx.globalCompositeOperation = 'destination-out';
    const coneGrad = spotlightCtx.createRadialGradient(originX, originY, 16, originX, originY, range);
    coneGrad.addColorStop(0, 'rgba(0, 0, 0, 1)');
    coneGrad.addColorStop(0.7, 'rgba(0, 0, 0, 0.95)');
    coneGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    spotlightCtx.fillStyle = coneGrad;

    spotlightCtx.beginPath();
    spotlightCtx.moveTo(originX, originY);
    spotlightCtx.arc(originX, originY, range, sweepAngle - halfCone, sweepAngle + halfCone);
    spotlightCtx.closePath();
    spotlightCtx.fill();

    // Soft ambient halo around the spotlight lantern origin
    const originGrad = spotlightCtx.createRadialGradient(originX, originY, 8, originX, originY, 110);
    originGrad.addColorStop(0, 'rgba(0, 0, 0, 0.95)');
    originGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    spotlightCtx.fillStyle = originGrad;
    spotlightCtx.beginPath();
    spotlightCtx.arc(originX, originY, 110, 0, Math.PI * 2);
    spotlightCtx.fill();

    // Composite mask onto the main canvas
    ctx.save();
    ctx.drawImage(spotlightCanvas, 0, 0, w, h);

    // 3. Subtle warm-jade light shaft tint inside the cone for realism
    const beamGrad = ctx.createRadialGradient(originX, originY, 10, originX, originY, range * 0.9);
    beamGrad.addColorStop(0, 'rgba(255, 240, 190, 0.2)');
    beamGrad.addColorStop(0.5, 'rgba(110, 240, 194, 0.08)');
    beamGrad.addColorStop(1, 'rgba(110, 240, 194, 0)');
    ctx.fillStyle = beamGrad;
    ctx.beginPath();
    ctx.moveTo(originX, originY);
    ctx.arc(originX, originY, range * 0.9, sweepAngle - halfCone * 0.9, sweepAngle + halfCone * 0.9);
    ctx.closePath();
    ctx.fill();

    // Spotlight fixture beacon at top center
    ctx.fillStyle = '#fff5d6';
    ctx.beginPath();
    ctx.arc(originX, originY, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function render() {
    drawBackground();
    drawWindRibbons();
    drawTerraceEnvironment();
    drawPetals();
    drawRotatingSpotlight();
    drawSuccessAnimation();
  }

  function loop(timestamp) {
    const dt = state.lastTimestamp
      ? Math.min((timestamp - state.lastTimestamp) / 1000, 0.05)
      : 0;
    state.lastTimestamp = timestamp;

    update(dt);
    render();

    state.rafId = window.requestAnimationFrame(loop);
  }

  /* --------------------------------------------------------------------------
   * Initialization
   * -------------------------------------------------------------------------- */
  function init() {
    handleResize();
    setupMenu();
    setupInteractions();
    window.addEventListener('resize', handleResize);
    state.rafId = window.requestAnimationFrame(loop);
  }

  init();
})();

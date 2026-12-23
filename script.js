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

  const anemometerTowers = [
    { x: 190, y: 382, height: 152, scale: 0.92, spinSpeed: 2.2, phase: 0.0 },
    { x: 480, y: 334, height: 198, scale: 1.12, spinSpeed: 2.8, phase: 1.2 },
    { x: 772, y: 382, height: 152, scale: 0.92, spinSpeed: 2.4, phase: 2.4 },
  ];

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
    { id: 1, name: 'Dawn Courtyard', windLabel: 'Gentle · E', windSpeed: 0.9 },
    { id: 2, name: 'Jade Bridge', windLabel: 'Breeze · E', windSpeed: 1.15 },
    { id: 3, name: 'Misty Pavilion', windLabel: 'Brisk · NE', windSpeed: 1.45 },
    { id: 4, name: 'Twin Spires', windLabel: 'Gusty · E', windSpeed: 1.85 },
    { id: 5, name: 'Imperial Summit', windLabel: 'Gale · ENE', windSpeed: 2.3 },
  ];

  /* --------------------------------------------------------------------------
   * Application State
   * -------------------------------------------------------------------------- */
  const state = {
    time: 0,
    lastTimestamp: 0,
    rafId: null,
    gameState: GAME_STATES.MENU,
    soundEnabled: true,
    selectedLevel: LEVELS[0],
    audioCtx: null,
  };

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
    const levelGrid = document.getElementById('level-grid');

    const btnPlay = document.getElementById('btn-play');
    const btnLevels = document.getElementById('btn-levels');
    const btnInstructions = document.getElementById('btn-instructions');
    const btnSound = document.getElementById('btn-sound');
    const btnSoundLabel = document.getElementById('btn-sound-label');
    const btnHudSound = document.getElementById('btn-hud-sound');
    const btnPause = document.getElementById('btn-pause');
    const btnBackMenu = document.getElementById('btn-back-menu');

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
        playChime(783.99, 0.24, 0.055);
        setState(GAME_STATES.LEVEL_COMPLETED, { message });
      },
      triggerGameOver: (message) => {
        playChime(293.66, 0.28, 0.055);
        setState(GAME_STATES.GAME_OVER, { message });
      },
      triggerVictory: () => {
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
    btnPause?.addEventListener('click', togglePause);
    btnBackMenu?.addEventListener('click', () => {
      playChime(440, 0.14, 0.04);
      setState(GAME_STATES.MENU);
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
      if (state.soundEnabled) playChime(783.99, 0.16, 0.045);
    };
    btnSound?.addEventListener('click', toggleSound);
    btnHudSound?.addEventListener('click', toggleSound);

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

  function drawAnemometerTower(tower) {
    const { x, y, height, scale, spinSpeed, phase } = tower;
    const angle = state.time * spinSpeed * CONFIG.windSpeed + phase;

    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);

    // Stone base plinth
    ctx.fillStyle = '#5e736c';
    ctx.fillRect(-26, -14, 52, 14);
    ctx.fillStyle = '#7f968e';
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

    // Cross-bracing highlights
    ctx.strokeStyle = 'rgba(76, 212, 169, 0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-14, -36);
    ctx.lineTo(12, -74);
    ctx.moveTo(14, -36);
    ctx.lineTo(-12, -74);
    ctx.stroke();

    // Curved jade roof eave beneath anemometer mast
    const eaveY = topY + 36;
    ctx.fillStyle = '#1f6a56';
    ctx.beginPath();
    ctx.moveTo(-34, eaveY + 4);
    ctx.quadraticCurveTo(0, eaveY - 16, 34, eaveY + 4);
    ctx.lineTo(24, eaveY + 8);
    ctx.lineTo(-24, eaveY + 8);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = '#e6c67c';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-34, eaveY + 4);
    ctx.quadraticCurveTo(0, eaveY - 16, 34, eaveY + 4);
    ctx.stroke();

    // Central brass mast
    ctx.fillStyle = '#c8aa66';
    ctx.fillRect(-2.5, topY - 16, 5, 48);

    // Rotating anemometer arms & jade cups (pseudo-3D foreshortened spin)
    const hubY = topY - 8;
    const armRadius = 28;
    for (let i = 0; i < 3; i++) {
      const a = angle + (i * Math.PI * 2) / 3;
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
    ctx.fillStyle = '#e6c67c';
    ctx.beginPath();
    ctx.arc(0, hubY, 4.5, 0, Math.PI * 2);
    ctx.fill();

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

    // Anemometer towers
    for (const tower of anemometerTowers) {
      drawAnemometerTower(tower);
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
   * Core Loop (Update & Render)
   * -------------------------------------------------------------------------- */
  function update(dt) {
    if (state.gameState === GAME_STATES.PAUSED) return;
    state.time += dt;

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

  function render() {
    drawBackground();
    drawWindRibbons();
    drawTerraceEnvironment();
    drawPetals();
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
    window.addEventListener('resize', handleResize);
    state.rafId = window.requestAnimationFrame(loop);
  }

  init();
})();

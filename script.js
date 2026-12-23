/**
 * G1415 Jade Anemometer
 * Initial project scaffold (no gameplay implemented yet).
 */

(() => {
  'use strict';

  /* --------------------------------------------------------------------------
   * Configuration
   * -------------------------------------------------------------------------- */
  const CONFIG = {
    logicalWidth: 960,
    logicalHeight: 540,
    backgroundColor: '#132420',
    accentColor: '#3fb893',
    textColor: '#e6f4ef',
    mutedTextColor: 'rgba(230, 244, 239, 0.65)',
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
   * Application State
   * -------------------------------------------------------------------------- */
  const state = {
    viewportWidth: CONFIG.logicalWidth,
    viewportHeight: CONFIG.logicalHeight,
    dpr: 1,
    lastTimestamp: 0,
    rafId: null,
  };

  /* --------------------------------------------------------------------------
   * Viewport & Resize Handling
   * -------------------------------------------------------------------------- */
  function handleResize() {
    const rect = container.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    state.dpr = dpr;
    state.viewportWidth = Math.max(1, Math.round(rect.width));
    state.viewportHeight = Math.max(1, Math.round(rect.height));

    canvas.width = Math.round(state.viewportWidth * dpr);
    canvas.height = Math.round(state.viewportHeight * dpr);

    // Map logical coordinate space (960x540) to the physical canvas size
    const scaleX = canvas.width / CONFIG.logicalWidth;
    const scaleY = canvas.height / CONFIG.logicalHeight;
    ctx.setTransform(scaleX, 0, 0, scaleY, 0, 0);
  }

  /* --------------------------------------------------------------------------
   * Core Loop (Update & Render)
   * -------------------------------------------------------------------------- */
  function update(_deltaTime) {
    // Gameplay logic will be added here.
  }

  function render() {
    const { logicalWidth, logicalHeight } = CONFIG;

    // Clear frame
    ctx.fillStyle = CONFIG.backgroundColor;
    ctx.fillRect(0, 0, logicalWidth, logicalHeight);

    // Subtle placeholder border frame inside canvas
    ctx.strokeStyle = 'rgba(63, 184, 147, 0.25)';
    ctx.lineWidth = 2;
    ctx.strokeRect(24, 24, logicalWidth - 48, logicalHeight - 48);

    // Title placeholder
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    ctx.fillStyle = CONFIG.accentColor;
    ctx.font = '600 32px system-ui, -apple-system, sans-serif';
    ctx.fillText('G1415 Jade Anemometer', logicalWidth / 2, logicalHeight / 2 - 14);

    ctx.fillStyle = CONFIG.mutedTextColor;
    ctx.font = '400 16px system-ui, -apple-system, sans-serif';
    ctx.fillText('Canvas initialized — ready for development', logicalWidth / 2, logicalHeight / 2 + 22);
  }

  function loop(timestamp) {
    const deltaTime = state.lastTimestamp
      ? Math.min((timestamp - state.lastTimestamp) / 1000, 0.05)
      : 0;
    state.lastTimestamp = timestamp;

    update(deltaTime);
    render();

    state.rafId = window.requestAnimationFrame(loop);
  }

  /* --------------------------------------------------------------------------
   * Initialization
   * -------------------------------------------------------------------------- */
  function init() {
    handleResize();
    window.addEventListener('resize', handleResize);
    state.rafId = window.requestAnimationFrame(loop);
  }

  init();
})();

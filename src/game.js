(() => {
  const canvas = document.getElementById('game-canvas');
  const ctx = canvas.getContext('2d');

  // UI Elements
  const scoreEl = document.getElementById('score');
  const shardsEl = document.getElementById('shards');
  const highScoreEl = document.getElementById('high-score');
  const finalScoreEl = document.getElementById('final-score-value');
  const gameoverStatusEl = document.getElementById('gameover-status-value');
  const gameoverBlockedEl = document.getElementById('gameover-blocked-value');
  const healthBarEl = document.getElementById('health-bar');
  const healthTextEl = document.getElementById('health-text');
  const timerEl = document.getElementById('timer');
  const energyBarEl = document.getElementById('energy-bar');
  const energyTextEl = document.getElementById('energy-text');
  const levelEl = document.getElementById('level');

  // Overlays
  const startScreen = document.getElementById('start-screen');
  const instructionsScreen = document.getElementById('instructions-screen');
  const settingsScreen = document.getElementById('settings-screen');
  const exitScreen = document.getElementById('exit-screen');
  const pauseScreen = document.getElementById('pause-screen');
  const victoryScreen = document.getElementById('victory-screen');
  const victoryScoreEl = document.getElementById('victory-score-value');
  const gameOverScreen = document.getElementById('game-over-screen');

  // Menu Buttons
  const startBtn = document.getElementById('start-btn');
  const instructionsBtn = document.getElementById('instructions-btn');
  const settingsBtn = document.getElementById('settings-btn');
  const exitBtn = document.getElementById('exit-btn');
  const instructionsBackBtn = document.getElementById('instructions-back-btn');
  const settingsBackBtn = document.getElementById('settings-back-btn');
  const reconnectMenuBtn = document.getElementById('reconnect-menu-btn');
  const nextLevelBtn = document.getElementById('next-level-btn');
  const victoryMenuBtn = document.getElementById('victory-menu-btn');
  const restartBtn = document.getElementById('restart-btn');
  const gameoverMenuBtn = document.getElementById('gameover-menu-btn');

  // Settings Controls
  const difficultySelect = document.getElementById('setting-difficulty');
  const glowToggle = document.getElementById('setting-glow');
  const resetScoreBtn = document.getElementById('reset-score-btn');

  // Game Constants
  const GROUND_Y = canvas.height - 64;
  const GRAVITY = 2100;
  const JUMP_FORCE = -740;
  const BASE_SPEED = 380;
  const MAX_SPEED = 860;
  const SPEED_ACCEL = 12;

  const DIFFICULTY_MULTIPLIERS = {
    easy: 0.85,
    normal: 1.0,
    hard: 1.25,
  };

  // Game State
  const STATE = {
    MENU: 'MENU',
    PLAYING: 'PLAYING',
    PAUSED: 'PAUSED',
    GAME_OVER: 'GAME_OVER',
  };

  let currentState = STATE.MENU;
  let lastTime = 0;
  let speed = BASE_SPEED;
  let score = 0;
  let shardCount = 0;
  let health = 100;
  let elapsedTime = 0;
  let level2TimeLeft = 45;
  let level = 1;
  let invulnTimer = 0;
  let damageFlashTimer = 0;
  let screenShakeTimer = 0;
  let trainingMode = false;
  let trainingMoved = false;
  let trainingBlocks = 0;
  let trainingCompleteTimer = 0;
  let highScore = Number(localStorage.getItem('firewallRunnerHighScore') || 0);
  let gridOffset = 0;
  let spawnTimer = 0;
  let shardTimer = 0;
  let glowEnabled = true;
  let difficulty = 'normal';

  highScoreEl.textContent = Math.floor(highScore);

  function showOverlay(overlay) {
    [startScreen, instructionsScreen, settingsScreen, exitScreen, pauseScreen, victoryScreen, gameOverScreen].forEach((el) => {
      if (el) el.classList.remove('active');
    });
    if (overlay) overlay.classList.add('active');
  }

  // Cyber Web Audio Synthesizer (background music + SFX)
  const CyberAudio = (() => {
    let ctx = null;
    let musicTimer = null;
    let beat = 0;
    const enabled = true;
    const bassNotes = [55, 55, 65.41, 73.42, 55, 55, 82.41, 73.42]; // A1 cyber bassline

    function ensure() {
      if (!ctx && (window.AudioContext || window.webkitAudioContext)) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        ctx = new AudioCtx();
      }
      if (ctx && ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
      return ctx;
    }

    function tone(freq, duration, type = 'sine', volume = 0.08, endFreq = null) {
      if (!enabled) return;
      const ac = ensure();
      if (!ac) return;
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, ac.currentTime);
      if (endFreq !== null) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), ac.currentTime + duration);
      }
      gain.gain.setValueAtTime(volume, ac.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + duration);
      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start();
      osc.stop(ac.currentTime + duration);
    }

    return {
      startMusic() {
        if (!enabled || musicTimer) return;
        ensure();
        musicTimer = setInterval(() => {
          const note = bassNotes[beat % bassNotes.length];
          tone(note, 0.22, 'sawtooth', 0.032, note * 0.96);
          if (beat % 2 === 0) {
            tone(note * 4, 0.08, 'square', 0.012);
          }
          beat++;
        }, 210);
      },
      stopMusic() {
        if (musicTimer) {
          clearInterval(musicTimer);
          musicTimer = null;
        }
      },
      jump() {
        tone(220, 0.14, 'triangle', 0.08, 480);
      },
      slide() {
        tone(180, 0.11, 'sawtooth', 0.05, 95);
      },
      shield() {
        tone(340, 0.18, 'sine', 0.09, 680);
      },
      block() {
        tone(520, 0.1, 'square', 0.07, 920);
        setTimeout(() => tone(780, 0.12, 'triangle', 0.06, 1100), 40);
      },
      damage() {
        tone(160, 0.24, 'sawtooth', 0.11, 52);
      },
      victory() {
        this.stopMusic();
        tone(523.25, 0.14, 'triangle', 0.09);
        setTimeout(() => tone(659.25, 0.14, 'triangle', 0.09), 120);
        setTimeout(() => tone(783.99, 0.28, 'triangle', 0.1), 240);
      },
      defeat() {
        this.stopMusic();
        tone(240, 0.22, 'sawtooth', 0.09, 140);
        setTimeout(() => tone(150, 0.35, 'sawtooth', 0.1, 65), 180);
      },
    };
  })();

  // Held movement keys for smooth horizontal control
  const keys = {
    left: false,
    right: false,
  };

  // Player — Futuristic Cyber Security Runner
  const player = {
    x: 110,
    y: GROUND_Y - 56,
    width: 34,
    height: 56,
    normalHeight: 56,
    slideHeight: 28,
    vx: 0,
    vy: 0,
    maxMoveSpeed: 340,
    jumpsLeft: 2,
    isSliding: false,
    shieldActive: false,
    shieldTimer: 0,
    shieldCooldown: 0,
    runCycle: 0,
    trail: [],
    color: '#00f3ff',

    reset() {
      this.x = 110;
      this.height = this.normalHeight;
      this.y = GROUND_Y - this.height;
      this.vx = 0;
      this.vy = 0;
      this.jumpsLeft = 2;
      this.isSliding = false;
      this.shieldActive = false;
      this.shieldTimer = 0;
      this.shieldCooldown = 0;
      this.runCycle = 0;
      this.trail = [];
    },

    activateShield() {
      if (!this.shieldActive && this.shieldCooldown <= 0) {
        this.shieldActive = true;
        // Shorter reaction window in Level 2+
        this.shieldTimer = level >= 2 ? 1.15 : 1.6;
        this.shieldCooldown = level >= 2 ? 2.6 : 3.0;
        CyberAudio.shield();
        spawnParticles(this.x + this.width / 2, this.y + this.height / 2, '#00f3ff', 10);
      }
    },

    // Forgiving inner collision boundary
    getHitbox() {
      const padX = 6;
      const padTop = this.isSliding ? 4 : 6;
      const padBottom = 2;
      return {
        x: this.x + padX,
        y: this.y + padTop,
        width: this.width - padX * 2,
        height: this.height - padTop - padBottom,
      };
    },

    // Exact circle boundary matching the rendered Firewall Shield dome
    getShieldCircle() {
      return {
        x: this.x + this.width / 2,
        y: this.y + this.height / 2,
        radius: this.isSliding ? 28 : 38,
      };
    },

    jump() {
      if (this.jumpsLeft > 0) {
        this.isSliding = false;
        this.height = this.normalHeight;
        this.vy = JUMP_FORCE;
        this.jumpsLeft--;
        CyberAudio.jump();
        spawnParticles(this.x + this.width / 2, this.y + this.height, '#00f3ff', 8);
      }
    },

    slide(active) {
      if (active && !this.isSliding) {
        this.isSliding = true;
        this.height = this.slideHeight;
        CyberAudio.slide();
        if (this.y + this.normalHeight >= GROUND_Y - 2) {
          this.y = GROUND_Y - this.slideHeight;
        } else {
          this.vy = Math.max(this.vy, 550);
        }
      } else if (!active && this.isSliding) {
        this.isSliding = false;
        const bottom = this.y + this.height;
        this.height = this.normalHeight;
        this.y = bottom - this.height;
      }
    },

    update(dt) {
      // Smooth horizontal movement with acceleration / deceleration
      const inputX = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
      const targetVx = inputX * this.maxMoveSpeed;
      const smoothing = inputX !== 0 ? 14 : 11;
      this.vx += (targetVx - this.vx) * Math.min(1, smoothing * dt);
      this.x += this.vx * dt;

      // Prevent leaving screen horizontally
      const minX = 12;
      const maxX = canvas.width - this.width - 12;
      if (this.x < minX) {
        this.x = minX;
        this.vx = 0;
      } else if (this.x > maxX) {
        this.x = maxX;
        this.vx = 0;
      }

      this.vy += GRAVITY * dt;
      this.y += this.vy * dt;

      // Prevent leaving screen vertically
      if (this.y < 0) {
        this.y = 0;
        if (this.vy < 0) this.vy = 0;
      }

      if (this.y + this.height >= GROUND_Y) {
        this.y = GROUND_Y - this.height;
        this.vy = 0;
        this.jumpsLeft = 2;
        this.runCycle += dt * (speed / 32);
      } else {
        this.runCycle += dt * 4;
      }

      if (this.shieldActive) {
        this.shieldTimer -= dt;
        if (this.shieldTimer <= 0) {
          this.shieldActive = false;
          this.shieldTimer = 0;
        }
      } else if (this.shieldCooldown > 0) {
        this.shieldCooldown = Math.max(0, this.shieldCooldown - dt);
      }

      // Smooth glowing trail behind the runner
      this.trail.unshift({
        x: this.x + 8,
        y: this.y + (this.isSliding ? 10 : 18),
      });
      if (this.trail.length > 8) this.trail.pop();
      for (const pt of this.trail) {
        pt.x -= speed * dt * 0.65;
      }
    },

    draw(ctx) {
      const cx = this.x + this.width / 2;
      const bottomY = this.y + this.height;
      const onGround = bottomY >= GROUND_Y - 2;
      const stride = Math.sin(this.runCycle);

      ctx.save();

      // Cyber scarf / energy ribbon trail
      if (this.trail.length > 1) {
        ctx.beginPath();
        ctx.moveTo(cx - 4, this.y + (this.isSliding ? 10 : 18));
        for (const pt of this.trail) {
          ctx.lineTo(pt.x, pt.y);
        }
        ctx.strokeStyle = 'rgba(0, 243, 255, 0.5)';
        ctx.lineWidth = 4;
        ctx.lineCap = 'round';
        if (glowEnabled) {
          ctx.shadowColor = '#00f3ff';
          ctx.shadowBlur = 10;
        }
        ctx.stroke();
      }

      if (glowEnabled) {
        ctx.shadowColor = this.color;
        ctx.shadowBlur = 12;
      }

      if (this.isSliding) {
        // Low-profile cyber slide pose
        ctx.fillStyle = '#0a192f';
        ctx.strokeStyle = this.color;
        ctx.lineWidth = 2;
        ctx.fillRect(this.x + 2, this.y + 8, this.width - 2, 16);
        ctx.strokeRect(this.x + 2, this.y + 8, this.width - 2, 16);

        // Helmet & visor
        ctx.fillStyle = '#102a43';
        ctx.beginPath();
        ctx.arc(this.x + 12, this.y + 10, 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = this.color;
        ctx.fillRect(this.x + 13, this.y + 7, 9, 4);
      } else {
        // Legs (animated running stride or airborne tuck)
        const legSwing = onGround ? stride * 10 : 7;
        ctx.strokeStyle = '#7dd3fc';
        ctx.lineWidth = 5;
        ctx.lineCap = 'round';

        // Back leg
        ctx.beginPath();
        ctx.moveTo(cx, this.y + 34);
        ctx.lineTo(cx - legSwing, bottomY - 2);
        ctx.stroke();

        // Front leg
        ctx.beginPath();
        ctx.moveTo(cx, this.y + 34);
        ctx.lineTo(cx + legSwing, bottomY - 2);
        ctx.stroke();

        // Armored torso (leaning forward slightly)
        ctx.fillStyle = '#0a192f';
        ctx.strokeStyle = this.color;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(cx - 8, this.y + 18);
        ctx.lineTo(cx + 10, this.y + 18);
        ctx.lineTo(cx + 7, this.y + 37);
        ctx.lineTo(cx - 9, this.y + 37);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Chest core emblem
        ctx.fillStyle = this.color;
        ctx.fillRect(cx - 1, this.y + 23, 6, 8);

        // Front arm swing
        ctx.strokeStyle = this.color;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(cx + 2, this.y + 21);
        ctx.lineTo(cx + 2 - legSwing * 0.8, this.y + 33);
        ctx.stroke();

        // Cyber helmet
        ctx.fillStyle = '#102a43';
        ctx.strokeStyle = this.color;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(cx + 2, this.y + 10, 9.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Glowing visor
        ctx.fillStyle = '#00f3ff';
        ctx.fillRect(cx + 3, this.y + 7, 9, 4.5);
      }

      // Firewall Shield Dome
      if (this.shieldActive) {
        const shieldY = this.y + this.height / 2;
        const radius = this.isSliding ? 28 : 38;
        ctx.beginPath();
        ctx.arc(cx, shieldY, radius, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(0, 243, 255, 0.14)';
        ctx.fill();
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = '#00f3ff';
        if (glowEnabled) {
          ctx.shadowColor = '#00f3ff';
          ctx.shadowBlur = 18;
        }
        ctx.stroke();
      }

      ctx.restore();
    },
  };

  // Entities
  let obstacles = [];
  let shards = [];
  let particles = [];
  let checkpoints = [];
  let enemies = [];
  let powerups = [];
  let floatingTexts = [];
  let blockedCount = 0;
  let blockStreak = 0;
  let checkpointTimer = 6.0;
  let checkpointIndex = 0;
  let enemyTimer = 3.2;
  let powerupTimer = 7.5;

  // Cyber Network Background (glowing nodes + digital particles)
  const NODE_COUNT = 26;
  const DIGITAL_PARTICLE_COUNT = 38;
  const networkNodes = Array.from({ length: NODE_COUNT }, () => ({
    x: Math.random() * canvas.width,
    y: Math.random() * (GROUND_Y - 24),
    vx: -18 - Math.random() * 28,
    vy: (Math.random() - 0.5) * 16,
    radius: 2 + Math.random() * 2.5,
    pulse: Math.random() * Math.PI * 2,
  }));

  const digitalParticles = Array.from({ length: DIGITAL_PARTICLE_COUNT }, () => ({
    x: Math.random() * canvas.width,
    y: Math.random() * GROUND_Y,
    size: 1.5 + Math.random() * 2,
    speedX: -35 - Math.random() * 55,
    speedY: -10 - Math.random() * 22,
    alpha: 0.25 + Math.random() * 0.55,
  }));

  function updateBackground(dt) {
    gridOffset = (gridOffset + speed * 0.5 * dt) % 40;

    for (const node of networkNodes) {
      node.x += node.vx * dt;
      node.y += node.vy * dt;
      node.pulse += dt * 2.5;

      if (node.x < -20) {
        node.x = canvas.width + 20;
        node.y = Math.random() * (GROUND_Y - 24);
      }
      if (node.y < 10 || node.y > GROUND_Y - 16) {
        node.vy *= -1;
      }
    }

    for (const dp of digitalParticles) {
      dp.x += dp.speedX * dt;
      dp.y += dp.speedY * dt;

      if (dp.x < -10) dp.x = canvas.width + 10;
      if (dp.y < -10) dp.y = GROUND_Y - 4;
    }
  }

  function spawnObstacle() {
    if (level >= 2) {
      const roll = Math.random();
      if (roll < 0.28) {
        // Moving vertical firewall barrier
        const baseY = GROUND_Y - 120;
        obstacles.push({
          type: 'moving_barrier',
          x: canvas.width + 40,
          y: baseY,
          baseY,
          width: 24,
          height: 68,
          phase: Math.random() * Math.PI * 2,
          color: '#ff2a6d',
        });
        return;
      }
      if (roll < 0.56) {
        // Rotating laser obstacle
        obstacles.push({
          type: 'rotating_spinner',
          x: canvas.width + 50,
          y: GROUND_Y - 92,
          width: 56,
          height: 56,
          angle: Math.random() * Math.PI * 2,
          color: '#ff007f',
        });
        return;
      }
      if (roll < 0.78) {
        // Dynamic pulsing network block
        obstacles.push({
          type: 'dynamic_block',
          x: canvas.width + 40,
          y: GROUND_Y - 56,
          baseHeight: 46,
          width: 34,
          height: 46,
          phase: Math.random() * Math.PI * 2,
          color: '#ff5500',
        });
        return;
      }
    }

    const isHighGate = Math.random() < 0.35;
    if (isHighGate) {
      obstacles.push({
        type: 'high_gate',
        x: canvas.width + 40,
        y: GROUND_Y - 96,
        width: 36,
        height: 62,
        color: '#ff0055',
      });
    } else {
      const height = 38 + Math.random() * 34;
      obstacles.push({
        type: 'ground_barrier',
        x: canvas.width + 40,
        y: GROUND_Y - height,
        width: 28 + Math.random() * 14,
        height,
        color: '#ff0055',
      });
    }
  }

  function spawnShard() {
    const heightOffset = Math.random() < 0.5 ? 36 : 95;
    shards.push({
      x: canvas.width + 40,
      y: GROUND_Y - heightOffset,
      radius: 9,
      color: '#ffb800',
    });
  }

  function spawnEnemy() {
    const types = ['drone', 'crawler', 'seeker'];
    const type = types[Math.floor(Math.random() * types.length)];
    const levelBoost = level >= 2 ? 1.28 : 1;

    if (type === 'drone') {
      const baseY = GROUND_Y - (85 + Math.random() * 90);
      enemies.push({
        type,
        x: canvas.width + 50,
        y: baseY,
        baseY,
        width: 30,
        height: 30,
        speedMult: 1.15 * levelBoost,
        phase: Math.random() * Math.PI * 2,
        color: '#ff1f4b',
      });
    } else if (type === 'crawler') {
      enemies.push({
        type,
        x: canvas.width + 50,
        y: GROUND_Y - 32,
        baseY: GROUND_Y - 32,
        width: 34,
        height: 32,
        speedMult: 1.35 * levelBoost,
        phase: Math.random() * Math.PI * 2,
        color: '#ff003c',
      });
    } else {
      const startY = GROUND_Y - 110;
      enemies.push({
        type,
        x: canvas.width + 50,
        y: startY,
        baseY: startY,
        width: 28,
        height: 24,
        speedMult: 1.05 * levelBoost,
        phase: Math.random() * Math.PI * 2,
        color: '#ff3366',
      });
    }
  }

  function spawnPowerup() {
    const types = ['energy', 'protection', 'bonus'];
    const type = types[Math.floor(Math.random() * types.length)];
    const colorMap = {
      energy: '#00f3ff',
      protection: '#00ffaa',
      bonus: '#ffd700',
    };
    const heightOffset = Math.random() < 0.5 ? 52 : 112;
    powerups.push({
      type,
      x: canvas.width + 40,
      y: GROUND_Y - heightOffset,
      radius: 13,
      pulse: 0,
      color: colorMap[type],
    });
  }

  function spawnCheckpoint() {
    checkpointIndex++;
    checkpoints.push({
      x: canvas.width + 60,
      width: 18,
      id: checkpointIndex,
      reached: false,
      pulse: 0,
    });
  }

  function spawnFloatingText(x, y, text, color = '#00f3ff') {
    floatingTexts.push({
      x,
      y,
      text,
      color,
      life: 0.9,
      maxLife: 0.9,
    });
  }

  function spawnParticles(x, y, color, count = 10) {
    for (let i = 0; i < count; i++) {
      particles.push({
        x,
        y,
        vx: (Math.random() - 0.5) * 260,
        vy: (Math.random() - 0.5) * 260,
        life: 0.35 + Math.random() * 0.25,
        maxLife: 0.6,
        size: 2 + Math.random() * 3,
        color,
      });
    }
  }

  function rectsOverlap(a, b) {
    return (
      a.x < b.x + b.width &&
      a.x + a.width > b.x &&
      a.y < b.y + b.height &&
      a.y + a.height > b.y
    );
  }

  function circleRectOverlap(circle, rect) {
    const closestX = Math.max(rect.x, Math.min(circle.x, rect.x + rect.width));
    const closestY = Math.max(rect.y, Math.min(circle.y, rect.y + rect.height));
    const dx = circle.x - closestX;
    const dy = circle.y - closestY;
    return dx * dx + dy * dy < circle.radius * circle.radius;
  }

  function formatTime(sec) {
    const total = Math.floor(sec);
    const m = String(Math.floor(total / 60)).padStart(2, '0');
    const s = String(total % 60).padStart(2, '0');
    return `${m}:${s}`;
  }

  function updateHud() {
    scoreEl.textContent = Math.floor(score);
    shardsEl.textContent = shardCount;
    timerEl.textContent = level === 2 ? formatTime(Math.max(0, level2TimeLeft)) : formatTime(elapsedTime);
    levelEl.textContent = level;

    const clampedHealth = Math.max(0, Math.min(100, Math.round(health)));
    healthBarEl.style.width = `${clampedHealth}%`;
    healthTextEl.textContent = `${clampedHealth}%`;

    let energyPct = 100;
    let energyLabel = 'READY';
    if (player.shieldActive) {
      energyPct = Math.max(0, (player.shieldTimer / 1.6) * 100);
      energyLabel = 'ACTIVE';
    } else if (player.shieldCooldown > 0) {
      energyPct = Math.max(0, ((3.0 - player.shieldCooldown) / 3.0) * 100);
      energyLabel = `${Math.round(energyPct)}%`;
    }
    energyBarEl.style.width = `${energyPct}%`;
    energyTextEl.textContent = energyLabel;
  }

  function applyDamage(amount) {
    if (invulnTimer > 0) return;
    health = Math.max(0, health - amount);
    invulnTimer = 0.8;
    damageFlashTimer = 0.35;
    screenShakeTimer = 0.25;
    CyberAudio.damage();
    spawnParticles(player.x + player.width / 2, player.y + player.height / 2, '#ff0055', 14);
    spawnFloatingText(player.x + player.width / 2, player.y - 10, `-${amount} HP`, '#ff0055');
    updateHud();
    if (health <= 0) {
      triggerGameOver();
    }
  }

  function startGame() {
    const mult = DIFFICULTY_MULTIPLIERS[difficulty] || 1;
    currentState = STATE.PLAYING;
    speed = BASE_SPEED * mult;
    score = 0;
    shardCount = 0;
    health = 100;
    elapsedTime = 0;
    level = 1;
    invulnTimer = 0;
    damageFlashTimer = 0;
    screenShakeTimer = 0;
    trainingMode = true;
    trainingMoved = false;
    trainingBlocks = 0;
    trainingCompleteTimer = 0;
    spawnTimer = 0.8;
    shardTimer = 1.1;
    obstacles = [];
    shards = [];
    particles = [];
    checkpoints = [];
    enemies = [];
    powerups = [];
    floatingTexts = [];
    blockedCount = 0;
    blockStreak = 0;
    checkpointTimer = 6.0;
    checkpointIndex = 0;
    enemyTimer = 3.2;
    powerupTimer = 7.5;
    player.reset();

    updateHud();
    CyberAudio.startMusic();
    showOverlay(null);
  }

  function returnToMenu() {
    currentState = STATE.MENU;
    CyberAudio.stopMusic();
    obstacles = [];
    shards = [];
    particles = [];
    checkpoints = [];
    enemies = [];
    powerups = [];
    floatingTexts = [];
    blockedCount = 0;
    blockStreak = 0;
    checkpointTimer = 6.0;
    checkpointIndex = 0;
    enemyTimer = 3.2;
    powerupTimer = 7.5;
    player.reset();
    showOverlay(startScreen);
  }

  function triggerGameOver() {
    currentState = STATE.GAME_OVER;
    CyberAudio.defeat();
    spawnParticles(player.x + player.width / 2, player.y + player.height / 2, '#ff0055', 24);

    const finalScore = Math.floor(score);
    if (finalScore > highScore) {
      highScore = finalScore;
      localStorage.setItem('firewallRunnerHighScore', highScore);
      highScoreEl.textContent = highScore;
    }

    finalScoreEl.textContent = finalScore;
    if (gameoverStatusEl) gameoverStatusEl.textContent = `FAILED (LVL ${level})`;
    if (gameoverBlockedEl) gameoverBlockedEl.textContent = blockedCount;
    showOverlay(gameOverScreen);
  }

  function update(dt) {
    updateBackground(dt);

    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
      if (p.life <= 0) {
        particles.splice(i, 1);
      }
    }

    for (let i = floatingTexts.length - 1; i >= 0; i--) {
      const ft = floatingTexts[i];
      ft.y -= 42 * dt;
      ft.life -= dt;
      if (ft.life <= 0) {
        floatingTexts.splice(i, 1);
      }
    }

    if (currentState !== STATE.PLAYING) return;

    const mult = DIFFICULTY_MULTIPLIERS[difficulty] || 1;
    if (invulnTimer > 0) invulnTimer = Math.max(0, invulnTimer - dt);
    if (damageFlashTimer > 0) damageFlashTimer = Math.max(0, damageFlashTimer - dt);
    if (screenShakeTimer > 0) screenShakeTimer = Math.max(0, screenShakeTimer - dt);

    // Level 1: Single-screen Training Level (no time pressure)
    if (trainingMode) {
      player.update(dt);
      if (Math.abs(player.vx) > 40) {
        trainingMoved = true;
      }

      if (trainingMoved && trainingBlocks < 2 && enemies.length === 0) {
        enemies.push({
          type: 'drone',
          x: canvas.width - 40,
          y: GROUND_Y - 62,
          baseY: GROUND_Y - 62,
          width: 30,
          height: 30,
          speedMult: 0.45,
          phase: 0,
          color: '#ff1f4b',
        });
      }

      const hitbox = player.getHitbox();
      const shieldCircle = player.shieldActive ? player.getShieldCircle() : null;

      for (let i = enemies.length - 1; i >= 0; i--) {
        const en = enemies[i];
        en.phase += dt * 4;
        en.x -= 150 * dt;
        en.y = en.baseY + Math.sin(en.phase) * 14;

        const enBox = {
          x: en.x + 3,
          y: en.y + 3,
          width: en.width - 6,
          height: en.height - 6,
        };

        if (shieldCircle && circleRectOverlap(shieldCircle, enBox)) {
          trainingBlocks++;
          score += 50;
          CyberAudio.block();
          spawnParticles(en.x + en.width / 2, en.y + en.height / 2, '#00f3ff', 14);
          spawnFloatingText(en.x + en.width / 2, en.y - 8, 'BLOCKED! +50', '#00ffaa');
          enemies.splice(i, 1);
          continue;
        }

        if (rectsOverlap(hitbox, enBox) || en.x + en.width < -20) {
          if (rectsOverlap(hitbox, enBox)) {
            spawnFloatingText(player.x + 20, player.y - 12, 'TRY [SPACE]!', '#ffb800');
          }
          enemies.splice(i, 1);
        }
      }

      if (trainingMoved && trainingBlocks >= 2) {
        trainingCompleteTimer += dt;
        if (trainingCompleteTimer >= 1.4) {
          trainingMode = false;
          level = 2;
          spawnFloatingText(canvas.width / 2, 110, 'LEVEL 2: MAINFRAME ACTIVE', '#00f3ff');
        }
      }

      updateHud();
      return;
    }

    elapsedTime += dt;
    if (level === 2) {
      level2TimeLeft -= dt;
      if (level2TimeLeft <= 0) {
        level2TimeLeft = 0;
        triggerGameOver();
        return;
      }
      if (elapsedTime >= 45) {
        level = 3 + Math.floor((elapsedTime - 45) / 20);
      }
    } else if (level >= 3) {
      level = 3 + Math.floor((elapsedTime - 45) / 20);
    }

    const levelSpeedBoost = level >= 2 ? 1.18 : 1;
    speed = Math.min(MAX_SPEED * mult * levelSpeedBoost, speed + SPEED_ACCEL * mult * levelSpeedBoost * dt);
    score += (speed * dt) / 10;
    updateHud();

    player.update(dt);

    spawnTimer -= dt;
    if (spawnTimer <= 0) {
      spawnObstacle();
      if (level >= 2 && Math.random() < 0.35) {
        spawnObstacle();
      }
      const baseGap = level === 2 ? 0.72 : 1.35;
      const minGap = Math.max(0.36, baseGap - (speed - BASE_SPEED) / 900);
      spawnTimer = minGap + Math.random() * (level === 2 ? 0.35 : 0.7);
    }

    shardTimer -= dt;
    if (shardTimer <= 0) {
      spawnShard();
      shardTimer = 1.2 + Math.random() * 1.4;
    }

    checkpointTimer -= dt;
    if (checkpointTimer <= 0) {
      spawnCheckpoint();
      checkpointTimer = 6.5;
    }

    enemyTimer -= dt;
    if (enemyTimer <= 0) {
      spawnEnemy();
      if (level >= 2 && Math.random() < 0.7) {
        spawnEnemy();
      }
      const enemyGap = level === 2 ? 1.8 : 3.8;
      enemyTimer = Math.max(0.95, enemyGap - (speed - BASE_SPEED) / 500) + Math.random() * 0.55;
    }

    for (let i = checkpoints.length - 1; i >= 0; i--) {
      const cp = checkpoints[i];
      cp.x -= speed * dt;
      cp.pulse += dt * 5;

      if (!cp.reached && player.x + player.width >= cp.x) {
        cp.reached = true;
        const cpBonus = 50 + cp.id * 10;
        score += cpBonus;
        spawnParticles(cp.x + cp.width / 2, GROUND_Y - 56, '#00ffaa', 16);
        spawnFloatingText(cp.x, GROUND_Y - 148, `+${cpBonus} CHK-${cp.id}`, '#00ffaa');
      }

      if (cp.x + 80 < -40) {
        checkpoints.splice(i, 1);
      }
    }

    const hitbox = player.getHitbox();
    const shieldCircle = player.shieldActive ? player.getShieldCircle() : null;

    // Accurate network obstacle collision (player hitbox + slight inset on obstacle)
    for (let i = obstacles.length - 1; i >= 0; i--) {
      const obs = obstacles[i];
      obs.x -= speed * dt;

      if (obs.type === 'moving_barrier') {
        obs.phase += dt * 3.2;
        obs.y = obs.baseY + Math.sin(obs.phase) * 48;
      } else if (obs.type === 'rotating_spinner') {
        obs.angle += dt * 4.2;
      } else if (obs.type === 'dynamic_block') {
        obs.phase += dt * 4.0;
        obs.height = obs.baseHeight + Math.sin(obs.phase) * 20;
        obs.y = GROUND_Y - obs.height;
      }

      const obsBox = {
        x: obs.x + 2,
        y: obs.y + 2,
        width: Math.max(4, obs.width - 4),
        height: Math.max(4, obs.height - 4),
      };

      if (rectsOverlap(hitbox, obsBox)) {
        applyDamage(35);
        obstacles.splice(i, 1);
        if (currentState !== STATE.PLAYING) return;
        continue;
      }

      if (obs.x + obs.width < -20) {
        obstacles.splice(i, 1);
      }
    }

    // Update Malicious Packet Enemies with accurate shield-circle & hitbox checks
    for (let i = enemies.length - 1; i >= 0; i--) {
      const en = enemies[i];
      en.phase += dt * 6;
      en.x -= speed * en.speedMult * dt;

      if (en.type === 'drone') {
        en.y = en.baseY + Math.sin(en.phase) * 38;
      } else if (en.type === 'seeker') {
        const targetY = Math.min(GROUND_Y - en.height - 6, Math.max(24, player.y + 8));
        en.y += (targetY - en.y) * Math.min(1, dt * 1.8);
      }

      const enBox = {
        x: en.x + 3,
        y: en.y + 3,
        width: Math.max(4, en.width - 6),
        height: Math.max(4, en.height - 6),
      };

      // Check Firewall Shield dome first so packets shatter cleanly on contact with the shield edge
      if (shieldCircle && circleRectOverlap(shieldCircle, enBox)) {
        blockedCount++;
        blockStreak++;
        const blockReward = 40 + Math.min(blockStreak - 1, 5) * 15;
        score += blockReward;
        CyberAudio.block();
        spawnParticles(en.x + en.width / 2, en.y + en.height / 2, '#00f3ff', 14);
        const label = blockStreak > 1 ? `+${blockReward} BLOCK x${blockStreak}` : `+${blockReward} BLOCK`;
        spawnFloatingText(en.x + en.width / 2, en.y - 6, label, '#00f3ff');
        enemies.splice(i, 1);
        continue;
      }

      if (rectsOverlap(hitbox, enBox)) {
        applyDamage(25);
        enemies.splice(i, 1);
        if (currentState !== STATE.PLAYING) return;
        continue;
      }

      if (en.x + en.width < -30) {
        enemies.splice(i, 1);
      }
    }

    for (let i = shards.length - 1; i >= 0; i--) {
      const s = shards[i];
      s.x -= speed * dt;

      if (circleRectOverlap(s, hitbox)) {
        shardCount++;
        score += 25;
        shardsEl.textContent = shardCount;
        spawnParticles(s.x, s.y, '#ffb800', 10);
        shards.splice(i, 1);
        continue;
      }

      if (s.x + s.radius < -20) {
        shards.splice(i, 1);
      }
    }

    // Spawn and update collectible power-ups
    powerupTimer -= dt;
    if (powerupTimer <= 0) {
      spawnPowerup();
      powerupTimer = 7.0 + Math.random() * 5.0;
    }

    for (let i = powerups.length - 1; i >= 0; i--) {
      const pu = powerups[i];
      pu.x -= speed * dt;
      pu.pulse += dt * 5;

      if (circleRectOverlap(pu, hitbox)) {
        if (pu.type === 'energy') {
          player.shieldCooldown = 0;
          spawnFloatingText(pu.x, pu.y - 12, 'ENERGY FULL!', '#00f3ff');
        } else if (pu.type === 'protection') {
          player.shieldActive = true;
          player.shieldTimer = 2.6;
          player.shieldCooldown = 0;
          invulnTimer = Math.max(invulnTimer, 2.6);
          spawnFloatingText(pu.x, pu.y - 12, 'SHIELD BOOST!', '#00ffaa');
        } else {
          score += 100;
          spawnFloatingText(pu.x, pu.y - 12, '+100 BONUS!', '#ffd700');
        }
        spawnParticles(pu.x, pu.y, pu.color, 16);
        updateHud();
        powerups.splice(i, 1);
        continue;
      }

      if (pu.x + pu.radius < -20) {
        powerups.splice(i, 1);
      }
    }
  }

  function drawBackground(ctx) {
    // Dark cyber gradient backdrop
    const bgGrad = ctx.createLinearGradient(0, 0, 0, canvas.height);
    bgGrad.addColorStop(0, '#040712');
    bgGrad.addColorStop(0.7, '#060c1f');
    bgGrad.addColorStop(1, '#08152e');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Subtle neon blue horizon glow
    const horizonGlow = ctx.createRadialGradient(
      canvas.width * 0.5,
      GROUND_Y,
      20,
      canvas.width * 0.5,
      GROUND_Y,
      canvas.width * 0.55
    );
    horizonGlow.addColorStop(0, 'rgba(0, 180, 255, 0.16)');
    horizonGlow.addColorStop(1, 'rgba(0, 180, 255, 0)');
    ctx.fillStyle = horizonGlow;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Neon blue scrolling grid
    ctx.strokeStyle = 'rgba(0, 210, 255, 0.09)';
    ctx.lineWidth = 1;

    for (let x = -gridOffset; x < canvas.width; x += 40) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, GROUND_Y);
      ctx.stroke();
    }

    for (let y = 0; y < GROUND_Y; y += 40) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(canvas.width, y);
      ctx.stroke();
    }

    // Perspective floor grid lines below GROUND_Y
    ctx.strokeStyle = 'rgba(0, 210, 255, 0.18)';
    for (let x = -gridOffset * 1.5; x < canvas.width + 120; x += 60) {
      ctx.beginPath();
      ctx.moveTo(x, GROUND_Y);
      ctx.lineTo(x - 50, canvas.height);
      ctx.stroke();
    }

    // Cyber network connections between nearby glowing nodes
    for (let i = 0; i < networkNodes.length; i++) {
      const a = networkNodes[i];
      for (let j = i + 1; j < networkNodes.length; j++) {
        const b = networkNodes[j];
        const dx = a.x - b.x;
        const dy = a.y - b.y;
        const dist = Math.hypot(dx, dy);
        if (dist < 135) {
          ctx.strokeStyle = `rgba(0, 215, 255, ${(1 - dist / 135) * 0.22})`;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
        }
      }
    }

    // Glowing nodes
    for (const node of networkNodes) {
      const alpha = 0.45 + Math.sin(node.pulse) * 0.25;
      ctx.save();
      ctx.fillStyle = `rgba(0, 238, 255, ${alpha})`;
      if (glowEnabled) {
        ctx.shadowColor = '#00e5ff';
        ctx.shadowBlur = 10;
      }
      ctx.beginPath();
      ctx.arc(node.x, node.y, node.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Floating digital particles
    for (const dp of digitalParticles) {
      ctx.fillStyle = `rgba(0, 243, 255, ${dp.alpha})`;
      ctx.fillRect(dp.x, dp.y, dp.size, dp.size);
    }

    // Glowing connected digital pathway & lanes below GROUND_Y
    const laneSpacing = 22;
    for (let l = 1; l <= 2; l++) {
      const ly = GROUND_Y + l * laneSpacing;
      ctx.save();
      ctx.strokeStyle = l === 1 ? 'rgba(0, 243, 255, 0.35)' : 'rgba(0, 180, 255, 0.22)';
      ctx.lineWidth = l === 1 ? 1.5 : 1;
      ctx.setLineDash([28, 20]);
      ctx.lineDashOffset = gridOffset * (1.2 + l * 0.35);
      ctx.beginPath();
      ctx.moveTo(0, ly);
      ctx.lineTo(canvas.width, ly);
      ctx.stroke();
      ctx.restore();
    }

    // Glowing digital lane nodes along the pathway
    const nodeSpacing = 110;
    const nodeShift = (gridOffset * 2.2) % nodeSpacing;
    for (let x = -nodeShift; x < canvas.width + nodeSpacing; x += nodeSpacing) {
      const ny = GROUND_Y + laneSpacing;
      ctx.save();
      ctx.fillStyle = '#00f3ff';
      if (glowEnabled) {
        ctx.shadowColor = '#00f3ff';
        ctx.shadowBlur = 10;
      }
      ctx.beginPath();
      ctx.arc(x, ny, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Glowing ground horizon line
    ctx.save();
    ctx.strokeStyle = '#00f3ff';
    ctx.lineWidth = 2;
    if (glowEnabled) {
      ctx.shadowColor = '#00f3ff';
      ctx.shadowBlur = 12;
    }
    ctx.beginPath();
    ctx.moveTo(0, GROUND_Y);
    ctx.lineTo(canvas.width, GROUND_Y);
    ctx.stroke();
    ctx.restore();
  }

  function render() {
    drawBackground(ctx);

    // Draw Checkpoint Gates along the network pathway
    for (const cp of checkpoints) {
      const cpColor = cp.reached ? '#00ffaa' : '#00b7ff';
      const glowRadius = 10 + Math.sin(cp.pulse) * 4;
      ctx.save();
      ctx.strokeStyle = cpColor;
      ctx.lineWidth = 2.5;
      if (glowEnabled) {
        ctx.shadowColor = cpColor;
        ctx.shadowBlur = glowRadius;
      }

      // Vertical beacon pillar
      ctx.beginPath();
      ctx.moveTo(cp.x, GROUND_Y);
      ctx.lineTo(cp.x, GROUND_Y - 120);
      ctx.stroke();

      // Top node diamond / circle
      ctx.fillStyle = cpColor;
      ctx.beginPath();
      ctx.arc(cp.x, GROUND_Y - 120, 6, 0, Math.PI * 2);
      ctx.fill();

      // Pathway anchor node
      ctx.beginPath();
      ctx.arc(cp.x, GROUND_Y + 22, 5, 0, Math.PI * 2);
      ctx.fill();

      // Checkpoint label
      ctx.shadowBlur = 0;
      ctx.font = 'bold 11px Segoe UI, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = cpColor;
      ctx.fillText(`CHK-${cp.id}`, cp.x, GROUND_Y - 132);
      ctx.restore();
    }

    for (const s of shards) {
      ctx.save();
      ctx.fillStyle = s.color;
      if (glowEnabled) {
        ctx.shadowColor = s.color;
        ctx.shadowBlur = 12;
      }
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Draw Collectible Power-Ups
    for (const pu of powerups) {
      const scale = 1 + Math.sin(pu.pulse) * 0.12;
      ctx.save();
      ctx.translate(pu.x, pu.y);
      ctx.scale(scale, scale);
      if (glowEnabled) {
        ctx.shadowColor = pu.color;
        ctx.shadowBlur = 16;
      }
      ctx.fillStyle = 'rgba(5, 10, 24, 0.9)';
      ctx.strokeStyle = pu.color;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, pu.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.shadowBlur = 0;
      ctx.fillStyle = pu.color;
      ctx.font = 'bold 12px Segoe UI, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const icon = pu.type === 'energy' ? '⚡' : pu.type === 'protection' ? '🛡' : '+';
      ctx.fillText(icon, 0, 1);
      ctx.restore();
    }

    for (const obs of obstacles) {
      ctx.save();
      ctx.fillStyle = obs.color;
      if (glowEnabled) {
        ctx.shadowColor = obs.color;
        ctx.shadowBlur = 14;
      }

      if (obs.type === 'rotating_spinner') {
        const ocx = obs.x + obs.width / 2;
        const ocy = obs.y + obs.height / 2;
        ctx.translate(ocx, ocy);
        ctx.rotate(obs.angle);
        ctx.fillRect(-obs.width / 2, -6, obs.width, 12);
        ctx.fillRect(-6, -obs.height / 2, 12, obs.height);
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(0, 0, 6, 0, Math.PI * 2);
        ctx.fill();
      } else if (obs.type === 'dynamic_block') {
        ctx.fillRect(obs.x, obs.y, obs.width, obs.height);
        ctx.strokeStyle = '#ffbb88';
        ctx.lineWidth = 2;
        ctx.strokeRect(obs.x + 3, obs.y + 3, obs.width - 6, Math.max(4, obs.height - 6));
      } else if (obs.type === 'moving_barrier') {
        ctx.fillRect(obs.x, obs.y, obs.width, obs.height);
        ctx.fillStyle = '#ffccd9';
        ctx.fillRect(obs.x + 6, obs.y + 6, obs.width - 12, obs.height - 12);
      } else {
        ctx.fillRect(obs.x, obs.y, obs.width, obs.height);
      }

      ctx.restore();
    }

    // Draw Red Malicious Packet Enemies
    for (const en of enemies) {
      const ecx = en.x + en.width / 2;
      const ecy = en.y + en.height / 2;
      ctx.save();
      if (glowEnabled) {
        ctx.shadowColor = en.color;
        ctx.shadowBlur = 14;
      }

      if (en.type === 'drone') {
        ctx.translate(ecx, ecy);
        ctx.rotate(en.phase * 0.45);
        ctx.fillStyle = '#2a040e';
        ctx.strokeStyle = en.color;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, -15);
        ctx.lineTo(15, 0);
        ctx.lineTo(0, 15);
        ctx.lineTo(-15, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = en.color;
        ctx.beginPath();
        ctx.arc(0, 0, 5 + Math.sin(en.phase * 2) * 1.5, 0, Math.PI * 2);
        ctx.fill();
      } else if (en.type === 'crawler') {
        ctx.fillStyle = '#2a040e';
        ctx.strokeStyle = en.color;
        ctx.lineWidth = 2;
        ctx.fillRect(en.x, en.y, en.width, en.height);
        ctx.strokeRect(en.x, en.y, en.width, en.height);

        const coreSize = 8 + Math.sin(en.phase * 1.8) * 3;
        ctx.fillStyle = en.color;
        ctx.fillRect(ecx - coreSize / 2, ecy - coreSize / 2, coreSize, coreSize);

        const glitchY = en.y + ((en.phase * 12) % en.height);
        ctx.fillStyle = 'rgba(255, 120, 150, 0.7)';
        ctx.fillRect(en.x + 2, glitchY, en.width - 4, 2);
      } else {
        ctx.fillStyle = en.color;
        ctx.beginPath();
        ctx.moveTo(en.x, ecy);
        ctx.lineTo(en.x + en.width, en.y);
        ctx.lineTo(en.x + en.width - 7, ecy);
        ctx.lineTo(en.x + en.width, en.y + en.height);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#ffccd9';
        ctx.beginPath();
        ctx.arc(en.x + 12, ecy, 3, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    }

    if (currentState !== STATE.GAME_OVER) {
      // Flicker player briefly while recovering from damage
      const showPlayer = invulnTimer <= 0 || Math.floor(invulnTimer * 18) % 2 === 0;
      if (showPlayer) {
        player.draw(ctx);
      }
    }

    // Screen-space red damage flash effect
    if (damageFlashTimer > 0) {
      ctx.save();
      const flashAlpha = (damageFlashTimer / 0.35) * 0.32;
      ctx.fillStyle = `rgba(255, 0, 60, ${flashAlpha})`;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.restore();
    }

    for (const p of particles) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x, p.y, p.size, p.size);
      ctx.restore();
    }

    // Floating score reward popups
    for (const ft of floatingTexts) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, ft.life / ft.maxLife);
      ctx.font = 'bold 14px Segoe UI, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = ft.color;
      if (glowEnabled) {
        ctx.shadowColor = ft.color;
        ctx.shadowBlur = 10;
      }
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
    }

    // Level 1 Training Prompt Banner
    if (currentState === STATE.PLAYING && trainingMode) {
      let prompt = '';
      if (!trainingMoved) {
        prompt = 'LEVEL 1 TRAINING (1/2): Move left & right with [←][→] or [A][D]';
      } else if (trainingBlocks < 2) {
        prompt = `LEVEL 1 TRAINING (2/2): Press [SPACE] to block red packets (${trainingBlocks}/2)`;
      } else {
        prompt = 'TRAINING COMPLETE! Entering Level 2...';
      }

      ctx.save();
      ctx.fillStyle = 'rgba(8, 16, 36, 0.85)';
      ctx.strokeStyle = '#00f3ff';
      ctx.lineWidth = 1.5;
      ctx.fillRect(canvas.width / 2 - 270, 20, 540, 38);
      ctx.strokeRect(canvas.width / 2 - 270, 20, 540, 38);
      ctx.font = 'bold 14px Segoe UI, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = trainingBlocks >= 2 ? '#00ffaa' : '#00f3ff';
      ctx.fillText(prompt, canvas.width / 2, 44);
      ctx.restore();
    }
  }

  function gameLoop(timestamp) {
    if (!lastTime) lastTime = timestamp;
    const dt = Math.min((timestamp - lastTime) / 1000, 0.05);
    lastTime = timestamp;

    update(dt);
    render();

    requestAnimationFrame(gameLoop);
  }

  // Input Handling
  window.addEventListener('keydown', (e) => {
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
      keys.left = true;
    } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
      keys.right = true;
    } else if (e.code === 'Space') {
      if (currentState === STATE.PLAYING) {
        e.preventDefault();
        player.activateShield();
      } else if (currentState === STATE.GAME_OVER) {
        e.preventDefault();
        startGame();
      }
    } else if (e.code === 'ArrowUp' || e.code === 'KeyW') {
      if (currentState === STATE.PLAYING) {
        e.preventDefault();
        player.jump();
      } else if (currentState === STATE.GAME_OVER) {
        e.preventDefault();
        startGame();
      }
    } else if (e.code === 'ArrowDown' || e.code === 'KeyS') {
      if (currentState === STATE.PLAYING) {
        e.preventDefault();
        player.slide(true);
      }
    }
  });

  window.addEventListener('keyup', (e) => {
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
      keys.left = false;
    } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
      keys.right = false;
    } else if (e.code === 'ArrowDown' || e.code === 'KeyS') {
      player.slide(false);
    }
  });

  // Menu Button Listeners
  startBtn.addEventListener('click', startGame);
  instructionsBtn.addEventListener('click', () => showOverlay(instructionsScreen));
  settingsBtn.addEventListener('click', () => showOverlay(settingsScreen));
  exitBtn.addEventListener('click', () => showOverlay(exitScreen));
  instructionsBackBtn.addEventListener('click', () => showOverlay(startScreen));
  settingsBackBtn.addEventListener('click', () => showOverlay(startScreen));
  reconnectMenuBtn.addEventListener('click', returnToMenu);
  restartBtn.addEventListener('click', startGame);
  gameoverMenuBtn.addEventListener('click', returnToMenu);
  nextLevelBtn.addEventListener('click', () => {
    trainingMode = false;
    level = 2;
    elapsedTime = 0;
    level2TimeLeft = 45;
    checkpoints = [];
    enemies = [];
    obstacles = [];
    shards = [];
    speed = BASE_SPEED * (DIFFICULTY_MULTIPLIERS[difficulty] || 1) * 1.18;
    currentState = STATE.PLAYING;
    showOverlay(null);
  });
  victoryMenuBtn.addEventListener('click', returnToMenu);

  // Pause / Resume / Restart / Menu & Mobile Touch Controls
  const pauseBtn = document.getElementById('pause-btn');
  const resumeBtn = document.getElementById('resume-btn');
  const pauseRestartBtn = document.getElementById('pause-restart-btn');
  const pauseMenuBtn = document.getElementById('pause-menu-btn');
  const quickRestartBtn = document.getElementById('quick-restart-btn');
  const quickMenuBtn = document.getElementById('quick-menu-btn');
  const touchLeftBtn = document.getElementById('touch-left');
  const touchRightBtn = document.getElementById('touch-right');
  const touchJumpBtn = document.getElementById('touch-jump');
  const touchSlideBtn = document.getElementById('touch-slide');
  const touchShieldBtn = document.getElementById('touch-shield');

  function togglePause() {
    if (currentState === STATE.PLAYING) {
      currentState = STATE.PAUSED;
      CyberAudio.stopMusic();
      showOverlay(pauseScreen);
    } else if (currentState === STATE.PAUSED) {
      currentState = STATE.PLAYING;
      CyberAudio.startMusic();
      showOverlay(null);
    }
  }

  if (pauseBtn) pauseBtn.addEventListener('click', togglePause);
  if (resumeBtn) resumeBtn.addEventListener('click', togglePause);
  if (pauseRestartBtn) pauseRestartBtn.addEventListener('click', startGame);
  if (pauseMenuBtn) pauseMenuBtn.addEventListener('click', returnToMenu);
  if (quickRestartBtn) quickRestartBtn.addEventListener('click', startGame);
  if (quickMenuBtn) quickMenuBtn.addEventListener('click', returnToMenu);

  function bindHoldButton(btn, onDown, onUp) {
    if (!btn) return;
    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      onDown();
    });
    btn.addEventListener('pointerup', onUp);
    btn.addEventListener('pointerleave', onUp);
    btn.addEventListener('pointercancel', onUp);
  }

  bindHoldButton(touchLeftBtn, () => { keys.left = true; }, () => { keys.left = false; });
  bindHoldButton(touchRightBtn, () => { keys.right = true; }, () => { keys.right = false; });
  bindHoldButton(touchSlideBtn, () => { if (currentState === STATE.PLAYING) player.slide(true); }, () => { player.slide(false); });
  if (touchJumpBtn) {
    touchJumpBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (currentState === STATE.PLAYING) player.jump();
    });
  }
  if (touchShieldBtn) {
    touchShieldBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (currentState === STATE.PLAYING) player.activateShield();
    });
  }

  // Settings Listeners
  difficultySelect.addEventListener('change', (e) => {
    difficulty = e.target.value;
  });

  glowToggle.addEventListener('change', (e) => {
    glowEnabled = e.target.checked;
  });

  resetScoreBtn.addEventListener('click', () => {
    highScore = 0;
    localStorage.setItem('firewallRunnerHighScore', '0');
    highScoreEl.textContent = '0';
  });

  // Start loop
  requestAnimationFrame(gameLoop);
})();

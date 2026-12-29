(() => {
  const canvas = document.getElementById('game-canvas');
  const ctx = canvas.getContext('2d');

  // UI Elements
  const scoreEl = document.getElementById('score');
  const shardsEl = document.getElementById('shards');
  const highScoreEl = document.getElementById('high-score');
  const finalScoreEl = document.getElementById('final-score-value');
  const startScreen = document.getElementById('start-screen');
  const gameOverScreen = document.getElementById('game-over-screen');
  const startBtn = document.getElementById('start-btn');
  const restartBtn = document.getElementById('restart-btn');

  // Game Constants
  const GROUND_Y = canvas.height - 64;
  const GRAVITY = 2100;
  const JUMP_FORCE = -740;
  const BASE_SPEED = 380;
  const MAX_SPEED = 860;
  const SPEED_ACCEL = 12; // per second

  // Game State
  const STATE = {
    MENU: 'MENU',
    PLAYING: 'PLAYING',
    GAME_OVER: 'GAME_OVER',
  };

  let currentState = STATE.MENU;
  let lastTime = 0;
  let speed = BASE_SPEED;
  let score = 0;
  let shardCount = 0;
  let highScore = Number(localStorage.getItem('firewallRunnerHighScore') || 0);
  let gridOffset = 0;
  let spawnTimer = 0;
  let shardTimer = 0;

  highScoreEl.textContent = Math.floor(highScore);

  // Player
  const player = {
    x: 110,
    y: GROUND_Y - 48,
    width: 34,
    height: 48,
    normalHeight: 48,
    slideHeight: 24,
    vy: 0,
    jumpsLeft: 2,
    isSliding: false,
    slideTimer: 0,
    color: '#00f3ff',

    reset() {
      this.height = this.normalHeight;
      this.y = GROUND_Y - this.height;
      this.vy = 0;
      this.jumpsLeft = 2;
      this.isSliding = false;
      this.slideTimer = 0;
    },

    jump() {
      if (this.jumpsLeft > 0) {
        this.isSliding = false;
        this.height = this.normalHeight;
        this.vy = JUMP_FORCE;
        this.jumpsLeft--;
        spawnParticles(this.x + this.width / 2, this.y + this.height, '#00f3ff', 8);
      }
    },

    slide(active) {
      if (active && !this.isSliding) {
        this.isSliding = true;
        this.height = this.slideHeight;
        if (this.y + this.normalHeight >= GROUND_Y - 2) {
          this.y = GROUND_Y - this.slideHeight;
        } else {
          // Fast-fall if in air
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
      this.vy += GRAVITY * dt;
      this.y += this.vy * dt;

      if (this.y + this.height >= GROUND_Y) {
        this.y = GROUND_Y - this.height;
        this.vy = 0;
        this.jumpsLeft = 2;
      }
    },

    draw(ctx) {
      ctx.save();
      ctx.shadowColor = this.color;
      ctx.shadowBlur = 14;
      ctx.fillStyle = this.color;
      ctx.fillRect(this.x, this.y, this.width, this.height);

      // Inner core
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(this.x + 6, this.y + 6, this.width - 12, this.height - 12);
      ctx.restore();
    },
  };

  // Entities
  let obstacles = [];
  let shards = [];
  let particles = [];

  function spawnObstacle() {
    const isHighGate = Math.random() < 0.35;
    if (isHighGate) {
      // Overhead laser gate — player must slide under
      obstacles.push({
        x: canvas.width + 40,
        y: GROUND_Y - 96,
        width: 36,
        height: 62,
        color: '#ff0055',
      });
    } else {
      // Ground firewall barrier — player must jump over
      const height = 38 + Math.random() * 34;
      obstacles.push({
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

  function startGame() {
    currentState = STATE.PLAYING;
    speed = BASE_SPEED;
    score = 0;
    shardCount = 0;
    spawnTimer = 0.8;
    shardTimer = 1.1;
    obstacles = [];
    shards = [];
    particles = [];
    player.reset();

    scoreEl.textContent = '0';
    shardsEl.textContent = '0';
    startScreen.classList.remove('active');
    gameOverScreen.classList.remove('active');
  }

  function triggerGameOver() {
    currentState = STATE.GAME_OVER;
    spawnParticles(player.x + player.width / 2, player.y + player.height / 2, '#ff0055', 24);

    const finalScore = Math.floor(score);
    if (finalScore > highScore) {
      highScore = finalScore;
      localStorage.setItem('firewallRunnerHighScore', highScore);
      highScoreEl.textContent = highScore;
    }

    finalScoreEl.textContent = finalScore;
    gameOverScreen.classList.add('active');
  }

  function update(dt) {
    // Scroll background grid even in menu for visual polish
    gridOffset = (gridOffset + speed * 0.5 * dt) % 40;

    // Update particles
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
      if (p.life <= 0) {
        particles.splice(i, 1);
      }
    }

    if (currentState !== STATE.PLAYING) return;

    // Speed & Score
    speed = Math.min(MAX_SPEED, speed + SPEED_ACCEL * dt);
    score += (speed * dt) / 10;
    scoreEl.textContent = Math.floor(score);

    player.update(dt);

    // Spawn Obstacles
    spawnTimer -= dt;
    if (spawnTimer <= 0) {
      spawnObstacle();
      const minGap = Math.max(0.55, 1.35 - (speed - BASE_SPEED) / 900);
      spawnTimer = minGap + Math.random() * 0.7;
    }

    // Spawn Shards
    shardTimer -= dt;
    if (shardTimer <= 0) {
      spawnShard();
      shardTimer = 1.2 + Math.random() * 1.4;
    }

    // Update Obstacles
    for (let i = obstacles.length - 1; i >= 0; i--) {
      const obs = obstacles[i];
      obs.x -= speed * dt;

      if (rectsOverlap(player, obs)) {
        triggerGameOver();
        return;
      }

      if (obs.x + obs.width < -20) {
        obstacles.splice(i, 1);
      }
    }

    // Update Shards
    for (let i = shards.length - 1; i >= 0; i--) {
      const s = shards[i];
      s.x -= speed * dt;

      if (circleRectOverlap(s, player)) {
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
  }

  function drawBackground(ctx) {
    ctx.fillStyle = '#05070e';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Perspective / Cyber Grid
    ctx.strokeStyle = 'rgba(0, 243, 255, 0.08)';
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

    // Ground Line
    ctx.save();
    ctx.strokeStyle = '#00f3ff';
    ctx.lineWidth = 2;
    ctx.shadowColor = '#00f3ff';
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.moveTo(0, GROUND_Y);
    ctx.lineTo(canvas.width, GROUND_Y);
    ctx.stroke();
    ctx.restore();
  }

  function render() {
    drawBackground(ctx);

    // Draw Shards
    for (const s of shards) {
      ctx.save();
      ctx.fillStyle = s.color;
      ctx.shadowColor = s.color;
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Draw Obstacles
    for (const obs of obstacles) {
      ctx.save();
      ctx.fillStyle = obs.color;
      ctx.shadowColor = obs.color;
      ctx.shadowBlur = 14;
      ctx.fillRect(obs.x, obs.y, obs.width, obs.height);
      ctx.restore();
    }

    // Draw Player
    if (currentState !== STATE.GAME_OVER) {
      player.draw(ctx);
    }

    // Draw Particles
    for (const p of particles) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x, p.y, p.size, p.size);
      ctx.restore();
    }
  }

  function gameLoop(timestamp) {
    if (!lastTime) lastTime = timestamp;
    const dt = Math.min((timestamp - lastTime) / 1000, 0.05); // Cap delta time
    lastTime = timestamp;

    update(dt);
    render();

    requestAnimationFrame(gameLoop);
  }

  // Input Handling
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
      e.preventDefault();
      if (currentState === STATE.PLAYING) {
        player.jump();
      } else if (currentState === STATE.MENU || currentState === STATE.GAME_OVER) {
        startGame();
      }
    } else if (e.code === 'ArrowDown' || e.code === 'KeyS') {
      e.preventDefault();
      if (currentState === STATE.PLAYING) {
        player.slide(true);
      }
    }
  });

  window.addEventListener('keyup', (e) => {
    if (e.code === 'ArrowDown' || e.code === 'KeyS') {
      player.slide(false);
    }
  });

  startBtn.addEventListener('click', startGame);
  restartBtn.addEventListener('click', startGame);

  // Start the loop
  requestAnimationFrame(gameLoop);
})();

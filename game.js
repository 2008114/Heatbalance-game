// ============================================================================
// Heat Balance — 2D HTML5 Canvas Game
// ============================================================================

const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

// ----------------------------------------------------------------------------
// 1. Canvas Dimensions
// ----------------------------------------------------------------------------
const CANVAS_WIDTH = canvas.width;   // 960
const CANVAS_HEIGHT = canvas.height; // 540

// ----------------------------------------------------------------------------
// 2. Game States
// ----------------------------------------------------------------------------
const GAME_STATES = {
    START: 'START',
    PLAYING: 'PLAYING',
    PAUSED: 'PAUSED',
    GAME_OVER: 'GAME_OVER'
};

let currentGameState = GAME_STATES.START;
let survivalTime = 0;
let bestTime = 0;
let gameOverReason = '';

// ----------------------------------------------------------------------------
// 3. Player State Variables
// ----------------------------------------------------------------------------
const player = {
    x: CANVAS_WIDTH / 2,
    y: CANVAS_HEIGHT / 2,
    radius: 18,
    speed: 240,            // pixels per second
    vx: 0,
    vy: 0,
    bodyTemp: 37.0,        // °C (normal human core temp)
    minSafeTemp: 35.0,     // °C (hypothermia threshold)
    maxSafeTemp: 39.5,     // °C (hyperthermia threshold)
    optimalTemp: 37.0,     // °C
    thermalConductivity: 0.35 // rate of heat exchange with environment
};

// ----------------------------------------------------------------------------
// 4. Environmental Temperature Variables
// ----------------------------------------------------------------------------
const environment = {
    ambientTemp: 22.0,     // °C base room/world temperature
    targetAmbientTemp: 22.0,
    minAmbientTemp: -10.0, // °C
    maxAmbientTemp: 55.0,  // °C
    cycleTimer: 0,
    cycleDuration: 12,     // seconds between ambient shifts
    zones: [
        {
            id: 'heat-vent',
            label: 'HEAT VENT',
            x: 180,
            y: 270,
            radius: 90,
            tempDelta: 24.0, // °C warmer than ambient
            color: 'rgba(255, 99, 71, 0.22)',
            borderColor: '#ff6347'
        },
        {
            id: 'cryo-pad',
            label: 'CRYO PAD',
            x: 780,
            y: 270,
            radius: 90,
            tempDelta: -22.0, // °C cooler than ambient
            color: 'rgba(56, 189, 248, 0.22)',
            borderColor: '#38bdf8'
        }
    ]
};

// ----------------------------------------------------------------------------
// 5. Input Handling
// ----------------------------------------------------------------------------
const keys = {
    ArrowUp: false,
    ArrowDown: false,
    ArrowLeft: false,
    ArrowRight: false,
    w: false,
    a: false,
    s: false,
    d: false
};

window.addEventListener('keydown', (e) => {
    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (key in keys) {
        keys[key] = true;
    }

    if (e.code === 'Space' || e.code === 'Enter') {
        if (currentGameState === GAME_STATES.START || currentGameState === GAME_STATES.GAME_OVER) {
            startGame();
        }
    } else if (key === 'p' || e.code === 'Escape') {
        if (currentGameState === GAME_STATES.PLAYING) {
            currentGameState = GAME_STATES.PAUSED;
        } else if (currentGameState === GAME_STATES.PAUSED) {
            currentGameState = GAME_STATES.PLAYING;
        }
    }
});

window.addEventListener('keyup', (e) => {
    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (key in keys) {
        keys[key] = false;
    }
});

// ----------------------------------------------------------------------------
// 6. Game State Management
// ----------------------------------------------------------------------------
function resetGame() {
    player.x = CANVAS_WIDTH / 2;
    player.y = CANVAS_HEIGHT / 2;
    player.vx = 0;
    player.vy = 0;
    player.bodyTemp = player.optimalTemp;

    environment.ambientTemp = 22.0;
    environment.targetAmbientTemp = 22.0;
    environment.cycleTimer = 0;

    survivalTime = 0;
    gameOverReason = '';
}

function startGame() {
    resetGame();
    currentGameState = GAME_STATES.PLAYING;
}

// ----------------------------------------------------------------------------
// 7. Update Logic
// ----------------------------------------------------------------------------
function getLocalTemperature(x, y) {
    let localTemp = environment.ambientTemp;

    for (const zone of environment.zones) {
        const dx = x - zone.x;
        const dy = y - zone.y;
        const dist = Math.hypot(dx, dy);
        if (dist < zone.radius) {
            // Stronger effect near the center of the zone
            const falloff = 1 - (dist / zone.radius) * 0.5;
            localTemp += zone.tempDelta * falloff;
        }
    }

    return localTemp;
}

function update(dt) {
    if (currentGameState !== GAME_STATES.PLAYING) {
        return;
    }

    survivalTime += dt;

    // Player movement
    let moveX = 0;
    let moveY = 0;
    if (keys.ArrowLeft || keys.a) moveX -= 1;
    if (keys.ArrowRight || keys.d) moveX += 1;
    if (keys.ArrowUp || keys.w) moveY -= 1;
    if (keys.ArrowDown || keys.s) moveY += 1;

    if (moveX !== 0 && moveY !== 0) {
        const invSqrt2 = Math.SQRT1_2;
        moveX *= invSqrt2;
        moveY *= invSqrt2;
    }

    player.vx = moveX * player.speed;
    player.vy = moveY * player.speed;

    player.x = Math.max(player.radius, Math.min(CANVAS_WIDTH - player.radius, player.x + player.vx * dt));
    player.y = Math.max(player.radius + 56, Math.min(CANVAS_HEIGHT - player.radius, player.y + player.vy * dt));

    // Environmental temperature cycle
    environment.cycleTimer += dt;
    if (environment.cycleTimer >= environment.cycleDuration) {
        environment.cycleTimer = 0;
        const range = environment.maxAmbientTemp - environment.minAmbientTemp;
        environment.targetAmbientTemp = environment.minAmbientTemp + Math.random() * range;
    }

    // Smoothly drift ambient temperature toward target
    environment.ambientTemp += (environment.targetAmbientTemp - environment.ambientTemp) * 0.4 * dt;

    // Heat exchange between local environment and player body
    const localTemp = getLocalTemperature(player.x, player.y);
    // Neutral comfort equilibrium around 22°C ambient -> 37°C body temp
    const effectiveEquilibrium = player.optimalTemp + (localTemp - 22.0) * 0.25;
    player.bodyTemp += (effectiveEquilibrium - player.bodyTemp) * player.thermalConductivity * dt;

    // Check win/loss thresholds
    if (player.bodyTemp <= player.minSafeTemp) {
        currentGameState = GAME_STATES.GAME_OVER;
        gameOverReason = 'Hypothermia — Body temperature dropped too low!';
        bestTime = Math.max(bestTime, survivalTime);
    } else if (player.bodyTemp >= player.maxSafeTemp) {
        currentGameState = GAME_STATES.GAME_OVER;
        gameOverReason = 'Hyperthermia — Body temperature rose too high!';
        bestTime = Math.max(bestTime, survivalTime);
    }
}

// ----------------------------------------------------------------------------
// 8. Render Logic
// ----------------------------------------------------------------------------
function getBodyTempColor(temp) {
    if (temp < 36.0) return '#38bdf8'; // Cold blue
    if (temp > 38.2) return '#f97316'; // Hot orange/red
    return '#4ade80';                  // Healthy green
}

function drawZones() {
    for (const zone of environment.zones) {
        ctx.beginPath();
        ctx.arc(zone.x, zone.y, zone.radius, 0, Math.PI * 2);
        ctx.fillStyle = zone.color;
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = zone.borderColor;
        ctx.stroke();

        ctx.fillStyle = '#e6edf3';
        ctx.font = 'bold 13px Segoe UI, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(zone.label, zone.x, zone.y + 4);
    }
}

function drawPlayer() {
    const color = getBodyTempColor(player.bodyTemp);

    ctx.beginPath();
    ctx.arc(player.x, player.y, player.radius, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
}

function drawHUD() {
    // Top bar background
    ctx.fillStyle = 'rgba(13, 17, 23, 0.85)';
    ctx.fillRect(0, 0, CANVAS_WIDTH, 52);

    ctx.strokeStyle = '#30363d';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, 52);
    ctx.lineTo(CANVAS_WIDTH, 52);
    ctx.stroke();

    ctx.font = '600 15px Segoe UI, sans-serif';
    ctx.textAlign = 'left';

    // Body Temp
    ctx.fillStyle = getBodyTempColor(player.bodyTemp);
    ctx.fillText(`Body Temp: ${player.bodyTemp.toFixed(1)}°C`, 20, 32);

    // Ambient Temp
    ctx.fillStyle = '#9ca3af';
    ctx.fillText(`Ambient: ${environment.ambientTemp.toFixed(1)}°C`, 220, 32);

    // Local Temp
    const localTemp = getLocalTemperature(player.x, player.y);
    ctx.fillStyle = '#e6edf3';
    ctx.fillText(`Local: ${localTemp.toFixed(1)}°C`, 390, 32);

    // Survival Time
    ctx.textAlign = 'right';
    ctx.fillStyle = '#e6edf3';
    ctx.fillText(`Time: ${survivalTime.toFixed(1)}s`, CANVAS_WIDTH - 20, 32);
}

function drawOverlay(title, subtitle, hint) {
    ctx.fillStyle = 'rgba(13, 17, 23, 0.78)';
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 42px Segoe UI, sans-serif';
    ctx.fillText(title, CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2 - 40);

    ctx.fillStyle = '#9ca3af';
    ctx.font = '18px Segoe UI, sans-serif';
    ctx.fillText(subtitle, CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2 + 8);

    ctx.fillStyle = '#4ade80';
    ctx.font = '600 16px Segoe UI, sans-serif';
    ctx.fillText(hint, CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2 + 54);
}

function render() {
    ctx.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

    drawZones();
    drawPlayer();
    drawHUD();

    if (currentGameState === GAME_STATES.START) {
        drawOverlay(
            'HEAT BALANCE',
            'Keep your body temperature between 35.0°C and 39.5°C using WASD / Arrow Keys.',
            'Press SPACE or ENTER to Start'
        );
    } else if (currentGameState === GAME_STATES.PAUSED) {
        drawOverlay(
            'PAUSED',
            'Take a breather.',
            'Press P or ESC to Resume'
        );
    } else if (currentGameState === GAME_STATES.GAME_OVER) {
        drawOverlay(
            'GAME OVER',
            `${gameOverReason}  |  Survived: ${survivalTime.toFixed(1)}s (Best: ${bestTime.toFixed(1)}s)`,
            'Press SPACE or ENTER to Play Again'
        );
    }
}

// ----------------------------------------------------------------------------
// 9. Game Loop
// ----------------------------------------------------------------------------
let lastTimestamp = 0;

function gameLoop(timestamp) {
    if (!lastTimestamp) {
        lastTimestamp = timestamp;
    }

    // Cap delta time to 0.1s to prevent large jumps when tab is inactive
    const dt = Math.min((timestamp - lastTimestamp) / 1000, 0.1);
    lastTimestamp = timestamp;

    update(dt);
    render();

    requestAnimationFrame(gameLoop);
}

// Initialize the game loop
requestAnimationFrame(gameLoop);

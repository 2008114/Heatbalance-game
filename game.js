// ============================================================================
// Heat Balance — 2D Survival Thermal Game
// ============================================================================

const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

// ----------------------------------------------------------------------------
// 1. Canvas Dimensions
// ----------------------------------------------------------------------------
const CANVAS_WIDTH = canvas.width;   // 960
const CANVAS_HEIGHT = canvas.height; // 540
const HUD_HEIGHT = 68;

// ----------------------------------------------------------------------------
// 2. Game States
// ----------------------------------------------------------------------------
const GAME_STATES = {
    START: 'START',
    INSTRUCTIONS: 'INSTRUCTIONS',
    PLAYING: 'PLAYING',
    PAUSED: 'PAUSED',
    GAME_OVER: 'GAME_OVER',
    VICTORY: 'VICTORY',
    EXITED: 'EXITED'
};

let activeButtons = [];

let currentGameState = GAME_STATES.START;
let survivalTime = 0;
let bestTime = 0;
let survivalScore = 0;
let bestScore = 0;
let shelterBonusCooldown = 0;
let gameOverReason = '';
let animTime = 0;

// Interactive Tutorial State
const tutorial = {
    active: true,
    step: 0, // 0: Movement, 1: Zones & Temp, 2: Shelter & Resting, 3: Complete
    moveDistance: 0,
    visitedZone: false,
    usedShelter: false,
    completeTimer: 0
};

// ----------------------------------------------------------------------------
// 3. Player State Variables
// ----------------------------------------------------------------------------
const player = {
    x: CANVAS_WIDTH / 2,
    y: CANVAS_HEIGHT / 2 + 40,
    radius: 16,
    speed: 240,            // pixels per second
    vx: 0,
    vy: 0,
    facing: 1,             // 1 = right, -1 = left
    animState: 'idle',     // 'idle' | 'walking' | 'resting'
    animTimer: 0,
    inShelterId: null,     // ID of shelter currently entered, or null
    bodyTemp: 37.0,        // °C (normal human core temp)
    bodyTempDelta: 0,      // °C/s rate of change for visual trend indicator
    minSafeTemp: 35.0,     // °C (hypothermia threshold)
    maxSafeTemp: 39.5,     // °C (hyperthermia threshold)
    optimalTemp: 37.0,     // °C
    thermalConductivity: 0.35
};

// ----------------------------------------------------------------------------
// 4. Environmental Temperature System & Custom Thermal Variables
// ----------------------------------------------------------------------------
const THERMAL_CONFIG = {
    ambientNeutralTemp: 22.0,     // °C where body naturally stays at 37.0°C
    ambientDriftRate: 0.4,        // Speed of ambient weather transitions
    heatTransferRate: 0.35,       // Base rate of heat exchange with local air
    ambientToBodyFactor: 0.25,    // How strongly local temp shifts body equilibrium
    walkingMetabolicBoost: 0.45,  // Base °C equilibrium boost from movement exertion
    sprintSpeedMultiplier: 1.45,  // Speed multiplier when holding Shift
    sprintMetabolicMultiplier: 1.8, // Extra metabolic heat when sprinting
    restingInsulation: 0.65       // Multiplier on heat transfer while resting
};

const LEVEL_CONFIGS = {
    1: {
        number: 1,
        name: 'Level 1: Mild Valley',
        goalTime: 60,
        minAmbientTemp: 8.0,
        maxAmbientTemp: 34.0,
        cycleDuration: 15,
        palette: {
            skyMildTop: 0x162436,
            skyMildBottom: 0x274059,
            groundMildTop: 0x233b2e,
            groundMildBottom: 0x17261e
        },
        zones: [
            { id: 'campfire', label: 'CAMPFIRE', x: 200, y: 350, radius: 105, tempDelta: 18.0, type: 'heat' },
            { id: 'cryo-spring', label: 'ICE SPRING', x: 760, y: 350, radius: 105, tempDelta: -16.0, type: 'cold' },
            { id: 'shelter-central', label: 'TIMBER CABIN', x: 480, y: 250, radius: 90, tempDelta: 0, type: 'shelter' },
            { id: 'shelter-east', label: 'INSULATED TENT', x: 820, y: 245, radius: 80, tempDelta: 0, type: 'shelter' }
        ],
        platforms: [
            { x: 115, y: 430, baseX: 115, baseY: 430, w: 170, h: 18, style: 'stone', shift: { axis: 'x', range: 45, speed: 0.8, phase: 0 } },
            { x: 675, y: 430, baseX: 675, baseY: 430, w: 170, h: 18, style: 'ice' }
        ],
        trees: [
            { x: 75, y: 310, scale: 1.0 },
            { x: 350, y: 460, scale: 0.9 },
            { x: 890, y: 305, scale: 1.0 }
        ],
        rocks: [
            { x: 295, y: 240, r: 18 },
            { x: 650, y: 240, r: 18 },
            { x: 480, y: 475, r: 20 }
        ]
    },
    2: {
        number: 2,
        name: 'Level 2: Harsh Frontier',
        goalTime: 75,
        minAmbientTemp: -6.0,
        maxAmbientTemp: 48.0,
        cycleDuration: 11,
        palette: {
            skyMildTop: 0x1e1b2e,
            skyMildBottom: 0x3b2d4a,
            groundMildTop: 0x2e2938,
            groundMildBottom: 0x1a1721
        },
        zones: [
            { id: 'campfire', label: 'CAMPFIRE', x: 175, y: 365, radius: 100, tempDelta: 26.0, type: 'heat' },
            { id: 'geyser', label: 'HOT SPRING', x: 340, y: 245, radius: 75, tempDelta: 18.0, type: 'heat' },
            { id: 'cryo-spring', label: 'ICE SPRING', x: 785, y: 365, radius: 100, tempDelta: -24.0, type: 'cold' },
            { id: 'frost-pocket', label: 'FROST RIDGE', x: 625, y: 245, radius: 75, tempDelta: -16.0, type: 'cold' },
            { id: 'shelter-central', label: 'TIMBER CABIN', x: 480, y: 235, radius: 80, tempDelta: 0, type: 'shelter' },
            { id: 'shelter-west', label: 'STONE BUNKER', x: 95, y: 245, baseX: 95, baseY: 245, radius: 72, tempDelta: 0, type: 'shelter', shift: { axis: 'y', range: 35, speed: 0.65, phase: 0 } },
            { id: 'shelter-east', label: 'INSULATED TENT', x: 865, y: 245, baseX: 865, baseY: 245, radius: 72, tempDelta: 0, type: 'shelter', shift: { axis: 'y', range: 35, speed: 0.65, phase: Math.PI } }
        ],
        platforms: [
            { x: 85, y: 430, baseX: 85, baseY: 430, w: 160, h: 18, style: 'stone', shift: { axis: 'x', range: 55, speed: 1.0, phase: 0 } },
            { x: 380, y: 315, baseX: 380, baseY: 315, w: 200, h: 18, style: 'wood', shift: { axis: 'y', range: 28, speed: 0.9, phase: 1.2 } },
            { x: 715, y: 430, baseX: 715, baseY: 430, w: 160, h: 18, style: 'ice', shift: { axis: 'x', range: 55, speed: 1.0, phase: Math.PI } },
            { x: 180, y: 205, w: 115, h: 16, style: 'wood' },
            { x: 665, y: 205, w: 115, h: 16, style: 'stone' }
        ],
        trees: [
            { x: 60, y: 315, scale: 1.05 },
            { x: 265, y: 225, scale: 0.85 },
            { x: 325, y: 465, scale: 0.95 },
            { x: 635, y: 465, scale: 0.9 },
            { x: 900, y: 310, scale: 1.05 },
            { x: 710, y: 195, scale: 0.8 }
        ],
        rocks: [
            { x: 130, y: 480, r: 22 },
            { x: 255, y: 485, r: 16 },
            { x: 420, y: 472, r: 18 },
            { x: 545, y: 480, r: 15 },
            { x: 745, y: 482, r: 20 },
            { x: 865, y: 470, r: 22 },
            { x: 480, y: 390, baseX: 480, baseY: 390, r: 17, shift: { axis: 'x', range: 65, speed: 0.85, phase: 0.5 } }
        ]
    }
};

const CURRENT_LEVEL = {
    number: 1,
    name: LEVEL_CONFIGS[1].name,
    goalTime: LEVEL_CONFIGS[1].goalTime
};

let platforms = LEVEL_CONFIGS[1].platforms;
let trees = LEVEL_CONFIGS[1].trees;
let rocks = LEVEL_CONFIGS[1].rocks;

const actionButton = {
    x: CANVAS_WIDTH / 2 - 110,
    y: CANVAS_HEIGHT / 2 + 80,
    w: 220,
    h: 42
};

const environment = {
    ambientTemp: 22.0,
    targetAmbientTemp: 22.0,
    minAmbientTemp: LEVEL_CONFIGS[1].minAmbientTemp,
    maxAmbientTemp: LEVEL_CONFIGS[1].maxAmbientTemp,
    cycleTimer: 0,
    cycleDuration: LEVEL_CONFIGS[1].cycleDuration,
    zones: LEVEL_CONFIGS[1].zones
};

// Ambient weather particles
const particles = Array.from({ length: 55 }, () => ({
    x: Math.random() * CANVAS_WIDTH,
    y: HUD_HEIGHT + Math.random() * (CANVAS_HEIGHT - HUD_HEIGHT),
    size: 1.5 + Math.random() * 2.5,
    speedY: 18 + Math.random() * 35,
    speedX: -12 + Math.random() * 24,
    alpha: 0.35 + Math.random() * 0.55,
    phase: Math.random() * Math.PI * 2
}));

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
    d: false,
    r: false,
    e: false,
    Shift: false
};

let mouseTarget = null;
let isMouseDown = false;

window.addEventListener('keydown', (e) => {
    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (key in keys) {
        keys[key] = true;
    }

    if (e.code === 'Space' || e.code === 'Enter') {
        if (
            currentGameState === GAME_STATES.START ||
            currentGameState === GAME_STATES.GAME_OVER ||
            currentGameState === GAME_STATES.VICTORY
        ) {
            startGame();
        }
    } else if (key === 'e' && currentGameState === GAME_STATES.PLAYING) {
        if (player.inShelterId) {
            player.inShelterId = null;
        } else {
            const nearbyShelter = environment.zones.find(
                (z) => z.type === 'shelter' && Math.hypot(player.x - z.x, player.y - z.y) < z.radius
            );
            if (nearbyShelter) {
                player.inShelterId = nearbyShelter.id;
                // Award bonus points for effective shelter decision when temp is drifting or weather is harsh
                const needsRecovery = Math.abs(player.bodyTemp - player.optimalTemp) > 0.6;
                const harshWeather = environment.ambientTemp < 14 || environment.ambientTemp > 28;
                if (shelterBonusCooldown <= 0 && (needsRecovery || harshWeather)) {
                    survivalScore += 50;
                    shelterBonusCooldown = 8; // 8s cooldown between shelter bonuses
                }
            }
        }
    } else if (key === 't') {
        tutorial.active = !tutorial.active;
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

function getCanvasCoords(e) {
    const rect = canvas.getBoundingClientRect();
    return {
        x: (e.clientX - rect.left) * (CANVAS_WIDTH / rect.width),
        y: (e.clientY - rect.top) * (CANVAS_HEIGHT / rect.height)
    };
}

canvas.addEventListener('mousedown', (e) => {
    if (currentGameState !== GAME_STATES.PLAYING) return;
    isMouseDown = true;
    const pos = getCanvasCoords(e);

    // Click on a nearby shelter to enter/exit
    const clickedShelter = environment.zones.find(
        (z) => z.type === 'shelter' && Math.hypot(pos.x - z.x, pos.y - z.y) < 42
    );
    if (clickedShelter && Math.hypot(player.x - clickedShelter.x, player.y - clickedShelter.y) < clickedShelter.radius) {
        player.inShelterId = player.inShelterId === clickedShelter.id ? null : clickedShelter.id;
        mouseTarget = null;
        return;
    }

    mouseTarget = pos;
});

canvas.addEventListener('mousemove', (e) => {
    if (isMouseDown && currentGameState === GAME_STATES.PLAYING) {
        mouseTarget = getCanvasCoords(e);
    }
});

window.addEventListener('mouseup', () => {
    isMouseDown = false;
});

canvas.addEventListener('click', (e) => {
    if (currentGameState === GAME_STATES.PLAYING) {
        return;
    }

    const pos = getCanvasCoords(e);
    for (const btn of activeButtons) {
        if (pos.x >= btn.x && pos.x <= btn.x + btn.w && pos.y >= btn.y && pos.y <= btn.y + btn.h) {
            btn.onClick();
            return;
        }
    }
});

// ----------------------------------------------------------------------------
// 6. Game State Management
// ----------------------------------------------------------------------------
function resetGame() {
    player.x = CANVAS_WIDTH / 2;
    player.y = CANVAS_HEIGHT / 2 + 40;
    player.vx = 0;
    player.vy = 0;
    player.facing = 1;
    player.animState = 'idle';
    player.inShelterId = null;
    player.bodyTemp = player.optimalTemp;
    player.bodyTempDelta = 0;
    mouseTarget = null;

    environment.ambientTemp = 22.0;
    environment.targetAmbientTemp = 22.0;
    environment.cycleTimer = 0;

    survivalTime = 0;
    survivalScore = 0;
    shelterBonusCooldown = 0;
    gameOverReason = '';

    tutorial.active = true;
    tutorial.step = 0;
    tutorial.moveDistance = 0;
    tutorial.visitedZone = false;
    tutorial.usedShelter = false;
    tutorial.completeTimer = 0;
}

function startGame() {
    resetGame();
    currentGameState = GAME_STATES.PLAYING;
}

function startLevel(levelNum) {
    const cfg = LEVEL_CONFIGS[levelNum] || LEVEL_CONFIGS[1];
    CURRENT_LEVEL.number = cfg.number;
    CURRENT_LEVEL.name = cfg.name;
    CURRENT_LEVEL.goalTime = cfg.goalTime;

    environment.minAmbientTemp = cfg.minAmbientTemp;
    environment.maxAmbientTemp = cfg.maxAmbientTemp;
    environment.cycleDuration = cfg.cycleDuration;
    environment.zones = cfg.zones;

    platforms = cfg.platforms;
    trees = cfg.trees;
    rocks = cfg.rocks;

    startGame();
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
            const falloff = 1 - (dist / zone.radius) * 0.5;
            if (zone.type === 'shelter') {
                // Shelter insulates toward a comfortable 22°C
                localTemp += (22.0 - localTemp) * 0.65 * falloff;
            } else {
                localTemp += zone.tempDelta * falloff;
            }
        }
    }

    return localTemp;
}

function updateParticles(dt) {
    const isCold = environment.ambientTemp < 14;
    const isHot = environment.ambientTemp > 28;

    for (const p of particles) {
        if (isCold) {
            // Snowflakes fall downward with gentle sway
            p.y += p.speedY * dt;
            p.x += Math.sin(animTime * 2 + p.phase) * 18 * dt;
        } else if (isHot) {
            // Heat embers/motes drift upward
            p.y -= p.speedY * 0.85 * dt;
            p.x += Math.cos(animTime * 2.5 + p.phase) * 15 * dt;
        } else {
            // Mild fireflies / pollen drift gently
            p.x += Math.sin(animTime + p.phase) * 14 * dt;
            p.y += Math.cos(animTime * 0.8 + p.phase) * 10 * dt;
        }

        if (p.y > CANVAS_HEIGHT) p.y = HUD_HEIGHT + 2;
        if (p.y < HUD_HEIGHT) p.y = CANVAS_HEIGHT - 2;
        if (p.x > CANVAS_WIDTH) p.x = 0;
        if (p.x < 0) p.x = CANVAS_WIDTH;
    }
}

function resolveCircleCircleCollision(cx, cy, cr, ox, oy, or) {
    const dx = cx - ox;
    const dy = cy - oy;
    const dist = Math.hypot(dx, dy);
    const minDist = cr + or;
    if (dist < minDist && dist > 0.0001) {
        const overlap = minDist - dist;
        return {
            x: cx + (dx / dist) * overlap,
            y: cy + (dy / dist) * overlap
        };
    }
    return { x: cx, y: cy };
}

function resolveCircleRectCollision(cx, cy, cr, rx, ry, rw, rh) {
    const closestX = Math.max(rx, Math.min(cx, rx + rw));
    const closestY = Math.max(ry, Math.min(cy, ry + rh));
    const dx = cx - closestX;
    const dy = cy - closestY;
    const distSq = dx * dx + dy * dy;

    if (distSq < cr * cr && distSq > 0.0001) {
        const dist = Math.sqrt(distSq);
        const overlap = cr - dist;
        return {
            x: cx + (dx / dist) * overlap,
            y: cy + (dy / dist) * overlap
        };
    }
    return { x: cx, y: cy };
}

function resolveCollisions() {
    // 1. Collide with solid rocks
    for (const rock of rocks) {
        const res = resolveCircleCircleCollision(player.x, player.y, player.radius, rock.x, rock.y, rock.r * 0.8);
        player.x = res.x;
        player.y = res.y;
    }

    // 2. Collide with tree trunks
    for (const tree of trees) {
        const res = resolveCircleCircleCollision(player.x, player.y, player.radius, tree.x, tree.y, 10 * tree.scale);
        player.x = res.x;
        player.y = res.y;
    }

    // 3. Collide with solid platforms
    for (const p of platforms) {
        const res = resolveCircleRectCollision(player.x, player.y, player.radius, p.x, p.y, p.w, p.h);
        player.x = res.x;
        player.y = res.y;
    }

    // 4. Collide with solid shelter cabin bodies
    for (const zone of environment.zones) {
        if (zone.type === 'shelter' && player.inShelterId !== zone.id) {
            const res = resolveCircleRectCollision(
                player.x,
                player.y,
                player.radius,
                zone.x - 28,
                zone.y - 12,
                56,
                36
            );
            player.x = res.x;
            player.y = res.y;
        }
    }
}

function updateShiftingGeometry() {
    const applyShift = (item) => {
        if (!item.shift) return;
        const offset = Math.sin(animTime * item.shift.speed + item.shift.phase) * item.shift.range;
        if (item.shift.axis === 'x') {
            item.x = item.baseX + offset;
        } else {
            item.y = item.baseY + offset;
        }
    };

    for (const p of platforms) applyShift(p);
    for (const r of rocks) applyShift(r);
    for (const z of environment.zones) applyShift(z);
}

function updateDynamicZones() {
    for (let i = 0; i < environment.zones.length; i++) {
        const z = environment.zones[i];
        if (z.type === 'shelter') continue;
        if (z.baseTempDelta === undefined) {
            z.baseTempDelta = z.tempDelta;
        }
        const wave = Math.sin(animTime * 0.45 + i * 1.7);
        const prevDelta = z.tempDelta;
        z.tempDelta = z.baseTempDelta + wave * 6.0;
        z.deltaTrend = z.tempDelta > prevDelta + 0.005 ? '▲' : z.tempDelta < prevDelta - 0.005 ? '▼' : '●';
    }
}

function update(dt) {
    animTime += dt;
    updateParticles(dt);

    if (currentGameState !== GAME_STATES.PLAYING) {
        return;
    }

    survivalTime += dt;
    if (shelterBonusCooldown > 0) {
        shelterBonusCooldown = Math.max(0, shelterBonusCooldown - dt);
    }

    // Award points for maintaining a stable body temperature
    const tempDiff = Math.abs(player.bodyTemp - player.optimalTemp);
    if (tempDiff <= 0.7) {
        survivalScore += 15 * dt; // Optimal stability bonus
    } else {
        survivalScore += 5 * dt;  // Safe range survival points
    }

    // Player movement (Keyboard WASD/Arrows + Mouse Click-to-Move)
    let moveX = 0;
    let moveY = 0;
    if (keys.ArrowLeft || keys.a) moveX -= 1;
    if (keys.ArrowRight || keys.d) moveX += 1;
    if (keys.ArrowUp || keys.w) moveY -= 1;
    if (keys.ArrowDown || keys.s) moveY += 1;

    if (moveX !== 0 || moveY !== 0) {
        mouseTarget = null; // Keyboard overrides mouse target
    } else if (mouseTarget) {
        const dx = mouseTarget.x - player.x;
        const dy = mouseTarget.y - player.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 8) {
            moveX = dx / dist;
            moveY = dy / dist;
        } else {
            mouseTarget = null;
        }
    }

    if (moveX !== 0) player.facing = moveX > 0 ? 1 : -1;

    if ((keys.ArrowLeft || keys.a || keys.ArrowRight || keys.d) && (keys.ArrowUp || keys.w || keys.ArrowDown || keys.s)) {
        const invSqrt2 = Math.SQRT1_2;
        moveX *= invSqrt2;
        moveY *= invSqrt2;
    }

    // Exit shelter automatically if player moves
    if (moveX !== 0 || moveY !== 0) {
        player.inShelterId = null;
    }

    const isSprinting = keys.Shift && (moveX !== 0 || moveY !== 0);
    const activeSpeed = isSprinting ? player.speed * THERMAL_CONFIG.sprintSpeedMultiplier : player.speed;
    const targetVx = moveX * activeSpeed;
    const targetVy = moveY * activeSpeed;

    // Smooth acceleration/deceleration for responsive movement
    const smoothing = Math.min(1, 16 * dt);
    player.vx += (targetVx - player.vx) * smoothing;
    player.vy += (targetVy - player.vy) * smoothing;

    // Keep player inside the playable ground environment
    const minX = player.radius + 10;
    const maxX = CANVAS_WIDTH - player.radius - 10;
    const minY = 195; // Below horizon / HUD
    const maxY = CANVAS_HEIGHT - player.radius - 10;

    player.x = Math.max(minX, Math.min(maxX, player.x + player.vx * dt));
    player.y = Math.max(minY, Math.min(maxY, player.y + player.vy * dt));

    // Update shifting stage geometry before resolving collisions
    updateShiftingGeometry();

    // Prevent player from passing through solid obstacles
    resolveCollisions();

    // Re-clamp to playable bounds after collision push-out
    player.x = Math.max(minX, Math.min(maxX, player.x));
    player.y = Math.max(minY, Math.min(maxY, player.y));

    // Update character animation state (idle, walking, resting)
    player.animTimer += dt;
    const isMoving = moveX !== 0 || moveY !== 0;

    if (isMoving) {
        player.animState = 'walking';
    } else if (keys.r || player.inShelterId) {
        player.animState = 'resting';
    } else {
        player.animState = 'idle';
    }

    // Update interactive tutorial progress
    if (tutorial.active) {
        if (tutorial.step === 0) {
            tutorial.moveDistance += Math.hypot(player.vx * dt, player.vy * dt);
            if (tutorial.moveDistance > 80) {
                tutorial.step = 1;
            }
        } else if (tutorial.step === 1) {
            const inThermalZone = environment.zones.some(
                (z) => z.type !== 'shelter' && Math.hypot(player.x - z.x, player.y - z.y) < z.radius
            );
            if (inThermalZone) {
                tutorial.visitedZone = true;
                tutorial.step = 2;
            }
        } else if (tutorial.step === 2) {
            if (player.inShelterId) {
                tutorial.usedShelter = true;
                tutorial.step = 3;
            }
        } else if (tutorial.step === 3) {
            tutorial.completeTimer += dt;
            if (tutorial.completeTimer > 5) {
                tutorial.active = false;
            }
        }
    }

    // Environmental temperature cycle
    environment.cycleTimer += dt;
    if (environment.cycleTimer >= environment.cycleDuration) {
        environment.cycleTimer = 0;
        const range = environment.maxAmbientTemp - environment.minAmbientTemp;
        environment.targetAmbientTemp = environment.minAmbientTemp + Math.random() * range;
    }

    environment.ambientTemp += (environment.targetAmbientTemp - environment.ambientTemp) * THERMAL_CONFIG.ambientDriftRate * dt;
    updateDynamicZones();

    // Heat exchange between local environment and player body
    const localTemp = getLocalTemperature(player.x, player.y);
    const prevTemp = player.bodyTemp;

    if (player.inShelterId) {
        // Inside a shelter: protected from outside weather, body temp stabilizes toward 37.0°C
        player.bodyTemp += (player.optimalTemp - player.bodyTemp) * 0.55 * dt;
    } else {
        // Environment-dependent metabolic heat from movement:
        // - In cold air (< 22°C): movement generates stronger warming heat to fight hypothermia.
        // - In hot air (> 26°C): movement adds exertion heat, making resting/cooling strategic.
        let metabolicBoost = 0;
        if (player.animState === 'walking') {
            const baseBoost = localTemp < 22
                ? 0.95
                : localTemp > 26
                    ? 0.85
                    : THERMAL_CONFIG.walkingMetabolicBoost;
            metabolicBoost = isSprinting ? baseBoost * THERMAL_CONFIG.sprintMetabolicMultiplier : baseBoost;
        }

        const effectiveEquilibrium =
            player.optimalTemp +
            (localTemp - THERMAL_CONFIG.ambientNeutralTemp) * THERMAL_CONFIG.ambientToBodyFactor +
            metabolicBoost;

        const insulation = player.animState === 'resting' ? THERMAL_CONFIG.restingInsulation : 1.0;
        const transferRate = THERMAL_CONFIG.heatTransferRate * insulation;
        player.bodyTemp += (effectiveEquilibrium - player.bodyTemp) * transferRate * dt;
    }

    player.bodyTempDelta = dt > 0 ? (player.bodyTemp - prevTemp) / dt : 0;

    if (player.bodyTemp <= player.minSafeTemp) {
        currentGameState = GAME_STATES.GAME_OVER;
        gameOverReason = 'Hypothermia — Body temperature dropped too low!';
        bestTime = Math.max(bestTime, survivalTime);
        bestScore = Math.max(bestScore, Math.floor(survivalScore));
    } else if (player.bodyTemp >= player.maxSafeTemp) {
        currentGameState = GAME_STATES.GAME_OVER;
        gameOverReason = 'Hyperthermia — Body temperature rose too high!';
        bestTime = Math.max(bestTime, survivalTime);
        bestScore = Math.max(bestScore, Math.floor(survivalScore));
    } else if (survivalTime >= CURRENT_LEVEL.goalTime) {
        currentGameState = GAME_STATES.VICTORY;
        bestTime = Math.max(bestTime, survivalTime);
        bestScore = Math.max(bestScore, Math.floor(survivalScore));
    }
}

// ----------------------------------------------------------------------------
// 8. Render Logic — Survival Environment & 2D Graphics
// ----------------------------------------------------------------------------
function lerpColor(a, b, t) {
    const clamped = Math.max(0, Math.min(1, t));
    const ar = (a >> 16) & 0xff, ag = (a >> 8) & 0xff, ab = a & 0xff;
    const br = (b >> 16) & 0xff, bg = (b >> 8) & 0xff, bb = b & 0xff;
    const r = Math.round(ar + (br - ar) * clamped);
    const g = Math.round(ag + (bg - ag) * clamped);
    const bl = Math.round(ab + (bb - ab) * clamped);
    return `rgb(${r}, ${g}, ${bl})`;
}

function drawBackground() {
    // Normalize ambientTemp into cold/mild/hot using level-specific base palette
    const temp = environment.ambientTemp;
    const pal = (LEVEL_CONFIGS[CURRENT_LEVEL.number] || LEVEL_CONFIGS[1]).palette;
    let skyTop, skyBottom, groundTop, groundBottom;

    if (temp < 22) {
        const t = (22 - temp) / 32; // 0 (mild) -> 1 (freezing)
        skyTop = lerpColor(pal.skyMildTop, 0x0b1d3a, t);
        skyBottom = lerpColor(pal.skyMildBottom, 0x1e3f66, t);
        groundTop = lerpColor(pal.groundMildTop, 0x2c475c, t);
        groundBottom = lerpColor(pal.groundMildBottom, 0x1b2d3b, t);
    } else {
        const t = (temp - 22) / 33; // 0 (mild) -> 1 (scorching)
        skyTop = lerpColor(pal.skyMildTop, 0x3b1312, t);
        skyBottom = lerpColor(pal.skyMildBottom, 0x7c2d12, t);
        groundTop = lerpColor(pal.groundMildTop, 0x4a311c, t);
        groundBottom = lerpColor(pal.groundMildBottom, 0x2b1b10, t);
    }

    // Sky / upper atmosphere
    const skyGrad = ctx.createLinearGradient(0, HUD_HEIGHT, 0, 210);
    skyGrad.addColorStop(0, skyTop);
    skyGrad.addColorStop(1, skyBottom);
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, HUD_HEIGHT, CANVAS_WIDTH, 160);

    // Distant mountain silhouettes
    ctx.fillStyle = 'rgba(10, 15, 24, 0.45)';
    ctx.beginPath();
    ctx.moveTo(0, 200);
    ctx.lineTo(120, 130);
    ctx.lineTo(240, 185);
    ctx.lineTo(390, 115);
    ctx.lineTo(540, 180);
    ctx.lineTo(710, 125);
    ctx.lineTo(850, 175);
    ctx.lineTo(CANVAS_WIDTH, 140);
    ctx.lineTo(CANVAS_WIDTH, 210);
    ctx.lineTo(0, 210);
    ctx.closePath();
    ctx.fill();

    // Main survival ground
    const groundGrad = ctx.createLinearGradient(0, 190, 0, CANVAS_HEIGHT);
    groundGrad.addColorStop(0, groundTop);
    groundGrad.addColorStop(1, groundBottom);
    ctx.fillStyle = groundGrad;
    ctx.fillRect(0, 190, CANVAS_WIDTH, CANVAS_HEIGHT - 190);

    // Subtle ground horizon rim
    ctx.fillStyle = temp < 10 ? 'rgba(224, 242, 254, 0.25)' : 'rgba(255, 255, 255, 0.08)';
    ctx.fillRect(0, 190, CANVAS_WIDTH, 3);
}

function drawPlatforms() {
    for (const p of platforms) {
        // Drop shadow
        ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
        ctx.beginPath();
        ctx.roundRect(p.x + 4, p.y + 6, p.w, p.h, 5);
        ctx.fill();

        // Platform body
        if (p.style === 'wood') {
            ctx.fillStyle = '#784b2a';
            ctx.strokeStyle = '#4a2c16';
        } else if (p.style === 'ice') {
            ctx.fillStyle = '#38bdf8';
            ctx.strokeStyle = '#0284c7';
        } else {
            ctx.fillStyle = '#525b66';
            ctx.strokeStyle = '#323840';
        }

        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(p.x, p.y, p.w, p.h, 5);
        ctx.fill();
        ctx.stroke();

        // Top highlight
        ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
        ctx.fillRect(p.x + 4, p.y + 2, p.w - 8, 3);
    }
}

function drawRocks() {
    for (const rock of rocks) {
        // Shadow
        ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
        ctx.beginPath();
        ctx.ellipse(rock.x + 3, rock.y + rock.r * 0.45, rock.r * 1.05, rock.r * 0.45, 0, 0, Math.PI * 2);
        ctx.fill();

        // Faceted rock
        ctx.fillStyle = '#64748b';
        ctx.beginPath();
        ctx.moveTo(rock.x - rock.r, rock.y + rock.r * 0.3);
        ctx.lineTo(rock.x - rock.r * 0.6, rock.y - rock.r * 0.65);
        ctx.lineTo(rock.x + rock.r * 0.2, rock.y - rock.r * 0.8);
        ctx.lineTo(rock.x + rock.r, rock.y - rock.r * 0.1);
        ctx.lineTo(rock.x + rock.r * 0.7, rock.y + rock.r * 0.45);
        ctx.lineTo(rock.x - rock.r * 0.4, rock.y + rock.r * 0.5);
        ctx.closePath();
        ctx.fill();

        // Highlight facet
        ctx.fillStyle = '#94a3b8';
        ctx.beginPath();
        ctx.moveTo(rock.x - rock.r * 0.6, rock.y - rock.r * 0.65);
        ctx.lineTo(rock.x + rock.r * 0.2, rock.y - rock.r * 0.8);
        ctx.lineTo(rock.x + rock.r * 0.05, rock.y - rock.r * 0.1);
        ctx.closePath();
        ctx.fill();
    }
}

function drawTrees() {
    const isSnowy = environment.ambientTemp < 12;

    for (const t of trees) {
        const s = t.scale;
        // Shadow
        ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
        ctx.beginPath();
        ctx.ellipse(t.x, t.y + 8 * s, 22 * s, 8 * s, 0, 0, Math.PI * 2);
        ctx.fill();

        // Trunk
        ctx.fillStyle = '#5c3a21';
        ctx.fillRect(t.x - 5 * s, t.y - 18 * s, 10 * s, 24 * s);

        // 3 layered pine tiers
        const tiers = [
            { yOff: -12, w: 26, h: 28, color: '#1b4332' },
            { yOff: -28, w: 21, h: 26, color: '#2d6a4f' },
            { yOff: -44, w: 15, h: 22, color: '#40916c' }
        ];

        for (const tier of tiers) {
            ctx.fillStyle = tier.color;
            ctx.beginPath();
            ctx.moveTo(t.x, t.y + (tier.yOff - tier.h) * s);
            ctx.lineTo(t.x - tier.w * s, t.y + tier.yOff * s);
            ctx.lineTo(t.x + tier.w * s, t.y + tier.yOff * s);
            ctx.closePath();
            ctx.fill();

            if (isSnowy) {
                ctx.fillStyle = 'rgba(224, 242, 254, 0.85)';
                ctx.beginPath();
                ctx.moveTo(t.x, t.y + (tier.yOff - tier.h) * s);
                ctx.lineTo(t.x - tier.w * 0.45 * s, t.y + (tier.yOff - tier.h * 0.45) * s);
                ctx.lineTo(t.x + tier.w * 0.45 * s, t.y + (tier.yOff - tier.h * 0.45) * s);
                ctx.closePath();
                ctx.fill();
            }
        }
    }
}

function drawZones() {
    for (const zone of environment.zones) {
        if (zone.type === 'heat') {
            // Warm radial glow
            const grad = ctx.createRadialGradient(zone.x, zone.y, 10, zone.x, zone.y, zone.radius);
            grad.addColorStop(0, 'rgba(255, 115, 29, 0.42)');
            grad.addColorStop(0.6, 'rgba(255, 80, 20, 0.16)');
            grad.addColorStop(1, 'rgba(255, 80, 20, 0)');
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.arc(zone.x, zone.y, zone.radius, 0, Math.PI * 2);
            ctx.fill();

            // Campfire logs
            ctx.fillStyle = '#5c3a21';
            ctx.fillRect(zone.x - 16, zone.y + 4, 32, 7);
            ctx.fillRect(zone.x - 12, zone.y - 2, 24, 7);

            // Animated flame
            const flicker = Math.sin(animTime * 12) * 3;
            ctx.fillStyle = '#f97316';
            ctx.beginPath();
            ctx.moveTo(zone.x - 12, zone.y + 4);
            ctx.quadraticCurveTo(zone.x - 6, zone.y - 22 - flicker, zone.x, zone.y - 28 - flicker);
            ctx.quadraticCurveTo(zone.x + 8, zone.y - 20, zone.x + 12, zone.y + 4);
            ctx.fill();

            ctx.fillStyle = '#fde047';
            ctx.beginPath();
            ctx.moveTo(zone.x - 6, zone.y + 4);
            ctx.quadraticCurveTo(zone.x, zone.y - 14 - flicker * 0.6, zone.x + 6, zone.y + 4);
            ctx.fill();
        } else if (zone.type === 'cold') {
            // Cool radial glow
            const grad = ctx.createRadialGradient(zone.x, zone.y, 10, zone.x, zone.y, zone.radius);
            grad.addColorStop(0, 'rgba(56, 189, 248, 0.4)');
            grad.addColorStop(0.6, 'rgba(14, 165, 233, 0.15)');
            grad.addColorStop(1, 'rgba(14, 165, 233, 0)');
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.arc(zone.x, zone.y, zone.radius, 0, Math.PI * 2);
            ctx.fill();

            // Ice crystal cluster
            ctx.fillStyle = '#7dd3fc';
            ctx.beginPath();
            ctx.moveTo(zone.x, zone.y - 26);
            ctx.lineTo(zone.x - 10, zone.y + 6);
            ctx.lineTo(zone.x + 10, zone.y + 6);
            ctx.closePath();
            ctx.fill();

            ctx.fillStyle = '#bae6fd';
            ctx.beginPath();
            ctx.moveTo(zone.x - 13, zone.y - 14);
            ctx.lineTo(zone.x - 20, zone.y + 8);
            ctx.lineTo(zone.x - 5, zone.y + 8);
            ctx.closePath();
            ctx.fill();

            ctx.beginPath();
            ctx.moveTo(zone.x + 13, zone.y - 16);
            ctx.lineTo(zone.x + 5, zone.y + 8);
            ctx.lineTo(zone.x + 20, zone.y + 8);
            ctx.closePath();
            ctx.fill();
        } else if (zone.type === 'shelter') {
            // Shelter aura
            ctx.strokeStyle = 'rgba(74, 222, 128, 0.3)';
            ctx.lineWidth = 2;
            ctx.setLineDash([6, 6]);
            ctx.beginPath();
            ctx.arc(zone.x, zone.y, zone.radius, 0, Math.PI * 2);
            ctx.stroke();
            ctx.setLineDash([]);

            // Timber cabin
            ctx.fillStyle = '#784b2a';
            ctx.fillRect(zone.x - 28, zone.y - 12, 56, 36);
            // Door
            ctx.fillStyle = '#3e2723';
            ctx.fillRect(zone.x - 8, zone.y + 2, 16, 22);
            // Roof
            ctx.fillStyle = '#9a3412';
            ctx.beginPath();
            ctx.moveTo(zone.x - 36, zone.y - 10);
            ctx.lineTo(zone.x, zone.y - 38);
            ctx.lineTo(zone.x + 36, zone.y - 10);
            ctx.closePath();
            ctx.fill();

            // Shelter interaction prompt when player is in range
            const distToShelter = Math.hypot(player.x - zone.x, player.y - zone.y);
            if (player.inShelterId === zone.id) {
                ctx.fillStyle = '#4ade80';
                ctx.font = 'bold 12px Segoe UI, sans-serif';
                ctx.textAlign = 'center';
                ctx.fillText('INSIDE SHELTER (Press E or Move to Exit)', zone.x, zone.y - 46);
            } else if (distToShelter < zone.radius) {
                ctx.fillStyle = '#fde047';
                ctx.font = 'bold 12px Segoe UI, sans-serif';
                ctx.textAlign = 'center';
                ctx.fillText('Press E to Enter Shelter', zone.x, zone.y - 46);
            }
        }

        // Zone label & live dynamic temperature delta
        ctx.fillStyle = 'rgba(230, 237, 243, 0.92)';
        ctx.font = 'bold 11px Segoe UI, sans-serif';
        ctx.textAlign = 'center';
        const tempTag = zone.type === 'shelter'
            ? '22°C SAFE'
            : `${zone.tempDelta > 0 ? '+' : ''}${zone.tempDelta.toFixed(0)}°C ${zone.deltaTrend || ''}`;
        ctx.fillText(`${zone.label} (${tempTag})`, zone.x, zone.y + 38);
    }
}

function drawParticles() {
    const isCold = environment.ambientTemp < 14;
    const isHot = environment.ambientTemp > 28;

    for (const p of particles) {
        ctx.globalAlpha = p.alpha;
        if (isCold) {
            ctx.fillStyle = '#e0f2fe';
        } else if (isHot) {
            ctx.fillStyle = '#fb923c';
        } else {
            ctx.fillStyle = '#bef264';
        }
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
    }
    ctx.globalAlpha = 1;
}

function getBodyTempColor(temp) {
    if (temp < 36.0) return '#38bdf8';
    if (temp > 38.2) return '#f97316';
    return '#4ade80';
}

function drawPlayer() {
    const color = getBodyTempColor(player.bodyTemp);
    const t = player.animTimer;
    const f = player.facing;

    const isWalking = player.animState === 'walking';
    const isResting = player.animState === 'resting';

    const bobY = isWalking
        ? Math.abs(Math.sin(t * 12)) * -3
        : isResting
            ? Math.sin(t * 2.2) * 1.2 + 4
            : Math.sin(t * 3) * 1.5;

    const legSwing = isWalking ? Math.sin(t * 12) * 6 : 0;
    const armSwing = isWalking ? Math.sin(t * 12) * 5 : 0;

    // Ground shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
    ctx.beginPath();
    ctx.ellipse(player.x, player.y + 18, 14, 5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Thermal aura ring
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.globalAlpha = 0.4;
    ctx.beginPath();
    ctx.arc(player.x, player.y + 2, player.radius + 7, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;

    ctx.save();
    ctx.translate(player.x, player.y + bobY);

    // Legs / Boots
    if (isResting) {
        // Seated/kneeling legs
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(-8, 8, 16, 6);
    } else {
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(-6 - legSwing * 0.4, 8, 5, 10);
        ctx.fillRect(1 + legSwing * 0.4, 8, 5, 10);
    }

    // Backpack
    ctx.fillStyle = '#475569';
    ctx.beginPath();
    ctx.roundRect(-f * 11 - 4, -6, 8, 15, 3);
    ctx.fill();

    // Torso / Survival Jacket
    ctx.fillStyle = color;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.roundRect(-9, -7, 18, 17, 5);
    ctx.fill();
    ctx.stroke();

    // Arm
    ctx.fillStyle = '#cbd5e1';
    ctx.beginPath();
    ctx.roundRect(f * 3 - 2, -3 + armSwing * 0.4, 5, 10, 2);
    ctx.fill();

    // Head / Hood
    ctx.fillStyle = '#f1f5f9';
    ctx.beginPath();
    ctx.arc(0, -13, 8.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Eyes (closed when resting)
    ctx.fillStyle = '#0f172a';
    if (isResting) {
        ctx.fillRect(f * 3 - 2, -14, 4, 1.5);
    } else {
        ctx.beginPath();
        ctx.arc(f * 3.5, -14, 1.8, 0, Math.PI * 2);
        ctx.fill();
    }

    // Resting indicator
    if (isResting) {
        const floatZ = Math.sin(t * 2.5) * 3;
        ctx.fillStyle = '#93c5fd';
        ctx.font = 'bold 11px Segoe UI, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('zZ', f * 10, -24 + floatZ);
    }

    ctx.restore();
}

function drawTempVignette() {
    const pulse = 0.75 + 0.25 * Math.sin(animTime * 6);

    if (player.bodyTemp < 36.0) {
        const severity = Math.min(1, (36.0 - player.bodyTemp) / (36.0 - player.minSafeTemp));
        const edgeAlpha = (0.18 + severity * 0.35) * pulse;

        // Subtle cold screen tint
        ctx.fillStyle = `rgba(56, 189, 248, ${severity * 0.08 * pulse})`;
        ctx.fillRect(0, HUD_HEIGHT, CANVAS_WIDTH, CANVAS_HEIGHT - HUD_HEIGHT);

        // Pulsing icy border vignette
        ctx.strokeStyle = `rgba(56, 189, 248, ${edgeAlpha})`;
        ctx.lineWidth = 26;
        ctx.strokeRect(0, HUD_HEIGHT, CANVAS_WIDTH, CANVAS_HEIGHT - HUD_HEIGHT);
    } else if (player.bodyTemp > 38.2) {
        const severity = Math.min(1, (player.bodyTemp - 38.2) / (player.maxSafeTemp - 38.2));
        const edgeAlpha = (0.18 + severity * 0.35) * pulse;

        // Subtle heat screen tint
        ctx.fillStyle = `rgba(249, 115, 22, ${severity * 0.08 * pulse})`;
        ctx.fillRect(0, HUD_HEIGHT, CANVAS_WIDTH, CANVAS_HEIGHT - HUD_HEIGHT);

        // Pulsing fiery border vignette
        ctx.strokeStyle = `rgba(249, 115, 22, ${edgeAlpha})`;
        ctx.lineWidth = 26;
        ctx.strokeRect(0, HUD_HEIGHT, CANVAS_WIDTH, CANVAS_HEIGHT - HUD_HEIGHT);
    }
}

function drawTempWarningBanner() {
    if (currentGameState !== GAME_STATES.PLAYING) return;

    const isColdWarn = player.bodyTemp < 36.0;
    const isHotWarn = player.bodyTemp > 38.2;
    if (!isColdWarn && !isHotWarn) return;

    const pulse = 0.7 + 0.3 * Math.sin(animTime * 7);
    const bgColor = isColdWarn ? 'rgba(12, 74, 110, 0.88)' : 'rgba(124, 45, 18, 0.88)';
    const borderColor = isColdWarn ? '#38bdf8' : '#f97316';
    const message = isColdWarn
        ? '⚠ HYPOTHERMIA RISK — Seek Campfire, Hot Spring, or Shelter!'
        : '⚠ HYPERTHERMIA RISK — Seek Ice Spring, Frost Ridge, or Shelter!';

    const bannerW = 470;
    const bannerH = 28;
    const bannerX = (CANVAS_WIDTH - bannerW) / 2;
    const bannerY = HUD_HEIGHT + 10;

    ctx.save();
    ctx.globalAlpha = pulse;
    ctx.fillStyle = bgColor;
    ctx.beginPath();
    ctx.roundRect(bannerX, bannerY, bannerW, bannerH, 6);
    ctx.fill();

    ctx.strokeStyle = borderColor;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 13px Segoe UI, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(message, CANVAS_WIDTH / 2, bannerY + 18);
    ctx.restore();
}

function getPlayerCondition() {
    if (player.inShelterId) return { label: 'SHELTERED', color: '#4ade80' };
    if (player.animState === 'resting') return { label: 'RESTING', color: '#93c5fd' };
    if (player.bodyTemp < 36.0) return { label: 'HYPOTHERMIA RISK', color: '#38bdf8' };
    if (player.bodyTemp > 38.2) return { label: 'HYPERTHERMIA RISK', color: '#f97316' };
    return { label: 'OPTIMAL', color: '#4ade80' };
}

function drawHUD() {
    ctx.fillStyle = 'rgba(13, 17, 23, 0.92)';
    ctx.fillRect(0, 0, CANVAS_WIDTH, HUD_HEIGHT);

    ctx.strokeStyle = '#30363d';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, HUD_HEIGHT);
    ctx.lineTo(CANVAS_WIDTH, HUD_HEIGHT);
    ctx.stroke();

    // --- ROW 1: Body Temp, Safe Range, Environmental Temp, Countdown Timer ---
    ctx.font = '600 14px Segoe UI, sans-serif';
    ctx.textAlign = 'left';

    // 1. Current Body Temperature
    const tempColor = getBodyTempColor(player.bodyTemp);
    const trend = player.bodyTempDelta > 0.03 ? '▲' : player.bodyTempDelta < -0.03 ? '▼' : '●';
    ctx.fillStyle = tempColor;
    ctx.fillText(`Body: ${player.bodyTemp.toFixed(1)}°C ${trend}`, 16, 24);

    // Visual Body Temperature Gauge
    const barX = 132, barY = 13, barW = 110, barH = 12;
    const gaugeGrad = ctx.createLinearGradient(barX, 0, barX + barW, 0);
    gaugeGrad.addColorStop(0, '#38bdf8');
    gaugeGrad.addColorStop(0.45, '#4ade80');
    gaugeGrad.addColorStop(0.55, '#4ade80');
    gaugeGrad.addColorStop(1, '#f97316');
    ctx.fillStyle = gaugeGrad;
    ctx.beginPath();
    ctx.roundRect(barX, barY, barW, barH, 3);
    ctx.fill();
    ctx.strokeStyle = '#4b5563';
    ctx.lineWidth = 1;
    ctx.stroke();

    const ratio = Math.max(0, Math.min(1, (player.bodyTemp - player.minSafeTemp) / (player.maxSafeTemp - player.minSafeTemp)));
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(barX + barW * ratio - 2, barY - 2, 4, barH + 4);

    // 2. Safe Temperature Range
    ctx.fillStyle = '#9ca3af';
    ctx.fillText(`Safe: ${player.minSafeTemp.toFixed(1)}–${player.maxSafeTemp.toFixed(1)}°C`, 258, 24);

    // 3. Environmental Temperature
    const ambDiff = environment.targetAmbientTemp - environment.ambientTemp;
    const ambTrend = ambDiff > 1.0 ? '▲' : ambDiff < -1.0 ? '▼' : '●';
    const localTemp = getLocalTemperature(player.x, player.y);
    ctx.fillStyle = '#e6edf3';
    ctx.fillText(`Env: ${environment.ambientTemp.toFixed(1)}°C ${ambTrend} (Local: ${localTemp.toFixed(1)}°C)`, 405, 24);

    // 4. Countdown Timer
    const timeLeft = Math.max(0, CURRENT_LEVEL.goalTime - survivalTime);
    const lowTimeWarn = CURRENT_LEVEL.number === 2 && timeLeft <= 15 && currentGameState === GAME_STATES.PLAYING;
    const warnPulse = lowTimeWarn ? (0.65 + 0.35 * Math.sin(animTime * 8)) : 1;

    ctx.save();
    ctx.globalAlpha = warnPulse;
    ctx.textAlign = 'right';
    ctx.fillStyle = lowTimeWarn ? '#f87171' : '#e6edf3';
    ctx.fillText(`Time Left: ${timeLeft.toFixed(1)}s`, CANVAS_WIDTH - 16, 24);
    ctx.restore();

    // --- ROW 2: Player Condition, Shelter Availability, Survival Score, Level Progress ---
    ctx.font = '600 13px Segoe UI, sans-serif';
    ctx.textAlign = 'left';

    // 5. Player Condition
    const cond = getPlayerCondition();
    ctx.fillStyle = cond.color;
    ctx.fillText(`Condition: ${cond.label}`, 16, 52);

    // 6. Shelter Availability
    const nearbyShelter = environment.zones.some(
        (z) => z.type === 'shelter' && Math.hypot(player.x - z.x, player.y - z.y) < z.radius
    );
    const shelterCount = environment.zones.filter((z) => z.type === 'shelter').length;
    ctx.fillStyle = player.inShelterId ? '#4ade80' : nearbyShelter ? '#fde047' : '#9ca3af';
    const shelterText = player.inShelterId
        ? 'Shelter: INSIDE'
        : nearbyShelter
            ? 'Shelter: NEARBY (Press E)'
            : `Shelters: ${shelterCount} Available`;
    ctx.fillText(shelterText, 230, 52);

    // 7. Survival Score
    ctx.fillStyle = '#fde047';
    ctx.fillText(`Score: ${Math.floor(survivalScore)}`, 445, 52);

    // 8. Level Completion Progress
    const progRatio = Math.min(1, survivalTime / CURRENT_LEVEL.goalTime);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#9ca3af';
    ctx.fillText(`L${CURRENT_LEVEL.number} Progress: ${Math.round(progRatio * 100)}%`, CANVAS_WIDTH - 146, 52);

    const progX = CANVAS_WIDTH - 136, progY = 42, progW = 120, progH = 10;
    ctx.fillStyle = '#1f2937';
    ctx.fillRect(progX, progY, progW, progH);
    ctx.fillStyle = lowTimeWarn ? '#ef4444' : '#4ade80';
    ctx.fillRect(progX, progY, progW * progRatio, progH);
    ctx.strokeStyle = '#4b5563';
    ctx.strokeRect(progX, progY, progW, progH);

    // Recovery Progress Indicator when resting
    if (player.animState === 'resting' && currentGameState === GAME_STATES.PLAYING) {
        const distFromOptimal = Math.abs(player.bodyTemp - player.optimalTemp);
        const recoveryPct = Math.max(0, Math.min(1, 1 - distFromOptimal / 2.5));
        ctx.textAlign = 'left';
        ctx.fillStyle = '#93c5fd';
        ctx.fillText(`Recovery: ${Math.round(recoveryPct * 100)}%`, 560, 52);
    }
}

function drawMenuButton(label, x, y, w, h, color = '#2563eb', border = '#60a5fa', onClick) {
    activeButtons.push({ x, y, w, h, onClick });

    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 8);
    ctx.fill();

    ctx.strokeStyle = border;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 15px Segoe UI, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(label, x + w / 2, y + h / 2 + 5);
}

function drawOverlay(title, subtitle, hint) {
    ctx.fillStyle = 'rgba(13, 17, 23, 0.82)';
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 42px Segoe UI, sans-serif';
    ctx.fillText(title, CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2 - 70);

    ctx.fillStyle = '#9ca3af';
    ctx.font = '18px Segoe UI, sans-serif';
    ctx.fillText(subtitle, CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2 - 28);

    if (hint) {
        ctx.fillStyle = '#4ade80';
        ctx.font = '600 15px Segoe UI, sans-serif';
        ctx.fillText(hint, CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2 + 6);
    }
}

function drawTutorial() {
    if (!tutorial.active || currentGameState !== GAME_STATES.PLAYING) return;

    const steps = [
        {
            title: 'TUTORIAL (1/3): MOVEMENT',
            text: 'Use WASD or Arrow Keys to move. Hold Shift to Sprint.'
        },
        {
            title: 'TUTORIAL (2/3): BODY TEMP & ZONES',
            text: 'Walk into the CAMPFIRE (+18°C) or ICE SPRING (-16°C) and watch the Body Temp gauge.'
        },
        {
            title: 'TUTORIAL (3/3): SHELTER & RESTING',
            text: 'Approach the TIMBER CABIN or INSULATED TENT and press E to enter & rest.'
        },
        {
            title: 'TUTORIAL COMPLETE!',
            text: 'Keep your body temp between 35.0°C and 39.5°C. Press T anytime to toggle hints.'
        }
    ];

    const current = steps[tutorial.step];
    const boxW = 540;
    const boxH = 52;
    const boxX = (CANVAS_WIDTH - boxW) / 2;
    const boxY = CANVAS_HEIGHT - boxH - 36;

    ctx.fillStyle = 'rgba(13, 17, 23, 0.88)';
    ctx.beginPath();
    ctx.roundRect(boxX, boxY, boxW, boxH, 8);
    ctx.fill();

    ctx.strokeStyle = tutorial.step === 3 ? '#4ade80' : '#38bdf8';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.fillStyle = tutorial.step === 3 ? '#4ade80' : '#38bdf8';
    ctx.font = 'bold 12px Segoe UI, sans-serif';
    ctx.fillText(current.title, CANVAS_WIDTH / 2, boxY + 19);

    ctx.fillStyle = '#e6edf3';
    ctx.font = '13px Segoe UI, sans-serif';
    ctx.fillText(current.text, CANVAS_WIDTH / 2, boxY + 39);
}

function drawControlsBar() {
    ctx.fillStyle = 'rgba(13, 17, 23, 0.82)';
    ctx.fillRect(0, CANVAS_HEIGHT - 26, CANVAS_WIDTH, 26);

    ctx.fillStyle = '#9ca3af';
    ctx.font = '12px Segoe UI, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(
        '[WASD / Arrows / Mouse] Move   |   [Shift] Sprint   |   [E / Click Shelter] Shelter   |   [R] Rest   |   [P] Pause   |   [T] Tutorial',
        CANVAS_WIDTH / 2,
        CANVAS_HEIGHT - 9
    );
}

function render() {
    ctx.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

    drawBackground();
    drawPlatforms();
    drawRocks();
    drawZones();
    drawTrees();
    drawPlayer();
    drawParticles();
    drawTempVignette();
    drawHUD();
    drawTempWarningBanner();
    drawTutorial();
    drawControlsBar();

    activeButtons = [];
    const cx = CANVAS_WIDTH / 2;
    const cy = CANVAS_HEIGHT / 2;

    if (currentGameState === GAME_STATES.START) {
        drawOverlay(
            'HEAT BALANCE',
            'Survive shifting temperatures by balancing movement, thermal zones, and shelters.',
            'Press SPACE/ENTER or click Play'
        );
        drawMenuButton('Play', cx - 100, cy + 30, 200, 40, '#16a34a', '#4ade80', () => startLevel(1));
        drawMenuButton('Instructions', cx - 100, cy + 82, 200, 40, '#2563eb', '#60a5fa', () => {
            currentGameState = GAME_STATES.INSTRUCTIONS;
        });
        drawMenuButton('Exit', cx - 100, cy + 134, 200, 40, '#dc2626', '#f87171', () => {
            currentGameState = GAME_STATES.EXITED;
        });
    } else if (currentGameState === GAME_STATES.INSTRUCTIONS) {
        drawOverlay(
            'INSTRUCTIONS',
            'Keep Body Temp between 35.0°C and 39.5°C until the timer completes.',
            'Move: WASD / Arrows / Mouse Click  |  Sprint: Shift  |  Shelter: E  |  Rest: R'
        );
        drawMenuButton('Back to Menu', cx - 100, cy + 50, 200, 40, '#2563eb', '#60a5fa', () => {
            currentGameState = GAME_STATES.START;
        });
    } else if (currentGameState === GAME_STATES.PAUSED) {
        drawOverlay(
            'PAUSED',
            `${CURRENT_LEVEL.name}  |  Score: ${Math.floor(survivalScore)}`,
            'Press P or ESC to Resume'
        );
        drawMenuButton('Resume', cx - 100, cy + 30, 200, 40, '#16a34a', '#4ade80', () => {
            currentGameState = GAME_STATES.PLAYING;
        });
        drawMenuButton('Restart Level', cx - 100, cy + 82, 200, 40, '#d97706', '#fbbf24', () => {
            startLevel(CURRENT_LEVEL.number);
        });
        drawMenuButton('Main Menu', cx - 100, cy + 134, 200, 40, '#475569', '#94a3b8', () => {
            currentGameState = GAME_STATES.START;
        });
    } else if (currentGameState === GAME_STATES.VICTORY) {
        drawOverlay(
            `LEVEL ${CURRENT_LEVEL.number} COMPLETE!`,
            `Score: ${Math.floor(survivalScore)} (Best: ${bestScore})  |  Survived: ${CURRENT_LEVEL.goalTime}s`,
            'Great job mastering Heat Balance!'
        );
        if (CURRENT_LEVEL.number === 1) {
            drawMenuButton('Proceed to Level 2 →', cx - 110, cy + 34, 220, 42, '#2563eb', '#60a5fa', () => startLevel(2));
        } else {
            drawMenuButton('Play Again (Level 2)', cx - 110, cy + 34, 220, 42, '#16a34a', '#4ade80', () => startLevel(2));
        }
        drawMenuButton('Main Menu', cx - 110, cy + 88, 220, 40, '#475569', '#94a3b8', () => {
            currentGameState = GAME_STATES.START;
        });
    } else if (currentGameState === GAME_STATES.GAME_OVER) {
        drawOverlay(
            'GAME OVER',
            `${gameOverReason}  |  Score: ${Math.floor(survivalScore)} (Best: ${bestScore})`,
            'Press SPACE/ENTER or click below'
        );
        drawMenuButton('Restart Level', cx - 100, cy + 34, 200, 40, '#16a34a', '#4ade80', () => {
            startLevel(CURRENT_LEVEL.number);
        });
        drawMenuButton('Main Menu', cx - 100, cy + 86, 200, 40, '#475569', '#94a3b8', () => {
            currentGameState = GAME_STATES.START;
        });
    } else if (currentGameState === GAME_STATES.EXITED) {
        drawOverlay(
            'THANKS FOR PLAYING',
            'You exited Heat Balance.',
            'Click below to return to the Main Menu'
        );
        drawMenuButton('Return to Menu', cx - 100, cy + 40, 200, 40, '#2563eb', '#60a5fa', () => {
            currentGameState = GAME_STATES.START;
        });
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

    const dt = Math.min((timestamp - lastTimestamp) / 1000, 0.1);
    lastTimestamp = timestamp;

    update(dt);
    render();

    requestAnimationFrame(gameLoop);
}

requestAnimationFrame(gameLoop);

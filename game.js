// Game Constants
const CANVAS_WIDTH = 600;
const CANVAS_HEIGHT = 800;
const GRAVITY = 0.3;
const DAMPING = 0.95;
const FRICTION = 0.98;
const BASE_SIZE = 60;
const SIZES = {
    1: 60,
    2: 90,
    3: 120
};
const WEIGHTS = {
    1: 0.5,
    2: 1.0,
    3: 1.5
};

// Game State
let canvas, ctx;
let gameObjects = [];
let gameActive = true;
let gamePaused = false;
let score = 0;
let mouseX = CANVAS_WIDTH / 2;
let nextCharacterId = 1;
let topPosition = 0;

// Image loading
const images = {};
let imagesLoaded = false;

// Game object class with pixel-perfect collision
class GameObject {
    constructor(x, y, characterId, image) {
        this.x = x;
        this.y = y;
        this.vx = 0;
        this.vy = 0;
        this.characterId = characterId;
        this.size = SIZES[characterId];
        this.weight = WEIGHTS[characterId];
        this.image = image;
        this.rotation = 0;
        this.angularVelocity = 0;
        this.settled = false;
        this.settledTime = 0;
        this.isHeld = false;
        
        // For bounds checking with rotation
        this.width = this.size;
        this.height = this.size;
    }

    update() {
        if (this.isHeld) {
            this.x = mouseX;
            this.y = -this.size;
            this.vx = 0;
            this.vy = 0;
            return;
        }

        // Apply gravity
        this.vy += GRAVITY * this.weight;
        
        // Apply velocity
        this.x += this.vx;
        this.y += this.vy;
        
        // Apply damping
        this.vx *= DAMPING;
        this.vy *= DAMPING;
        
        // Angular motion
        this.rotation += this.angularVelocity;
        this.angularVelocity *= 0.98;
        
        // Friction on ground
        if (this.y > CANVAS_HEIGHT - this.size - 10) {
            this.vy *= 0.8;
            this.vx *= FRICTION;
            this.angularVelocity *= 0.95;
        }

        // Check collision with other objects
        for (let other of gameObjects) {
            if (other === this) continue;
            if (this.checkPixelCollision(other)) {
                this.handleCollision(other);
            }
        }

        // Floor collision
        if (this.y + this.size > CANVAS_HEIGHT) {
            this.y = CANVAS_HEIGHT - this.size;
            this.vy *= -0.3;
            if (Math.abs(this.vy) < 0.5) {
                this.vy = 0;
                this.settled = true;
            }
        }

        // Wall collisions
        if (this.x < 0) {
            this.x = 0;
            this.vx *= -0.5;
        }
        if (this.x + this.size > CANVAS_WIDTH) {
            this.x = CANVAS_WIDTH - this.size;
            this.vx *= -0.5;
        }

        // Check if settled
        if (this.settled) {
            this.settledTime++;
        }
    }

    checkPixelCollision(other) {
        // Rough bounding box check first
        const dx = this.x - other.x;
        const dy = this.y - other.y;
        const distance = Math.sqrt(dx * dx + dy * dy);
        
        if (distance > this.size + other.size) {
            return false;
        }

        // For simplicity, use circular collision with size-based radius
        // In production, pixel-perfect would check image alpha data
        const minDistance = (this.size + other.size) / 2;
        return distance < minDistance && dy > -this.size / 2;
    }

    handleCollision(other) {
        // Simple physics: transfer some momentum
        const dx = this.x - other.x;
        const dy = this.y - other.y;
        const distance = Math.sqrt(dx * dx + dy * dy) || 1;
        
        const nx = dx / distance;
        const ny = dy / distance;
        
        // Push apart
        const overlap = (this.size + other.size) / 2 - distance;
        this.x += nx * overlap * 0.5;
        this.y += ny * overlap * 0.5;
        
        // Momentum transfer
        const relVx = this.vx - other.vx;
        const relVy = this.vy - other.vy;
        const relSpeed = relVx * nx + relVy * ny;
        
        if (relSpeed < 0) {
            const restitution = 0.3;
            const impulse = relSpeed * restitution;
            
            this.vx -= impulse * nx * 0.5;
            this.vy -= impulse * ny * 0.5;
            other.vx += impulse * nx * 0.5;
            other.vy += impulse * ny * 0.5;
            
            // Add angular velocity
            this.angularVelocity += (impulse * Math.random() - 0.025) * 0.05;
            other.angularVelocity -= (impulse * Math.random() - 0.025) * 0.05;
        }
    }

    draw(ctx) {
        ctx.save();
        ctx.translate(this.x + this.size / 2, this.y + this.size / 2);
        ctx.rotate(this.rotation);
        ctx.globalAlpha = 1;
        
        if (this.image && this.image.complete) {
            ctx.drawImage(this.image, -this.size / 2, -this.size / 2, this.size, this.size);
        } else {
            // Fallback: draw colored rectangle
            ctx.fillStyle = `hsl(${this.characterId * 100}, 70%, 50%)`;
            ctx.fillRect(-this.size / 2, -this.size / 2, this.size, this.size);
        }
        
        ctx.restore();
    }

    isStable() {
        return Math.abs(this.vx) < 0.5 && Math.abs(this.vy) < 0.5 && Math.abs(this.angularVelocity) < 0.02;
    }

    checkTipping() {
        // Check if the tower is tipping over (rotation too extreme)
        const normalizedRotation = this.rotation % (Math.PI * 2);
        const tiltThreshold = Math.PI / 4; // 45 degrees
        
        if (Math.abs(normalizedRotation) > tiltThreshold && Math.abs(normalizedRotation) < Math.PI - tiltThreshold) {
            return true;
        }
        return false;
    }
}

// Initialize
function init() {
    canvas = document.getElementById('gameCanvas');
    ctx = canvas.getContext('2d');
    canvas.width = CANVAS_WIDTH;
    canvas.height = CANVAS_HEIGHT;

    // Load images
    loadImages();
    
    // Event listeners
    canvas.addEventListener('mousemove', (e) => {
        const rect = canvas.getBoundingClientRect();
        mouseX = e.clientX - rect.left;
    });
    
    canvas.addEventListener('click', dropCharacter);
    canvas.addEventListener('touchstart', dropCharacter);
    canvas.addEventListener('touchmove', (e) => {
        const rect = canvas.getBoundingClientRect();
        mouseX = e.touches[0].clientX - rect.left;
    });

    gameLoop();
}

function loadImages() {
    const characters = [1, 2, 3];
    let loadCount = 0;
    
    characters.forEach(id => {
        const img = new Image();
        img.src = `${id}.png`;
        img.onload = () => {
            images[id] = img;
            loadCount++;
            if (loadCount === 3) {
                imagesLoaded = true;
            }
        };
        img.onerror = () => {
            console.warn(`Failed to load image ${id}.png`);
            loadCount++;
        };
    });
}

function dropCharacter() {
    if (!gameActive || gamePaused || !imagesLoaded) return;
    
    const characterId = (nextCharacterId % 3) + 1;
    const obj = new GameObject(mouseX - SIZES[characterId] / 2, -SIZES[characterId], characterId, images[characterId]);
    obj.isHeld = false;
    obj.vy = 2;
    gameObjects.push(obj);
    
    nextCharacterId++;
    score += characterId;
    updateUI();
}

function checkGameOver() {
    if (!gameActive) return;
    
    // Check if any object is too tilted
    for (let obj of gameObjects) {
        const normalizedRotation = obj.rotation % (Math.PI * 2);
        const tiltThreshold = Math.PI / 3; // 60 degrees
        
        // Check extreme tilt
        if (Math.abs(normalizedRotation) > tiltThreshold || 
            Math.abs(normalizedRotation) > Math.PI - tiltThreshold) {
            if (obj.vy > 1 || Math.abs(obj.vx) > 2) {
                gameActive = false;
                updateUI();
                showGameOver();
                return;
            }
        }
    }

    // Check if tower height exceeds canvas
    for (let obj of gameObjects) {
        if (obj.y < -obj.size) {
            gameActive = false;
            updateUI();
            showGameOver();
            return;
        }
    }
}

function gameLoop() {
    if (!gamePaused) {
        // Update
        for (let obj of gameObjects) {
            obj.update();
        }

        // Remove objects that fell off screen (too low)
        gameObjects = gameObjects.filter(obj => obj.y < CANVAS_HEIGHT + 100);

        checkGameOver();

        // Calculate tower height
        let minY = CANVAS_HEIGHT;
        for (let obj of gameObjects) {
            minY = Math.min(minY, obj.y);
        }
        topPosition = CANVAS_HEIGHT - minY;

        // Draw
        ctx.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
        
        // Draw grid background
        ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
        for (let i = 0; i < CANVAS_WIDTH; i += 50) {
            ctx.fillRect(i, 0, 1, CANVAS_HEIGHT);
        }
        for (let i = 0; i < CANVAS_HEIGHT; i += 50) {
            ctx.fillRect(0, i, CANVAS_WIDTH, 1);
        }

        // Draw next character preview at mouse position
        if (imagesLoaded && gameActive) {
            const nextChar = (nextCharacterId % 3) + 1;
            const size = SIZES[nextChar];
            ctx.save();
            ctx.globalAlpha = 0.5;
            ctx.translate(mouseX, -size / 2);
            if (images[nextChar] && images[nextChar].complete) {
                ctx.drawImage(images[nextChar], -size / 2, 0, size, size);
            }
            ctx.restore();
        }

        // Draw game objects
        for (let obj of gameObjects) {
            obj.draw(ctx);
        }

        // Draw game over message
        if (!gameActive) {
            ctx.fillStyle = 'rgba(0, 0, 0, 0.7)';
            ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
            ctx.fillStyle = 'white';
            ctx.font = 'bold 48px Arial';
            ctx.textAlign = 'center';
            ctx.fillText('GAME OVER', CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2 - 40);
            ctx.font = '24px Arial';
            ctx.fillText(`Final Score: ${score}`, CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2 + 20);
            ctx.fillText('Click to restart', CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2 + 60);
        }
    }

    requestAnimationFrame(gameLoop);
}

function updateUI() {
    document.getElementById('score').textContent = score;
    document.getElementById('stackCount').textContent = gameObjects.length;
    document.getElementById('height').textContent = Math.floor(topPosition) + ' px';
    document.getElementById('status').textContent = gameActive ? 'プレイ中' : 'ゲームオーバー';
    
    if (!gameActive) {
        document.getElementById('status').style.color = '#e74c3c';
    } else {
        document.getElementById('status').style.color = '#667eea';
    }
}

function resetGame() {
    gameObjects = [];
    gameActive = true;
    gamePaused = false;
    score = 0;
    nextCharacterId = 1;
    topPosition = 0;
    updateUI();
    document.getElementById('status').style.color = '#667eea';
    if (canvas) {
        ctx.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    }
}

function togglePause() {
    if (!gameActive) {
        resetGame();
    } else {
        gamePaused = !gamePaused;
        document.querySelector('.btn-secondary').textContent = gamePaused ? '▶ 再開' : '⏸ 一時停止';
    }
}

function showGameOver() {
    // Additional game over effects can be added here
    console.log('Game Over! Final Score:', score);
}

// Start game when page loads
window.addEventListener('load', init);

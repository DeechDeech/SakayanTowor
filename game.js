const CANVAS_WIDTH = 600;
const CANVAS_HEIGHT = 800;
const FIELD = { x: 150, y: 700, width: 300, height: 36 };
const HEIGHTS = { 1: 100, 2: 130, 3: 160 };
const CELL_SIZE = 3;
const STEP = 1000 / 60;

const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
canvas.width = CANVAS_WIDTH;
canvas.height = CANVAS_HEIGHT;

const { Bodies, Body, Composite, Engine, Query, Sleeping } = Matter;
let engine;
let pieces;
let characters;
let nextId;
let mouseX;
let score;
let stackCount;
let paused;
let gameOver;
let waiting;
let quietFrames;
let message;
let loadError = '';
let lastTime = 0;
let accumulator = 0;

function loadCharacter(id) {
    return new Promise((resolve, reject) => {
        const image = new Image();
        image.onload = () => {
            try {
                const height = HEIGHTS[id];
                const width = height * image.naturalWidth / image.naturalHeight;
                const mask = document.createElement('canvas');
                mask.width = Math.ceil(width);
                mask.height = height;
                const maskContext = mask.getContext('2d', { willReadFrequently: true });
                maskContext.drawImage(image, 0, 0, width, height);
                const pixels = maskContext.getImageData(0, 0, mask.width, height).data;
                const rectangles = [];
                let previous = new Map();

                // Require every pixel in a cell to be at least half opaque.
                for (let y = 0; y + CELL_SIZE <= height; y += CELL_SIZE) {
                    const runs = [];
                    let start = -1;
                    for (let x = 0; x <= width; x += CELL_SIZE) {
                        let solid = x + CELL_SIZE <= width;
                        for (let dy = 0; solid && dy < CELL_SIZE; dy++) {
                            for (let dx = 0; dx < CELL_SIZE; dx++) {
                                if (pixels[((y + dy) * mask.width + x + dx) * 4 + 3] < 128) {
                                    solid = false;
                                    break;
                                }
                            }
                        }
                        if (solid && start < 0) start = x;
                        if (!solid && start >= 0) {
                            runs.push([start, x]);
                            start = -1;
                        }
                    }
                    const current = new Map();
                    for (const [left, right] of runs) {
                        const key = `${left}:${right}`;
                        const rectangle = previous.get(key);
                        if (rectangle) {
                            rectangle.height += CELL_SIZE;
                            current.set(key, rectangle);
                        } else {
                            const next = { x: left, y, width: right - left, height: CELL_SIZE };
                            rectangles.push(next);
                            current.set(key, next);
                        }
                    }
                    previous = current;
                }
                if (!rectangles.length) throw new Error(`${id}.png に不透明な領域がありません。`);
                resolve({ image, width, height, rectangles });
            } catch (error) {
                reject(error);
            }
        };
        image.onerror = () => reject(new Error(`${id}.png を読み込めませんでした。`));
        image.src = `${id}.png`;
    });
}

function resetGame() {
    engine = Engine.create({ enableSleeping: true });
    engine.positionIterations = 10;
    const field = Bodies.rectangle(
        FIELD.x + FIELD.width / 2, FIELD.y + FIELD.height / 2,
        FIELD.width, FIELD.height, { isStatic: true, friction: 0.9 }
    );
    Composite.add(engine.world, field);
    pieces = [];
    nextId = 1;
    mouseX = CANVAS_WIDTH / 2;
    score = 0;
    stackCount = 0;
    paused = false;
    gameOver = false;
    waiting = false;
    quietFrames = 0;
    message = loadError;
    accumulator = 0;
    lastTime = 0;
    document.querySelector('.btn-secondary').textContent = '⏸ 一時停止';
    updateUI();
}

function makePiece(id, x) {
    const character = characters[id];
    const left = x - character.width / 2;
    const top = 18;
    const parts = character.rectangles.map(rect => Bodies.rectangle(
        left + rect.x + rect.width / 2,
        top + rect.y + rect.height / 2,
        rect.width, rect.height,
        { friction: 0.9, restitution: 0 }
    ));
    const body = Body.create({
        parts,
        friction: 0.9,
        frictionStatic: 1,
        frictionAir: 0.03,
        restitution: 0,
        sleepThreshold: 90
    });
    return {
        id, body, character,
        offsetX: left - body.position.x,
        offsetY: top - body.position.y
    };
}

function dropCharacter() {
    if (!characters || gameOver || paused || waiting) return;
    const piece = makePiece(nextId, mouseX);
    if (Query.collides(piece.body, pieces.map(item => item.body)).length) {
        message = '置く場所がありません。位置を変えてください。';
        updateUI();
        return;
    }
    message = '';
    pieces.push(piece);
    Composite.add(engine.world, piece.body);
    waiting = true;
    quietFrames = 0;
    nextId = nextId % 3 + 1;
    updateUI();
}

function updateGame() {
    Engine.update(engine, STEP);
    if (pieces.some(piece => piece.body.bounds.min.y > FIELD.y + 10)) {
        gameOver = true;
        waiting = false;
        message = 'フィールドから落ちました！';
        updateUI();
        return;
    }
    if (waiting) {
        const quiet = pieces.every(piece => piece.body.isSleeping ||
            (piece.body.speed < 0.15 && piece.body.angularSpeed < 0.005));
        quietFrames = quiet ? quietFrames + 1 : 0;
        if (quietFrames >= 60) {
            for (const piece of pieces) Sleeping.set(piece.body, true);
        }
    }
    if (waiting && pieces.every(piece => piece.body.isSleeping)) {
        waiting = false;
        score += pieces[pieces.length - 1].id;
        stackCount++;
        updateUI();
    }
}

function draw() {
    ctx.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    ctx.fillStyle = '#87ceeb';
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    ctx.fillStyle = '#49a84f';
    ctx.fillRect(FIELD.x, FIELD.y, FIELD.width, FIELD.height);
    ctx.fillStyle = '#32863c';
    ctx.fillRect(FIELD.x, FIELD.y + 10, FIELD.width, FIELD.height - 10);

    if (characters && !gameOver && !waiting) {
        const character = characters[nextId];
        ctx.save();
        ctx.globalAlpha = 0.55;
        ctx.drawImage(character.image, mouseX - character.width / 2, 18, character.width, character.height);
        ctx.restore();
    }

    for (const piece of pieces) {
        ctx.save();
        ctx.translate(piece.body.position.x, piece.body.position.y);
        ctx.rotate(piece.body.angle);
        ctx.drawImage(piece.character.image, piece.offsetX, piece.offsetY,
            piece.character.width, piece.character.height);
        ctx.restore();
    }

    if (gameOver) {
        ctx.fillStyle = 'rgba(0, 0, 0, 0.68)';
        ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
        ctx.fillStyle = '#fff';
        ctx.textAlign = 'center';
        ctx.font = 'bold 42px sans-serif';
        ctx.fillText('GAME OVER', CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2 - 20);
        ctx.font = '22px sans-serif';
        ctx.fillText(`スコア: ${score}`, CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2 + 25);
        ctx.fillText('リスタートで再挑戦', CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2 + 65);
    }
}

function gameLoop(time) {
    if (!lastTime) lastTime = time;
    const elapsed = Math.min(time - lastTime, 100);
    lastTime = time;
    if (!paused && !gameOver && characters) {
        accumulator += elapsed;
        while (accumulator >= STEP && !gameOver) {
            updateGame();
            accumulator -= STEP;
        }
    }
    draw();
    requestAnimationFrame(gameLoop);
}

function updateUI() {
    const height = pieces.length
        ? Math.max(0, FIELD.y - Math.min(...pieces.map(piece => piece.body.bounds.min.y)))
        : 0;
    document.getElementById('score').textContent = score;
    document.getElementById('stackCount').textContent = stackCount;
    document.getElementById('height').textContent = `${Math.floor(height)} px`;
    document.getElementById('status').textContent = !characters ? (loadError ? '読み込みエラー' : '読み込み中') : gameOver ? 'ゲームオーバー' : paused ? '一時停止中' : waiting ? '静止待ち' : '設置できます';
    document.getElementById('message').textContent = message;
}

function togglePause() {
    if (gameOver || !characters) return;
    paused = !paused;
    accumulator = 0;
    document.querySelector('.btn-secondary').textContent = paused ? '▶ 再開' : '⏸ 一時停止';
    updateUI();
}

function setPointerPosition(event) {
    const rect = canvas.getBoundingClientRect();
    mouseX = Math.max(0, Math.min(CANVAS_WIDTH, (event.clientX - rect.left) * CANVAS_WIDTH / rect.width));
    if (message && !gameOver && !loadError) {
        message = '';
        updateUI();
    }
}

canvas.addEventListener('pointermove', setPointerPosition);
canvas.addEventListener('pointerdown', event => {
    event.preventDefault();
    setPointerPosition(event);
    dropCharacter();
});

resetGame();
requestAnimationFrame(gameLoop);
Promise.all([1, 2, 3].map(loadCharacter)).then(loaded => {
    characters = Object.fromEntries(loaded.map((character, index) => [index + 1, character]));
    updateUI();
}).catch(error => {
    console.error(error);
    loadError = `画像を準備できません: ${error.message} ローカルサーバーから開いてください。`;
    message = loadError;
    updateUI();
});

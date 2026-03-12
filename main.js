// Endless Runner 3D - Upgraded with polished visuals, shadows, varied obstacles, moving environment, animated player, and smooth camera
// Uses only Three.js from CDN - runs directly in the browser

const canvas = document.getElementById("game");
const scoreEl = document.getElementById("score");
const gameOverEl = document.getElementById("game-over");

// --- Three.js setup ---
const scene = new THREE.Scene();
const skyColor = 0x112233;
scene.background = new THREE.Color(skyColor);
scene.fog = new THREE.Fog(skyColor, 15, 70);

const camera = new THREE.PerspectiveCamera(
  60,
  window.innerWidth / window.innerHeight,
  0.1,
  200
);
camera.position.set(0, 6, 12);

const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true
});
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

// --- Lighting ---
const hemiLight = new THREE.HemisphereLight(0x88aaff, 0x1d1d1d, 0.7);
scene.add(hemiLight);

const ambientLight = new THREE.AmbientLight(0xffffff, 0.4);
scene.add(ambientLight);

const dirLight = new THREE.DirectionalLight(0xffffff, 0.9);
dirLight.position.set(10, 20, 10);
dirLight.castShadow = true;
dirLight.shadow.mapSize.width = 2048;
dirLight.shadow.mapSize.height = 2048;
dirLight.shadow.camera.near = 1;
dirLight.shadow.camera.far = 100;
dirLight.shadow.camera.left = -30;
dirLight.shadow.camera.right = 30;
dirLight.shadow.camera.top = 30;
dirLight.shadow.camera.bottom = -10;
scene.add(dirLight);

// --- Ground (moving road) ---
const groundGeometry = new THREE.BoxGeometry(20, 1, 200);
const groundMaterial = new THREE.MeshStandardMaterial({ color: 0x1d1d1d });
const ground = new THREE.Mesh(groundGeometry, groundMaterial);
ground.position.set(0, -0.5, -80);
ground.receiveShadow = true;
scene.add(ground);

// --- Barriers (side walls) ---
const barrierGeometry = new THREE.BoxGeometry(1, 4, 200);
const barrierMaterial = new THREE.MeshStandardMaterial({ color: 0x444444 });
const leftBarrier = new THREE.Mesh(barrierGeometry, barrierMaterial);
leftBarrier.position.set(-9.5, 1.5, -80);
leftBarrier.receiveShadow = true;
scene.add(leftBarrier);

const rightBarrier = new THREE.Mesh(barrierGeometry, barrierMaterial);
rightBarrier.position.set(9.5, 1.5, -80);
rightBarrier.receiveShadow = true;
scene.add(rightBarrier);

// --- Player (animated character) ---
const player = new THREE.Group();
scene.add(player);

const bodyGeometry = new THREE.BoxGeometry(1, 1.8, 1.1);
const bodyMaterial = new THREE.MeshStandardMaterial({ color: 0x4db6ff });
const body = new THREE.Mesh(bodyGeometry, bodyMaterial);
body.position.y = 1.0;
body.castShadow = true;
player.add(body);

const headGeometry = new THREE.SphereGeometry(0.55, 16, 16);
const headMaterial = new THREE.MeshStandardMaterial({ color: 0xffcc99 });
const head = new THREE.Mesh(headGeometry, headMaterial);
head.position.set(0, 2.1, 0);
head.castShadow = true;
player.add(head);

player.position.set(0, 0, 6);

// --- Game state ---
const lanes = [-4, 0, 4];
let currentLaneIndex = 1;
let speed = 0.25;
let speedIncrease = 0.00025;
let isRunning = true;
let score = 0;
const obstacles = [];
const sideObjects = [];
let spawnTimer = 0;
let spawnInterval = 70;
let sideSpawnTimer = 0;
let sideSpawnInterval = 90;
let frame = 0;
let playerLean = 0;

// --- Helpers ---
function createObstacle() {
  const laneIndex = Math.floor(Math.random() * lanes.length);
  let geometry;
  let yPos = 0.6;

  const r = Math.random();
  if (r < 0.4) {
    geometry = new THREE.BoxGeometry(1.2, 1.2, 1.2);
    yPos = 0.6;
  } else if (r < 0.7) {
    geometry = new THREE.CylinderGeometry(0.65, 0.65, 1.6, 12);
    yPos = 0.8;
  } else {
    geometry = new THREE.SphereGeometry(0.85, 20, 20);
    yPos = 0.85;
  }

  const material = new THREE.MeshStandardMaterial({ color: 0xff6b6b });
  const obs = new THREE.Mesh(geometry, material);
  obs.position.set(lanes[laneIndex], yPos, -45);
  obs.castShadow = true;
  obs.receiveShadow = true;
  scene.add(obs);
  obstacles.push(obs);
}

function createTree() {
  const tree = new THREE.Group();

  // Trunk
  const trunkGeo = new THREE.CylinderGeometry(0.25, 0.35, 2.2, 8);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x8B5A2B });
  const trunk = new THREE.Mesh(trunkGeo, trunkMat);
  trunk.position.y = 1.1;
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  tree.add(trunk);

  // Foliage 1
  const foliageGeo = new THREE.ConeGeometry(1.4, 2.8, 8);
  const foliageMat = new THREE.MeshStandardMaterial({ color: 0x2E8B57 });
  const foliage1 = new THREE.Mesh(foliageGeo, foliageMat);
  foliage1.position.y = 3.0;
  foliage1.castShadow = true;
  tree.add(foliage1);

  // Foliage 2 (smaller)
  const foliage2 = new THREE.Mesh(foliageGeo, foliageMat);
  foliage2.scale.set(0.75, 0.75, 0.75);
  foliage2.position.y = 4.4;
  foliage2.castShadow = true;
  tree.add(foliage2);

  // Place on side of road
  const side = Math.random() > 0.5 ? -1 : 1;
  const xOffset = 7 + Math.random() * 4;
  tree.position.set(side * xOffset, 0, -50);

  scene.add(tree);
  return tree;
}

function updatePlayer() {
  player.position.x = lanes[currentLaneIndex];
}

function checkCollision(a, b) {
  const aBox = new THREE.Box3().setFromObject(a);
  const bBox = new THREE.Box3().setFromObject(b);
  return aBox.intersectsBox(bBox);
}

function endGame() {
  isRunning = false;
  gameOverEl.classList.remove("hidden");
}

// --- Input ---
window.addEventListener("keydown", (event) => {
  if (!isRunning) return;

  if (event.key === "ArrowLeft" || event.key === "a" || event.key === "A") {
    currentLaneIndex = Math.max(0, currentLaneIndex - 1);
    updatePlayer();
    playerLean = -0.4;
  }

  if (event.key === "ArrowRight" || event.key === "d" || event.key === "D") {
    currentLaneIndex = Math.min(lanes.length - 1, currentLaneIndex + 1);
    updatePlayer();
    playerLean = 0.4;
  }
});

// --- Resize ---
window.addEventListener("resize", () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// --- Game loop ---
function animate() {
  if (!isRunning) return;

  requestAnimationFrame(animate);
  frame++;

  // Spawn obstacles
  spawnTimer++;
  if (spawnTimer >= spawnInterval) {
    createObstacle();
    spawnTimer = 0;
    spawnInterval = Math.max(30, spawnInterval - 0.1);
  }

  // Spawn side trees
  sideSpawnTimer++;
  if (sideSpawnTimer >= sideSpawnInterval) {
    sideObjects.push(createTree());
    sideObjects.push(createTree());
    sideSpawnTimer = 0;
  }

  // Move ground and barriers (endless road)
  ground.position.z += speed;
  if (ground.position.z > 20) ground.position.z -= 200;

  leftBarrier.position.z += speed;
  if (leftBarrier.position.z > 20) leftBarrier.position.z -= 200;
  rightBarrier.position.z += speed;
  if (rightBarrier.position.z > 20) rightBarrier.position.z -= 200;

  // Move obstacles
  for (let i = obstacles.length - 1; i >= 0; i--) {
    const obs = obstacles[i];
    obs.position.z += speed;

    if (obs.position.z > 10) {
      scene.remove(obs);
      obstacles.splice(i, 1);
      continue;
    }

    if (checkCollision(player, obs)) {
      endGame();
      return;
    }
  }

  // Move side trees
  for (let i = sideObjects.length - 1; i >= 0; i--) {
    const tree = sideObjects[i];
    tree.position.z += speed;
    if (tree.position.z > 15) {
      scene.remove(tree);
      sideObjects.splice(i, 1);
    }
  }

  // Increase difficulty
  speed += speedIncrease;

  // Player animation: bob + lean decay
  const bob = Math.sin(frame / 8) * 0.07;
  player.position.y = bob;
  player.rotation.z = THREE.MathUtils.lerp(player.rotation.z, playerLean, 0.15);
  playerLean *= 0.88;

  // Update score
  score += speed * 0.5;
  scoreEl.textContent = Math.floor(score).toString();

  // Smooth camera follow + dynamic look + speed tilt
  const targetCamX = player.position.x * 0.3;
  camera.position.x = THREE.MathUtils.lerp(camera.position.x, targetCamX, 0.1);
  camera.lookAt(player.position.x, 2, player.position.z - 25);

  const camTilt = (speed - 0.25) * 0.03;
  camera.rotation.z = THREE.MathUtils.lerp(
    camera.rotation.z,
    camTilt * (player.position.x * 0.08),
    0.05
  );

  renderer.render(scene, camera);
}

// Start the game
updatePlayer();
animate();
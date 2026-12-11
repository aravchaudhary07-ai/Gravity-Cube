import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { doc, getDoc } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { auth, db } from "../../firebase-config.js";
import { CAMPAIGN_LEVELS, getDailyLevel, getLevelById } from "../../levels/levels.js";
import { buildLevelWorld } from "./mazeGenerator.js";
import { CubeWorld3D, FACE_BASIS } from "./cubeWorld.js";
import { FogMinimap } from "./minimap.js";
import { saveLevelClear, loadProgress } from "../progress.js";

const PILOT_KEY = "gravity_cube_pilot";
const profile = JSON.parse(localStorage.getItem(PILOT_KEY) || "null");

// Determine level from URL (daily, preview, built-in campaign, or Firestore cloud level)
const params = new URLSearchParams(window.location.search);
const modeParam = params.get("mode");
const isDaily = modeParam === "daily";
const isPreview = modeParam === "preview";

async function resolveLevelConfig() {
  if (isPreview) {
    const raw = localStorage.getItem("gravity_cube_preview_level");
    if (raw) return JSON.parse(raw);
  }
  if (isDaily) return getDailyLevel();

  const reqId = Number(params.get("level") || 1);
  const builtIn = CAMPAIGN_LEVELS.find((l) => l.id === reqId);
  try {
    const snap = await getDoc(doc(db, "levels", String(reqId)));
    if (snap.exists()) return snap.data();
  } catch (err) {
    console.warn("Cloud level fetch skipped:", err.message);
  }
  return builtIn || getLevelById(1);
}

const levelConfig = await resolveLevelConfig();

function checkLevelUnlock(progress) {
  if (isDaily || isPreview || levelConfig.id === 1) return true;
  return (progress?.cleared || []).includes(levelConfig.id - 1);
}

// Fast local guard + Firestore-synced guard
const localProg = JSON.parse(localStorage.getItem("gravity_cube_progress") || '{"cleared":[]}');
if (!checkLevelUnlock(localProg)) {
  window.location.href = "MainPage.html";
}

onAuthStateChanged(auth, async (user) => {
  if (!user && !profile?.isGuest) {
    window.location.href = "index.html";
    return;
  }
  const synced = await loadProgress(user);
  if (!checkLevelUnlock(synced)) {
    window.location.href = "MainPage.html";
  }
});

document.getElementById("levelTitle").textContent = typeof levelConfig.id === "number"
  ? `SECTOR 0${levelConfig.id} // ${levelConfig.title.toUpperCase()}`
  : levelConfig.title.toUpperCase();
document.getElementById("levelSub").textContent = `${levelConfig.size}×${levelConfig.size} • ${levelConfig.diff}`;

// Build world, 3D scene, and Fog-of-War minimap
const world = buildLevelWorld(levelConfig);
const viewport = document.getElementById("viewport3d");
const cube3d = new CubeWorld3D(viewport, world, profile?.accentColor || "#00f0ff");
const minimap = new FogMinimap(document.getElementById("minimapCanvas"), world);

// Game state
let player = { ...world.start };
let viewMode = "fpv"; // 'fpv' | 'orbit'
let yaw = 0;
let pitch = -0.12;
let moves = 0;
let flips = 0;
let score = 0;
let collectedCrystals = 0;
let won = false;

// UI refs
const hudFace = document.getElementById("hudFace");
const hudPos = document.getElementById("hudPos");
const hudCrystals = document.getElementById("hudCrystals");
const hudFlips = document.getElementById("hudFlips");
const hudScore = document.getElementById("hudScore");
const fpvVisor = document.getElementById("fpvVisor");
const teleportPrompt = document.getElementById("teleportPrompt");
const promptAction = document.getElementById("promptAction");
const promptSub = document.getElementById("promptSub");
const viewBtn = document.getElementById("viewBtn");
const lockBtn = document.getElementById("lockBtn");

function updateHUD() {
  hudFace.textContent = player.face;
  hudPos.textContent = `(${player.r},${player.c})`;
  hudCrystals.textContent = `${collectedCrystals}/${world.crystals.length}`;
  hudFlips.textContent = flips;
  hudScore.textContent = score;

  const portal = world.portalMap[`${player.face}:${player.r},${player.c}`];
  if (portal && !won) {
    teleportPrompt.classList.add("visible");
    teleportPrompt.classList.toggle("red", portal.type === "red");
    promptAction.textContent = portal.type === "green"
      ? `FLIP TO ${portal.target.face} (OPPOSITE)`
      : `SHIFT TO ${portal.target.face} (90°)`;
    promptSub.textContent = `Pad ${portal.id} → (${portal.target.r}, ${portal.target.c})`;
  } else {
    teleportPrompt.classList.remove("visible", "red");
  }
}

function revealAndRenderMap() {
  minimap.revealAround(player.face, player.r, player.c, 2);
  minimap.render(player);
}

function tryMove(forwardInput, strafeInput) {
  if (won) return;
  const basis = FACE_BASIS[player.face];
  const up = basis.normal;
  const baseForward = basis.down.clone().negate();
  const qYaw = new THREE.Quaternion().setFromAxisAngle(up, yaw);
  const forward = baseForward.clone().applyQuaternion(qYaw).normalize();
  const right = new THREE.Vector3().crossVectors(forward, up).normalize();

  const moveVec = new THREE.Vector3()
    .addScaledVector(forward, forwardInput)
    .addScaledVector(right, strafeInput);

  const dDown = moveVec.dot(basis.down);
  const dRight = moveVec.dot(basis.right);

  let dr = 0;
  let dc = 0;
  if (Math.abs(dDown) >= Math.abs(dRight)) {
    dr = Math.sign(dDown);
  } else {
    dc = Math.sign(dRight);
  }

  const nr = player.r + dr;
  const nc = player.c + dc;
  if (nr < 0 || nr >= world.size || nc < 0 || nc >= world.size) return;
  if (world.grids[player.face][nr][nc] === 1) return;

  player.r = nr;
  player.c = nc;
  moves++;

  // Collect crystals
  world.crystals.forEach((cr, idx) => {
    if (!cr.collected && cr.face === player.face && cr.r === player.r && cr.c === player.c) {
      cr.collected = true;
      collectedCrystals++;
      score += 100;
      cube3d.hideCrystal(idx);
    }
  });

  // Check Goal
  if (player.face === world.goal.face && player.r === world.goal.r && player.c === world.goal.c) {
    handleWin();
  }

  updateHUD();
  revealAndRenderMap();
}

function tryTeleport() {
  if (won) return;
  const portal = world.portalMap[`${player.face}:${player.r},${player.c}`];
  if (!portal) return;

  player = { ...portal.target };
  flips++;
  updateHUD();
  revealAndRenderMap();
}

async function handleWin() {
  won = true;
  if (document.pointerLockElement) document.exitPointerLock();

  const clearBonus = 1000 + Math.max(0, 500 - moves * 2);
  score += clearBonus;
  updateHUD();

  if (!isPreview) {
    await saveLevelClear({
      levelId: levelConfig.id,
      score,
      crystals: collectedCrystals,
      moves,
      flips
    });
  }

  document.getElementById("winSub").textContent = levelConfig.title;
  document.getElementById("winStats").innerHTML = `
    Final Score: <b>${score} pts</b><br/>
    Crystals: <b>${collectedCrystals} / ${world.crystals.length}</b><br/>
    Moves: <b>${moves}</b> | Gravity Flips: <b>${flips}</b>
  `;
  document.getElementById("winModal").classList.add("open");
}

function toggleView() {
  viewMode = viewMode === "fpv" ? "orbit" : "fpv";
  fpvVisor.classList.toggle("hidden", viewMode !== "fpv");
  viewBtn.textContent = viewMode === "fpv" ? "View: 1st-Person (V)" : "View: 3rd-Person (V)";
  viewBtn.classList.toggle("active", viewMode === "fpv");
}

function toggleMouseLock() {
  const canvas = cube3d.renderer.domElement;
  if (document.pointerLockElement === canvas) {
    document.exitPointerLock();
  } else {
    canvas.requestPointerLock?.();
  }
}

document.addEventListener("pointerlockchange", () => {
  const locked = document.pointerLockElement === cube3d.renderer.domElement;
  lockBtn.classList.toggle("active", locked);
  lockBtn.textContent = locked ? "Mouse Locked (L)" : "Mouse Lock (L)";
});

// Keyboard Controls
window.addEventListener("keydown", (e) => {
  const k = e.key.toLowerCase();
  if (k === "w" || e.key === "ArrowUp") tryMove(1, 0);
  else if (k === "s" || e.key === "ArrowDown") tryMove(-1, 0);
  else if (k === "a" || e.key === "ArrowLeft") tryMove(0, -1);
  else if (k === "d" || e.key === "ArrowRight") tryMove(0, 1);
  else if (k === "f") tryTeleport();
  else if (k === "v") toggleView();
  else if (k === "l") toggleMouseLock();
  else if (k === "c") { yaw = 0; pitch = -0.12; }
  else if (k === "q") yaw += 0.25;
  else if (k === "e") yaw -= 0.25;
  else if (k === "r") window.location.reload();
});

// Mouse / Touch Look
let dragging = false;
let lastX = 0;
let lastY = 0;

viewport.addEventListener("pointerdown", (e) => {
  if (e.target.closest(".touch-controls") || e.target.closest("#teleportPrompt")) return;
  dragging = true;
  lastX = e.clientX;
  lastY = e.clientY;
});

window.addEventListener("pointermove", (e) => {
  if (document.pointerLockElement === cube3d.renderer.domElement) {
    yaw -= e.movementX * 0.003;
    pitch = Math.max(-1.2, Math.min(1.2, pitch - e.movementY * 0.003));
    return;
  }
  if (!dragging) return;
  const dx = e.clientX - lastX;
  const dy = e.clientY - lastY;
  lastX = e.clientX;
  lastY = e.clientY;
  yaw -= dx * 0.006;
  pitch = Math.max(-1.2, Math.min(1.2, pitch - dy * 0.006));
});

window.addEventListener("pointerup", () => { dragging = false; });

// Touch D-Pad
document.querySelectorAll(".dpad-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    const dir = btn.dataset.dir;
    if (dir === "up") tryMove(1, 0);
    if (dir === "down") tryMove(-1, 0);
    if (dir === "left") tryMove(0, -1);
    if (dir === "right") tryMove(0, 1);
  });
});

// Toolbar & Prompts
teleportPrompt.addEventListener("click", tryTeleport);
viewBtn.addEventListener("click", toggleView);
lockBtn.addEventListener("click", toggleMouseLock);
document.getElementById("recenterBtn").addEventListener("click", () => { yaw = 0; pitch = -0.12; });
document.getElementById("resetBtn").addEventListener("click", () => window.location.reload());
document.getElementById("playAgainBtn").addEventListener("click", () => window.location.reload());
document.getElementById("toggleMapBtn").addEventListener("click", () => {
  document.getElementById("minimapPanel").classList.toggle("open");
});

window.addEventListener("resize", () => cube3d.resize());

// Start
updateHUD();
revealAndRenderMap();

const clock = new THREE.Clock();
function animate() {
  requestAnimationFrame(animate);
  cube3d.updateCameraAndPlayer(player, viewMode, yaw, pitch, clock.getElapsedTime());
}
animate();

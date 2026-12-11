import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { collection, deleteDoc, doc, getDocs, setDoc } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { ADMIN_UID, auth, db } from "../firebase-config.js";
import { FACES } from "../levels/levels.js";
import { bfsPath, buildLevelWorld, mulberry32 } from "./engine/mazeGenerator.js";

let activeFace = "BOTTOM";
let activeBrush = "wall";
let size = 15;
let grids = {};
let start = { face: "BOTTOM", r: 1, c: 1 };
let goal = { face: "TOP", r: 13, c: 13 };
let crystals = [];
let portals = [];
let pendingPortal = null;

const statusEl = document.getElementById("adminStatus");

function setStatus(msg, ok = true) {
  statusEl.textContent = msg;
  statusEl.className = "status-line " + (ok ? "ok" : "err");
}

function initEmptyGrids(newSize) {
  size = Number(newSize);
  FACES.forEach((f) => {
    grids[f] = Array.from({ length: size }, (_, r) =>
      Array.from({ length: size }, (_, c) =>
        r === 0 || c === 0 || r === size - 1 || c === size - 1 ? 1 : 0
      )
    );
  });
  start = { face: "BOTTOM", r: 1, c: 1 };
  goal = { face: "TOP", r: size - 2, c: size - 2 };
  crystals = [];
  portals = [];
  pendingPortal = null;
  renderGrid();
}

function renderFaceTabs() {
  const wrap = document.getElementById("faceTabs");
  wrap.innerHTML = FACES.map(
    (f) => `<button type="button" class="chip-btn ${f === activeFace ? "active" : ""}" data-face="${f}">${f}</button>`
  ).join("");
  wrap.querySelectorAll("button").forEach((btn) => {
    btn.addEventListener("click", () => {
      activeFace = btn.dataset.face;
      renderFaceTabs();
      renderGrid();
    });
  });
}

function applyBrush(r, c) {
  if (r === 0 || c === 0 || r === size - 1 || c === size - 1) return;

  if (activeBrush === "wall") {
    grids[activeFace][r][c] = grids[activeFace][r][c] === 1 ? 0 : 1;
  } else if (activeBrush === "floor") {
    grids[activeFace][r][c] = 0;
    crystals = crystals.filter((cr) => !(cr.face === activeFace && cr.r === r && cr.c === c));
    portals = portals.filter(
      (p) => !(p.a.face === activeFace && p.a.r === r && p.a.c === c) && !(p.b.face === activeFace && p.b.r === r && p.b.c === c)
    );
  } else if (activeBrush === "start") {
    grids[activeFace][r][c] = 0;
    start = { face: activeFace, r, c };
  } else if (activeBrush === "goal") {
    grids[activeFace][r][c] = 0;
    goal = { face: activeFace, r, c };
  } else if (activeBrush === "crystal") {
    grids[activeFace][r][c] = 0;
    const idx = crystals.findIndex((cr) => cr.face === activeFace && cr.r === r && cr.c === c);
    if (idx >= 0) crystals.splice(idx, 1);
    else crystals.push({ face: activeFace, r, c });
  } else if (activeBrush === "green" || activeBrush === "red") {
    grids[activeFace][r][c] = 0;
    if (!pendingPortal || pendingPortal.type !== activeBrush) {
      pendingPortal = { type: activeBrush, a: { face: activeFace, r, c } };
      setStatus(`Placed ${activeBrush.toUpperCase()} entrance on ${activeFace} (${r},${c}). Click destination tile on any face!`);
    } else {
      const id = (activeBrush === "green" ? "G" : "R") + (portals.length + 1);
      portals.push({ id, type: activeBrush, a: pendingPortal.a, b: { face: activeFace, r, c } });
      pendingPortal = null;
      setStatus(`Linked portal ${id}!`);
    }
  }
  renderGrid();
}

function renderGrid() {
  const gridEl = document.getElementById("paintGrid");
  gridEl.style.gridTemplateColumns = `repeat(${size}, 22px)`;
  gridEl.innerHTML = "";

  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const cell = document.createElement("div");
      cell.className = "cell";

      if (grids[activeFace][r][c] === 1) cell.classList.add("wall");
      if (start.face === activeFace && start.r === r && start.c === c) {
        cell.classList.add("start");
        cell.textContent = "S";
      } else if (goal.face === activeFace && goal.r === r && goal.c === c) {
        cell.classList.add("goal");
        cell.textContent = "G";
      } else {
        const p = portals.find(
          (pt) =>
            (pt.a.face === activeFace && pt.a.r === r && pt.a.c === c) ||
            (pt.b.face === activeFace && pt.b.r === r && pt.b.c === c)
        );
        if (p) {
          cell.classList.add(p.type);
          cell.textContent = p.id;
        } else if (pendingPortal?.a.face === activeFace && pendingPortal.a.r === r && pendingPortal.a.c === c) {
          cell.classList.add(pendingPortal.type);
          cell.textContent = "?";
        } else if (crystals.some((cr) => cr.face === activeFace && cr.r === r && cr.c === c)) {
          cell.classList.add("crystal");
          cell.textContent = "◆";
        }
      }

      // Single-click only (no accidental drag-painting)
      cell.addEventListener("click", () => applyBrush(r, c));
      gridEl.appendChild(cell);
    }
  }
}

function buildConfigObject() {
  const stringGrids = {};
  FACES.forEach((f) => {
    stringGrids[f] = grids[f].map((row) => row.map((v) => (v === 1 ? "#" : ".")).join(""));
  });

  return {
    id: Number(document.getElementById("lvlId").value) || 6,
    title: document.getElementById("lvlTitle").value.trim() || "Custom Sector",
    diff: document.getElementById("lvlDiff").value,
    size,
    seed: Number(document.getElementById("lvlSeed").value) || null,
    crystalCount: crystals.length,
    crystals,
    start,
    goal,
    portals,
    grids: stringGrids
  };
}

function loadLevelIntoEditor(data) {
  document.getElementById("lvlId").value = data.id || 6;
  document.getElementById("lvlTitle").value = data.title || "Custom Sector";
  document.getElementById("lvlDiff").value = data.diff || "MEDIUM";
  document.getElementById("lvlSize").value = String(data.size || 15);
  document.getElementById("lvlSeed").value = data.seed || "";
  document.getElementById("lvlPortals").value = String(data.portals?.length || 6);
  document.getElementById("lvlCrystals").value = String(data.crystals?.length ?? data.crystalCount ?? 18);

  size = Number(data.size || 15);
  start = data.start ? { ...data.start } : { face: "BOTTOM", r: 1, c: 1 };
  goal = data.goal ? { ...data.goal } : { face: "TOP", r: size - 2, c: size - 2 };
  portals = Array.isArray(data.portals) ? JSON.parse(JSON.stringify(data.portals)) : [];
  crystals = Array.isArray(data.crystals) ? JSON.parse(JSON.stringify(data.crystals)) : [];
  pendingPortal = null;

  if (data.grids) {
    FACES.forEach((f) => {
      if (data.grids[f]) {
        grids[f] = data.grids[f].map((row) => row.split("").map((ch) => (ch === "#" ? 1 : 0)));
      }
    });
  } else {
    const world = buildLevelWorld(data);
    grids = world.grids;
    if (crystals.length === 0) {
      crystals = world.crystals.map(({ face, r, c }) => ({ face, r, c }));
    }
  }

  activeFace = start.face || "BOTTOM";
  renderFaceTabs();
  renderGrid();
  setStatus(`Loaded Sector ${data.id} ("${data.title}") into editor.`, true);
}

function validateLevel() {
  const time = new Date().toLocaleTimeString();
  const visited = new Set([`${start.face}:${start.r},${start.c}`]);
  const queue = [{ ...start, hops: 0 }];

  while (queue.length > 0) {
    const cur = queue.shift();

    if (cur.face === goal.face && bfsPath(grids[cur.face], cur, goal)) {
      setStatus(`✓ Valid! Solvable in ${cur.hops} portal hop(s) (checked ${time}).`, true);
      return true;
    }

    for (const p of portals) {
      if (p.a.face === cur.face && bfsPath(grids[cur.face], cur, p.a)) {
        const k = `${p.b.face}:${p.b.r},${p.b.c}`;
        if (!visited.has(k)) {
          visited.add(k);
          queue.push({ ...p.b, hops: cur.hops + 1 });
        }
      }
      if (p.b.face === cur.face && bfsPath(grids[cur.face], cur, p.b)) {
        const k = `${p.a.face}:${p.a.r},${p.a.c}`;
        if (!visited.has(k)) {
          visited.add(k);
          queue.push({ ...p.a, hops: cur.hops + 1 });
        }
      }
    }
  }

  setStatus(`✗ Unreachable! Walls block Start → Portals → Goal (checked ${time}).`, false);
  return false;
}

async function loadPublishedLevels() {
  const listEl = document.getElementById("publishedList");
  try {
    const snap = await getDocs(collection(db, "levels"));
    if (snap.empty) {
      listEl.innerHTML = `<span style="font-family:var(--font-mono);font-size:11px;color:var(--muted);">No cloud levels published yet.</span>`;
      return;
    }
    listEl.innerHTML = "";
    const docs = [];
    snap.forEach((d) => docs.push({ docId: d.id, data: d.data() }));
    docs.sort((a, b) => Number(a.data.id) - Number(b.data.id));

    docs.forEach(({ docId, data }) => {
      const row = document.createElement("div");
      row.className = "pub-item";
      row.title = "Click to load into editor";
      row.innerHTML = `
        <span>#${data.id} ${data.title} (${data.size}×${data.size})</span>
        <button type="button" class="btn-danger">Delete</button>
      `;
      row.addEventListener("click", () => loadLevelIntoEditor(data));
      row.querySelector("button").addEventListener("click", async (e) => {
        e.stopPropagation();
        await deleteDoc(doc(db, "levels", docId));
        setStatus(`Deleted Sector ${data.id} ("${data.title}") from cloud.`, true);
        loadPublishedLevels();
      });
      listEl.appendChild(row);
    });
  } catch (err) {
    listEl.innerHTML = `<span style="color:var(--red);font-size:11px;">${err.message}</span>`;
  }
}

// Auth Guard
onAuthStateChanged(auth, (user) => {
  if (!user || user.uid !== ADMIN_UID) {
    window.location.href = "MainPage.html";
    return;
  }
  document.getElementById("adminBadge").textContent = `ADMIN: ${user.email}`;
  loadPublishedLevels();
});

// UI Listeners
document.getElementById("brushBar").querySelectorAll("button").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.getElementById("brushBar").querySelectorAll("button").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    activeBrush = btn.dataset.brush;
  });
});

document.getElementById("lvlSize").addEventListener("change", (e) => initEmptyGrids(e.target.value));
document.getElementById("clearMazeBtn").addEventListener("click", () => initEmptyGrids(size));

function generateFromSeed(seedNum) {
  const rng = mulberry32(seedNum);
  const portalCount = Math.max(2, Math.min(12, Number(document.getElementById("lvlPortals").value) || 6));
  const crystalCount = Math.max(0, Math.min(50, Number(document.getElementById("lvlCrystals").value) || 18));

  // Pick odd coordinates inside the maze so recursive backtracker connects cleanly
  const randOdd = () => {
    const maxIdx = Math.floor((size - 2) / 2);
    return 1 + Math.floor(rng() * maxIdx) * 2;
  };

  start = { face: "BOTTOM", r: 1, c: 1 };
  const faceOrder = ["BOTTOM", "TOP", "FRONT", "BACK", "RIGHT", "LEFT"];
  const used = new Set([`${start.face}:${start.r},${start.c}`]);

  const pickPoint = (face) => {
    for (let i = 0; i < 40; i++) {
      const r = randOdd();
      const c = randOdd();
      const key = `${face}:${r},${c}`;
      if (!used.has(key)) {
        used.add(key);
        return { face, r, c };
      }
    }
    return { face, r: size - 2, c: size - 2 };
  };

  portals = [];
  let curFaceIdx = 0;
  for (let i = 0; i < portalCount; i++) {
    const nextFaceIdx = (curFaceIdx + 1) % faceOrder.length;
    const type = i % 2 === 0 ? "green" : "red";
    const id = (type === "green" ? "G" : "R") + (i + 1);
    portals.push({
      id,
      type,
      a: pickPoint(faceOrder[curFaceIdx]),
      b: pickPoint(faceOrder[nextFaceIdx])
    });
    curFaceIdx = nextFaceIdx;
  }

  goal = pickPoint(faceOrder[curFaceIdx]);

  const world = buildLevelWorld({
    size,
    seed: seedNum,
    enforceWallRatio: true,
    minWallRatio: 0.44,
    start,
    goal,
    portals,
    crystalCount
  });

  grids = world.grids;
  crystals = world.crystals.map(({ face, r, c }) => ({ face, r, c }));
  pendingPortal = null;
  renderGrid();
  setStatus(`Generated full 6-face maze from seed ${seedNum} (${portals.length} portals, ${crystals.length} crystals).`, true);
}

document.getElementById("genSeedBtn").addEventListener("click", () => {
  const seedInput = document.getElementById("lvlSeed");
  const seedNum = Number(seedInput.value) || Math.floor(Math.random() * 90000) + 1000;
  seedInput.value = seedNum;
  generateFromSeed(seedNum);
});

document.getElementById("autoMazeBtn").addEventListener("click", () => {
  const seedNum = Math.floor(Math.random() * 90000) + 1000;
  document.getElementById("lvlSeed").value = seedNum;
  generateFromSeed(seedNum);
});

document.getElementById("validateBtn").addEventListener("click", validateLevel);

document.getElementById("testPlayBtn").addEventListener("click", () => {
  localStorage.setItem("gravity_cube_preview_level", JSON.stringify(buildConfigObject()));
  window.open("game.html?mode=preview", "_blank");
});

document.getElementById("publishBtn").addEventListener("click", async () => {
  if (!validateLevel()) return;
  const cfg = buildConfigObject();
  try {
    await setDoc(doc(db, "levels", String(cfg.id)), cfg);
    setStatus(`☁ Published Sector ${cfg.id} ("${cfg.title}") live to Firestore!`, true);
    loadPublishedLevels();
  } catch (err) {
    setStatus(`Publish failed: ${err.message}`, false);
  }
});

renderFaceTabs();
initEmptyGrids(size);

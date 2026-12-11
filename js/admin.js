import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { collection, deleteDoc, doc, getDocs, setDoc } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { ADMIN_UID, auth, db } from "../firebase-config.js";
import { FACES } from "../levels/levels.js";
import { bfsPath, buildLevelWorld } from "./engine/mazeGenerator.js";

let activeFace = "BOTTOM";
let activeBrush = "wall";
let size = 15;
let grids = {};
let start = { face: "BOTTOM", r: 1, c: 1 };
let goal = { face: "TOP", r: 13, c: 13 };
let crystals = [];
let portals = [];
let pendingPortal = null;
let painting = false;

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
    grids[activeFace][r][c] = 1;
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

      cell.addEventListener("pointerdown", () => {
        painting = true;
        applyBrush(r, c);
      });
      cell.addEventListener("pointerenter", () => {
        if (painting && (activeBrush === "wall" || activeBrush === "floor")) {
          applyBrush(r, c);
        }
      });

      gridEl.appendChild(cell);
    }
  }
}

window.addEventListener("pointerup", () => { painting = false; });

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
    crystalCount: crystals.length,
    crystals,
    start,
    goal,
    portals,
    grids: stringGrids
  };
}

function validateLevel() {
  // BFS graph across faces + portals
  const visited = new Set([`${start.face}:${start.r},${start.c}`]);
  const queue = [{ ...start }];

  while (queue.length > 0) {
    const cur = queue.shift();
    if (cur.face === goal.face && cur.r === goal.r && cur.c === goal.c) {
      setStatus("✓ Valid! Start can reach Goal through your portals.", true);
      return true;
    }

    // Check portals on this face
    for (const p of portals) {
      if (p.a.face === cur.face && bfsPath(grids[cur.face], cur, p.a)) {
        const k = `${p.b.face}:${p.b.r},${p.b.c}`;
        if (!visited.has(k)) {
          visited.add(k);
          queue.push({ ...p.b });
        }
      }
      if (p.b.face === cur.face && bfsPath(grids[cur.face], cur, p.b)) {
        const k = `${p.a.face}:${p.a.r},${p.a.c}`;
        if (!visited.has(k)) {
          visited.add(k);
          queue.push({ ...p.a });
        }
      }
    }

    // Direct goal on same face
    if (cur.face === goal.face && bfsPath(grids[cur.face], cur, goal)) {
      setStatus("✓ Valid! Start can reach Goal.", true);
      return true;
    }
  }

  setStatus("✗ Unreachable! Make sure walls don't block Start → Portals → Goal.", false);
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
    snap.forEach((d) => {
      const data = d.data();
      const row = document.createElement("div");
      row.className = "pub-item";
      row.innerHTML = `
        <span>#${data.id} ${data.title} (${data.size}×${data.size})</span>
        <button type="button" class="btn-danger">Delete</button>
      `;
      row.querySelector("button").addEventListener("click", async () => {
        await deleteDoc(doc(db, "levels", d.id));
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
document.getElementById("autoMazeBtn").addEventListener("click", () => {
  const seed = Math.floor(Math.random() * 90000) + 1000;
  const world = buildLevelWorld({ size, seed, enforceWallRatio: true, minWallRatio: 0.44, start, goal, portals, crystalCount: 15 });
  grids = world.grids;
  crystals = world.crystals.map(({ face, r, c }) => ({ face, r, c }));
  renderGrid();
  setStatus(`Generated maze with seed ${seed}!`, true);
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
    setStatus(`☁ Published Sector 0${cfg.id} ("${cfg.title}") live to Firestore!`, true);
    loadPublishedLevels();
  } catch (err) {
    setStatus(`Publish failed: ${err.message}`, false);
  }
});

renderFaceTabs();
initEmptyGrids(size);

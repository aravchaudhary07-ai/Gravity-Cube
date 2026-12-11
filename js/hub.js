import { onAuthStateChanged, signOut, updateProfile } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { collection, getDocs } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { ADMIN_UID, auth, db } from "../firebase-config.js";
import { loadProgress, saveProfileToCloud } from "./progress.js?v=3";

const PILOT_KEY = "gravity_cube_pilot";
const PROGRESS_KEY = "gravity_cube_progress";

const CAMPAIGN_LEVELS = [
  { id: 1, title: "First Flip", diff: "INTRO", desc: "Learn opposite-face Green gravity flips across the cube.", crystals: 10 },
  { id: 2, title: "Around the Corner", diff: "EASY", desc: "Master 90° adjacent Red gravity shifts.", crystals: 15 },
  { id: 3, title: "Hidden Vault", diff: "MEDIUM", desc: "Breach a sealed inner pocket using chained portals.", crystals: 20 },
  { id: 4, title: "Chain Reaction", diff: "HARD", desc: "Multi-face portal routing with twin locked doors.", crystals: 25 },
  { id: 5, title: "Gravity Labyrinth", diff: "MASTER", desc: "Full 25×25 6-face labyrinth to the Golden Core.", crystals: 25 }
];

let profile = JSON.parse(localStorage.getItem(PILOT_KEY) || "null");
let progress = JSON.parse(localStorage.getItem(PROGRESS_KEY) || '{"cleared":[],"score":0,"crystals":0}');
let allLevels = [...CAMPAIGN_LEVELS];

function applyAccent(hex) {
  if (!hex) return;
  document.documentElement.style.setProperty("--accent-color", hex);
  document.documentElement.style.setProperty("--accent-glow", hex + "73");
  const dot = document.getElementById("pilotAvatarDot");
  if (dot) {
    dot.style.background = hex;
    dot.style.boxShadow = `0 0 8px ${hex}`;
  }
  if (window.updatePlayerCubeColor) window.updatePlayerCubeColor(hex);
}

function renderProfileUI(user) {
  const callsign = profile?.callsign || user?.displayName || user?.email?.split("@")[0] || "PILOT-01";
  const provider = profile?.provider || (user ? "CLOUD" : "GUEST");

  document.getElementById("pilotCallsignDisplay").textContent = callsign;
  document.getElementById("pilotProviderTag").textContent = provider;
  document.getElementById("welcome-text").textContent = user?.email
    ? `PILOT ONLINE: ${callsign} (${user.email})`
    : `PILOT ONLINE: ${callsign}`;

  document.getElementById("modalCallsign").textContent = callsign;
  document.getElementById("modalProvider").textContent = provider;
  document.getElementById("editCallsignInput").value = callsign;

  const clearedCount = progress.cleared?.length || 0;
  const pct = Math.round((clearedCount / allLevels.length) * 100);
  document.getElementById("campaignSummary").textContent = `${clearedCount} / ${allLevels.length} CLEARED`;
  document.getElementById("modalProgressText").textContent = `Campaign Progress: ${clearedCount} / ${allLevels.length} Levels Cleared`;
  document.getElementById("modalProgressPct").textContent = `${pct}%`;
  document.getElementById("modalProgressFill").style.width = `${pct}%`;
  document.getElementById("statScore").textContent = progress.score || 0;
  document.getElementById("statCrystals").textContent = progress.crystals || 0;

  applyAccent(profile?.accentColor || "#00f0ff");
}

function renderLevels() {
  const cleared = progress.cleared || [];
  const nextLevel = allLevels.find((l) => !cleared.includes(l.id)) || allLevels[allLevels.length - 1];
  const continueBtn = document.getElementById("continueBtn");
  if (continueBtn) {
    continueBtn.href = `game.html?level=${nextLevel.id}`;
    continueBtn.innerHTML = `<span>▶ LAUNCH LEVEL ${nextLevel.id}</span>`;
  }

  const grid = document.getElementById("levelsGrid");
  grid.innerHTML = allLevels.map((lvl) => {
    const isCleared = cleared.includes(lvl.id);
    const isUnlocked = lvl.id === 1 || cleared.includes(lvl.id - 1);
    const statusLabel = isCleared ? "✓ CLEARED" : isUnlocked ? lvl.diff : "🔒 LOCKED";

    return `
      <article class="level-card ${isUnlocked ? "" : "locked"}">
        <div class="level-top">
          <span class="level-num">SECTOR ${String(lvl.id).padStart(2, "0")}</span>
          <span class="level-diff">${statusLabel}</span>
        </div>
        <div>
          <h4 class="level-title">${lvl.title}</h4>
          <p class="level-desc">${lvl.desc}</p>
        </div>
        <div class="level-stats">
          <span>CRYSTALS: 0 / ${lvl.crystals}</span>
          <span>${lvl.size || 25}×${lvl.size || 25}</span>
        </div>
        ${
          isUnlocked
            ? `<a href="game.html?level=${lvl.id}" class="btn-level-play">ENTER SECTOR ➔</a>`
            : `<span class="btn-level-locked">CLEAR SECTOR ${String(lvl.id - 1).padStart(2, "0")} FIRST</span>`
        }
      </article>
    `;
  }).join("");
}

async function loadCloudLevels() {
  try {
    const snap = await getDocs(collection(db, "levels"));
    const map = new Map(CAMPAIGN_LEVELS.map((l) => [l.id, { ...l, size: l.size || 25 }]));
    snap.forEach((d) => {
      const data = d.data();
      map.set(Number(data.id), {
        id: Number(data.id),
        title: data.title || `Sector ${data.id}`,
        diff: data.diff || "CUSTOM",
        desc: `Custom ${data.size}×${data.size} Gravity Sector.`,
        crystals: data.crystalCount ?? 0,
        size: data.size || 15
      });
    });
    allLevels = Array.from(map.values()).sort((a, b) => a.id - b.id);
  } catch (err) {
    console.warn("Cloud levels load skipped:", err.message);
  }
}

function updateDailyChallenge() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  document.getElementById("dailyDateLabel").textContent = `DAILY // ${y}-${m}-${d}`;
  document.getElementById("dailySeedText").textContent = `SEED: ${y}${m}${d}`;

  const tomorrow = new Date(now);
  tomorrow.setHours(24, 0, 0, 0);
  const diff = Math.max(0, Math.floor((tomorrow - now) / 1000));
  const hrs = String(Math.floor(diff / 3600)).padStart(2, "0");
  const mins = String(Math.floor((diff % 3600) / 60)).padStart(2, "0");
  const secs = String(diff % 60).padStart(2, "0");
  document.getElementById("dailyCountdown").textContent = `RESETS IN: ${hrs}:${mins}:${secs}`;
}

// Auth Gate
onAuthStateChanged(auth, async (user) => {
  if (!user && !profile?.isGuest) {
    window.location.href = "index.html";
    return;
  }
  const adminBtn = document.getElementById("adminBtn");
  if (adminBtn && user?.uid === ADMIN_UID) {
    adminBtn.style.display = "inline-flex";
  }
  progress = await loadProgress(user);
  if (user && (progress.callsign || progress.accentColor)) {
    profile = {
      ...(profile || {}),
      callsign: progress.callsign || profile?.callsign,
      accentColor: progress.accentColor || profile?.accentColor
    };
    localStorage.setItem(PILOT_KEY, JSON.stringify(profile));
  }
  if (user) {
    saveProfileToCloud(user, {
      callsign: profile?.callsign || user.displayName || user.email?.split("@")[0] || "PILOT",
      accentColor: profile?.accentColor || "#00f0ff"
    });
  }
  await loadCloudLevels();
  renderProfileUI(user);
  renderLevels();
});

// Log Out
document.getElementById("logout-btn").addEventListener("click", async () => {
  localStorage.removeItem(PILOT_KEY);
  try {
    await signOut(auth);
  } finally {
    window.location.href = "index.html";
  }
});

// Profile Modal
const modal = document.getElementById("profileModal");
document.getElementById("openProfileBtn").addEventListener("click", () => {
  modal.classList.add("open");
  modal.setAttribute("aria-hidden", "false");
});
document.getElementById("closeProfileBtn").addEventListener("click", () => {
  modal.classList.remove("open");
  modal.setAttribute("aria-hidden", "true");
});
document.getElementById("saveProfileBtn").addEventListener("click", async () => {
  const nextName = document.getElementById("editCallsignInput").value.trim();
  if (nextName) {
    profile = { ...(profile || {}), callsign: nextName };
    localStorage.setItem(PILOT_KEY, JSON.stringify(profile));
    if (auth.currentUser) {
      await updateProfile(auth.currentUser, { displayName: nextName }).catch(() => {});
      await saveProfileToCloud(auth.currentUser, {
        callsign: nextName,
        accentColor: profile.accentColor || "#00f0ff"
      });
    }
    renderProfileUI(auth.currentUser);
  }
  modal.classList.remove("open");
  modal.setAttribute("aria-hidden", "true");
});

renderLevels();
updateDailyChallenge();
setInterval(updateDailyChallenge, 1000);

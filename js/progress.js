import { doc, getDoc, setDoc } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { auth, db } from "../firebase-config.js";

const PROGRESS_KEY = "gravity_cube_progress";
const PILOT_KEY = "gravity_cube_pilot";

function getLocalProgress() {
  try {
    return JSON.parse(localStorage.getItem(PROGRESS_KEY) || '{"cleared":[],"score":0,"crystals":0,"flips":0,"levelStats":{}}');
  } catch {
    return { cleared: [], score: 0, crystals: 0, flips: 0, levelStats: {} };
  }
}

export async function loadProgress(user) {
  const local = getLocalProgress();
  if (!user) return local;

  try {
    const snap = await getDoc(doc(db, "users", user.uid));
    if (snap.exists()) {
      const data = snap.data();
      const merged = {
        callsign: data.callsign || null,
        accentColor: data.accentColor || null,
        cleared: data.clearedLevels || local.cleared || [],
        score: data.totalScore ?? local.score ?? 0,
        crystals: data.totalCrystals ?? local.crystals ?? 0,
        flips: data.totalFlips ?? local.flips ?? 0,
        levelStats: data.levelStats || local.levelStats || {}
      };
      localStorage.setItem(PROGRESS_KEY, JSON.stringify(merged));
      return merged;
    }
  } catch (err) {
    console.warn("Firestore load skipped:", err.message);
  }
  return local;
}

export async function saveProfileToCloud(user, { callsign, accentColor }) {
  if (!user) return;
  try {
    const resolvedEmail = user.email || user.providerData?.[0]?.email || null;
    await setDoc(
      doc(db, "users", user.uid),
      {
        email: resolvedEmail,
        callsign,
        accentColor,
        updatedAt: new Date().toISOString()
      },
      { merge: true }
    );
  } catch (err) {
    console.warn("Firestore profile save skipped:", err.message);
  }
}

export async function saveLevelClear({ levelId, score, crystals, moves, flips }) {
  const progress = getLocalProgress();
  const key = String(levelId);

  if (typeof levelId === "number" && !progress.cleared.includes(levelId)) {
    progress.cleared.push(levelId);
  }

  const prevBest = progress.levelStats?.[key]?.bestScore || 0;
  progress.score = (progress.score || 0) + score;
  progress.crystals = (progress.crystals || 0) + crystals;
  progress.flips = (progress.flips || 0) + flips;
  progress.levelStats = {
    ...(progress.levelStats || {}),
    [key]: {
      bestScore: Math.max(prevBest, score),
      lastMoves: moves,
      crystals
    }
  };

  localStorage.setItem(PROGRESS_KEY, JSON.stringify(progress));

  const user = auth.currentUser;
  if (!user) return progress;

  const pilot = JSON.parse(localStorage.getItem(PILOT_KEY) || "null");
  const resolvedEmail = user.email || user.providerData?.[0]?.email || null;
  try {
    await setDoc(
      doc(db, "users", user.uid),
      {
        email: resolvedEmail,
        callsign: pilot?.callsign || user.displayName || resolvedEmail?.split("@")[0] || "PILOT",
        accentColor: pilot?.accentColor || "#00f0ff",
        clearedLevels: progress.cleared,
        totalScore: progress.score,
        totalCrystals: progress.crystals,
        totalFlips: progress.flips,
        levelStats: progress.levelStats,
        updatedAt: new Date().toISOString()
      },
      { merge: true }
    );
  } catch (err) {
    console.warn("Firestore save skipped:", err.message);
  }

  return progress;
}

export const FACES = ["TOP", "LEFT", "FRONT", "RIGHT", "BACK", "BOTTOM"];

export const CAMPAIGN_LEVELS = [
  {
    id: 1,
    title: "First Flip",
    diff: "INTRO",
    size: 11,
    seed: 1011,
    enforceWallRatio: true,
    minWallRatio: 0.42,
    crystalCount: 8,
    start: { face: "BOTTOM", r: 1, c: 1 },
    goal: { face: "BACK", r: 9, c: 9 },
    portals: [
      { id: "G1", type: "green", a: { face: "BOTTOM", r: 9, c: 5 }, b: { face: "TOP", r: 1, c: 5 } },
      { id: "R1", type: "red", a: { face: "TOP", r: 9, c: 7 }, b: { face: "FRONT", r: 1, c: 7 } },
      { id: "G2", type: "green", a: { face: "FRONT", r: 9, c: 3 }, b: { face: "BACK", r: 1, c: 3 } }
    ]
  },
  {
    id: 2,
    title: "Around the Corner",
    diff: "EASY",
    size: 13,
    seed: 2022,
    enforceWallRatio: true,
    minWallRatio: 0.44,
    crystalCount: 15,
    start: { face: "BOTTOM", r: 1, c: 1 },
    goal: { face: "RIGHT", r: 11, c: 11 },
    portals: [
      { id: "R1", type: "red", a: { face: "BOTTOM", r: 11, c: 7 }, b: { face: "FRONT", r: 1, c: 7 } },
      { id: "R2", type: "red", a: { face: "FRONT", r: 11, c: 3 }, b: { face: "RIGHT", r: 1, c: 3 } }
    ]
  },
  {
    id: 3,
    title: "Hidden Vault",
    diff: "MEDIUM",
    size: 15,
    seed: 3033,
    enforceWallRatio: true,
    minWallRatio: 0.45,
    crystalCount: 20,
    start: { face: "BOTTOM", r: 1, c: 1 },
    goal: { face: "FRONT", r: 7, c: 7 },
    portals: [
      { id: "R1", type: "red", a: { face: "BOTTOM", r: 13, c: 5 }, b: { face: "LEFT", r: 1, c: 5 } },
      { id: "G1", type: "green", a: { face: "LEFT", r: 13, c: 9 }, b: { face: "RIGHT", r: 1, c: 9 } },
      { id: "R2", type: "red", a: { face: "RIGHT", r: 13, c: 7 }, b: { face: "FRONT", r: 3, c: 7 } }
    ]
  },
  {
    id: 4,
    title: "Chain Reaction",
    diff: "HARD",
    size: 19,
    seed: 4044,
    enforceWallRatio: true,
    minWallRatio: 0.46,
    crystalCount: 25,
    start: { face: "BOTTOM", r: 1, c: 1 },
    goal: { face: "TOP", r: 17, c: 17 },
    portals: [
      { id: "R1", type: "red", a: { face: "BOTTOM", r: 17, c: 9 }, b: { face: "FRONT", r: 1, c: 9 } },
      { id: "G1", type: "green", a: { face: "FRONT", r: 17, c: 15 }, b: { face: "BACK", r: 1, c: 15 } },
      { id: "R2", type: "red", a: { face: "BACK", r: 15, c: 3 }, b: { face: "RIGHT", r: 3, c: 3 } },
      { id: "G2", type: "green", a: { face: "RIGHT", r: 17, c: 11 }, b: { face: "LEFT", r: 1, c: 11 } },
      { id: "R3", type: "red", a: { face: "LEFT", r: 17, c: 5 }, b: { face: "TOP", r: 1, c: 5 } }
    ]
  },
  {
    id: 5,
    title: "Gravity Labyrinth",
    diff: "MASTER",
    size: 25,
    seed: 5055,
    enforceWallRatio: true,
    minWallRatio: 0.48,
    crystalCount: 25,
    start: { face: "BOTTOM", r: 1, c: 1 },
    goal: { face: "FRONT", r: 13, c: 13 },
    portals: [
      { id: "R1", type: "red", a: { face: "BOTTOM", r: 23, c: 11 }, b: { face: "FRONT", r: 1, c: 11 } },
      { id: "G1", type: "green", a: { face: "FRONT", r: 23, c: 21 }, b: { face: "BACK", r: 1, c: 21 } },
      { id: "R2", type: "red", a: { face: "BACK", r: 21, c: 3 }, b: { face: "RIGHT", r: 3, c: 3 } },
      { id: "G2", type: "green", a: { face: "RIGHT", r: 23, c: 17 }, b: { face: "LEFT", r: 1, c: 17 } },
      { id: "R3", type: "red", a: { face: "LEFT", r: 23, c: 9 }, b: { face: "TOP", r: 1, c: 9 } },
      { id: "G3", type: "green", a: { face: "TOP", r: 23, c: 13 }, b: { face: "FRONT", r: 11, c: 13 } }
    ]
  }
];

function seededRng(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function getDailyLevel() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  const seed = Number(`${y}${m}${d}`);
  const size = 19;

  const rng = seededRng(seed + 42);
  const faceOrder = [...FACES];
  for (let i = faceOrder.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [faceOrder[i], faceOrder[j]] = [faceOrder[j], faceOrder[i]];
  }

  const maxIdx = Math.floor((size - 2) / 2);
  const randOdd = () => 1 + Math.floor(rng() * maxIdx) * 2;
  const used = new Set();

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
    return { face, r: 1, c: 1 };
  };

  const start = pickPoint(faceOrder[0]);
  const portals = [];
  for (let i = 0; i < faceOrder.length - 1; i++) {
    const type = i % 2 === 0 ? "green" : "red";
    const id = (type === "green" ? "G" : "R") + (i + 1);
    portals.push({
      id,
      type,
      a: pickPoint(faceOrder[i]),
      b: pickPoint(faceOrder[i + 1])
    });
  }
  const goal = pickPoint(faceOrder[faceOrder.length - 1]);

  return {
    id: `daily_${y}${m}${d}`,
    title: `Daily Cube (${y}-${m}-${d})`,
    diff: "DAILY",
    size,
    seed,
    enforceWallRatio: true,
    minWallRatio: 0.46,
    crystalCount: 20,
    start,
    goal,
    portals
  };
}

export function getLevelById(id) {
  const num = Number(id);
  return CAMPAIGN_LEVELS.find((l) => l.id === num) || CAMPAIGN_LEVELS[0];
}

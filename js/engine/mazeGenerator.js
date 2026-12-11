import { FACES } from "../../levels/levels.js";

/**
 * Deterministic PRNG (Mulberry32) so a given seed always builds the exact same maze.
 */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Breadth-First Search shortest path on a single face grid (0 = floor, 1 = wall).
 * Returns array of { r, c } or null if unreachable.
 */
export function bfsPath(grid, start, goal) {
  const size = grid.length;
  if (grid[start.r]?.[start.c] !== 0 || grid[goal.r]?.[goal.c] !== 0) return null;

  const queue = [{ r: start.r, c: start.c }];
  const visited = Array.from({ length: size }, () => Array(size).fill(false));
  const parent = Array.from({ length: size }, () => Array(size).fill(null));
  visited[start.r][start.c] = true;

  const dirs = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1]
  ];

  let head = 0;
  while (head < queue.length) {
    const cur = queue[head++];
    if (cur.r === goal.r && cur.c === goal.c) {
      const path = [];
      let p = cur;
      while (p) {
        path.push(p);
        p = parent[p.r][p.c];
      }
      return path.reverse();
    }

    for (const [dr, dc] of dirs) {
      const nr = cur.r + dr;
      const nc = cur.c + dc;
      if (nr >= 0 && nr < size && nc >= 0 && nc < size && !visited[nr][nc] && grid[nr][nc] === 0) {
        visited[nr][nc] = true;
        parent[nr][nc] = cur;
        queue.push({ r: nr, c: nc });
      }
    }
  }
  return null;
}

function getWallRatio(grid) {
  const size = grid.length;
  let walls = 0;
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (grid[r][c] === 1) walls++;
    }
  }
  return walls / (size * size);
}

/**
 * Carves a maze on a single face using recursive backtracker + optional wall-ratio check.
 */
function generateFaceGrid(size, seed, requiredPoints, enforceWallRatio, minWallRatio) {
  let attempt = 0;
  let bestGrid = null;

  while (attempt < 12) {
    const rng = mulberry32(seed + attempt * 7919);
    const grid = Array.from({ length: size }, () => Array(size).fill(1));

    const startR = 1;
    const startC = 1;
    grid[startR][startC] = 0;
    const stack = [[startR, startC]];

    const dirs = [
      [-2, 0],
      [2, 0],
      [0, -2],
      [0, 2]
    ];

    while (stack.length > 0) {
      const [r, c] = stack[stack.length - 1];
      const shuffled = [...dirs].sort(() => rng() - 0.5);
      let carved = false;

      for (const [dr, dc] of shuffled) {
        const nr = r + dr;
        const nc = c + dc;
        if (nr > 0 && nr < size - 1 && nc > 0 && nc < size - 1 && grid[nr][nc] === 1) {
          grid[r + dr / 2][c + dc / 2] = 0;
          grid[nr][nc] = 0;
          stack.push([nr, nc]);
          carved = true;
          break;
        }
      }

      if (!carved) stack.pop();
    }

    // Ensure all required points (start, goal, portals) are open and connected
    for (const pt of requiredPoints) {
      grid[pt.r][pt.c] = 0;
      if (pt.r > 1 && grid[pt.r - 1][pt.c] === 1 && pt.r % 2 === 0) grid[pt.r - 1][pt.c] = 0;
      if (pt.c > 1 && grid[pt.r][pt.c - 1] === 1 && pt.c % 2 === 0) grid[pt.r][pt.c - 1] = 0;
    }

    let allConnected = true;
    if (requiredPoints.length >= 2) {
      const anchor = requiredPoints[0];
      for (let i = 1; i < requiredPoints.length; i++) {
        if (!bfsPath(grid, anchor, requiredPoints[i])) {
          allConnected = false;
          break;
        }
      }
    }

    bestGrid = grid;
    const ratioOk = !enforceWallRatio || getWallRatio(grid) >= (minWallRatio ?? 0.4);
    if (allConnected && ratioOk) return grid;

    attempt++;
  }

  return bestGrid;
}

/**
 * Parses a hand-crafted 6-face string grid ('#' = wall, '.' / 'S' / 'G' = floor).
 */
function parseCustomGrid(lines) {
  return lines.map((row) =>
    row.split("").map((ch) => (ch === "#" ? 1 : 0))
  );
}

/**
 * BFS flood-fill from start across all connected portals, treating goal as blocked,
 * so every returned floor tile is guaranteed reachable before winning.
 */
function getReachableFloorTiles(grids, start, goal, portalMap, excludeSet) {
  const size = grids[start.face].length;
  const startKey = `${start.face}:${start.r},${start.c}`;
  const visited = new Set([startKey]);
  const queue = [{ face: start.face, r: start.r, c: start.c }];
  const tiles = [];
  const dirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];

  let head = 0;
  while (head < queue.length) {
    const cur = queue[head++];
    const curKey = `${cur.face}:${cur.r},${cur.c}`;
    if (!excludeSet.has(curKey)) {
      tiles.push({ face: cur.face, r: cur.r, c: cur.c });
    }

    const portal = portalMap[curKey];
    if (portal) {
      const t = portal.target;
      const tKey = `${t.face}:${t.r},${t.c}`;
      if (!visited.has(tKey) && !(t.face === goal.face && t.r === goal.r && t.c === goal.c)) {
        visited.add(tKey);
        queue.push({ face: t.face, r: t.r, c: t.c });
      }
    }

    for (const [dr, dc] of dirs) {
      const nr = cur.r + dr;
      const nc = cur.c + dc;
      if (nr < 0 || nr >= size || nc < 0 || nc >= size) continue;
      if (grids[cur.face][nr][nc] !== 0) continue;
      if (cur.face === goal.face && nr === goal.r && nc === goal.c) continue;

      const nKey = `${cur.face}:${nr},${nc}`;
      if (!visited.has(nKey)) {
        visited.add(nKey);
        queue.push({ face: cur.face, r: nr, c: nc });
      }
    }
  }
  return tiles;
}

/**
 * Builds the full 6-face world data from a level config (supports both seed and custom grids).
 */
export function buildLevelWorld(levelConfig) {
  const size = levelConfig.size;
  const grids = {};
  const facePoints = {};
  FACES.forEach((f) => {
    facePoints[f] = [];
  });

  facePoints[levelConfig.start.face].push(levelConfig.start);
  facePoints[levelConfig.goal.face].push(levelConfig.goal);

  const portalMap = {};
  for (const p of levelConfig.portals || []) {
    facePoints[p.a.face].push(p.a);
    facePoints[p.b.face].push(p.b);
    portalMap[`${p.a.face}:${p.a.r},${p.a.c}`] = {
      id: p.id,
      type: p.type,
      target: p.b
    };
    portalMap[`${p.b.face}:${p.b.r},${p.b.c}`] = {
      id: p.id,
      type: p.type,
      target: p.a
    };
  }

  FACES.forEach((face, idx) => {
    if (levelConfig.grids && levelConfig.grids[face]) {
      grids[face] = parseCustomGrid(levelConfig.grids[face]);
    } else {
      grids[face] = generateFaceGrid(
        size,
        (levelConfig.seed || 1000) + idx * 131,
        facePoints[face],
        Boolean(levelConfig.enforceWallRatio),
        levelConfig.minWallRatio ?? 0.42
      );
    }
  });

  // Use custom crystals if provided, otherwise place only on BFS-verified reachable tiles
  const crystals = [];
  if (Array.isArray(levelConfig.crystals) && levelConfig.crystals.length > 0) {
    levelConfig.crystals.forEach((cr) => crystals.push({ ...cr, collected: false }));
  } else {
    const used = new Set([
      `${levelConfig.start.face}:${levelConfig.start.r},${levelConfig.start.c}`,
      `${levelConfig.goal.face}:${levelConfig.goal.r},${levelConfig.goal.c}`,
      ...Object.keys(portalMap)
    ]);

    const reachableTiles = getReachableFloorTiles(
      grids,
      levelConfig.start,
      levelConfig.goal,
      portalMap,
      used
    );

    const rng = mulberry32((levelConfig.seed || 999) + 777);
    for (let i = reachableTiles.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [reachableTiles[i], reachableTiles[j]] = [reachableTiles[j], reachableTiles[i]];
    }

    const targetCrystals = Math.min(levelConfig.crystalCount ?? 15, reachableTiles.length);
    for (let i = 0; i < targetCrystals; i++) {
      crystals.push({ ...reachableTiles[i], collected: false });
    }
  }

  return {
    size,
    grids,
    portalMap,
    crystals,
    start: levelConfig.start,
    goal: levelConfig.goal
  };
}

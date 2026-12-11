import { FACES } from "../../levels/levels.js";

const NET_POS = {
  TOP: { gx: 1, gy: 0 },
  LEFT: { gx: 0, gy: 1 },
  FRONT: { gx: 1, gy: 1 },
  RIGHT: { gx: 2, gy: 1 },
  BACK: { gx: 3, gy: 1 },
  BOTTOM: { gx: 1, gy: 2 }
};

export class FogMinimap {
  constructor(canvas, world) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.world = world;
    this.explored = {};

    FACES.forEach((f) => {
      this.explored[f] = Array.from({ length: world.size }, () =>
        Array(world.size).fill(false)
      );
    });
  }

  revealAround(face, row, col, radius = 2) {
    const size = this.world.size;
    for (let dr = -radius; dr <= radius; dr++) {
      for (let dc = -radius; dc <= radius; dc++) {
        const nr = row + dr;
        const nc = col + dc;
        if (nr >= 0 && nr < size && nc >= 0 && nc < size) {
          this.explored[face][nr][nc] = true;
        }
      }
    }
  }

  render(player) {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    ctx.clearRect(0, 0, w, h);

    const pad = 10;
    const gap = 8;
    const faceBox = Math.floor(Math.min((w - pad * 2 - gap * 3) / 4, (h - pad * 2 - gap * 2) / 3));
    const offsetX = Math.floor((w - (faceBox * 4 + gap * 3)) / 2);
    const offsetY = Math.floor((h - (faceBox * 3 + gap * 2)) / 2);
    const cell = faceBox / this.world.size;

    for (const face of FACES) {
      const pos = NET_POS[face];
      const fx = offsetX + pos.gx * (faceBox + gap);
      const fy = offsetY + pos.gy * (faceBox + gap);
      const grid = this.world.grids[face];
      const exp = this.explored[face];

      // Face background (black fog)
      ctx.fillStyle = "#04060c";
      ctx.fillRect(fx, fy, faceBox, faceBox);

      for (let r = 0; r < this.world.size; r++) {
        for (let c = 0; c < this.world.size; c++) {
          if (!exp[r][c]) continue;

          const x = fx + c * cell;
          const y = fy + r * cell;
          const isNear =
            face === player.face &&
            Math.abs(r - player.r) <= 2 &&
            Math.abs(c - player.c) <= 2;

          if (grid[r][c] === 1) {
            ctx.fillStyle = isNear ? "#2b3d63" : "#1b253d";
          } else {
            ctx.fillStyle = isNear ? "#162238" : "#0d1322";
          }
          ctx.fillRect(x, y, Math.ceil(cell), Math.ceil(cell));

          const portal = this.world.portalMap[`${face}:${r},${c}`];
          if (portal) {
            ctx.fillStyle = portal.type === "green" ? "#26e07f" : "#ff3366";
            ctx.fillRect(x, y, Math.ceil(cell), Math.ceil(cell));
          }

          if (this.world.goal.face === face && this.world.goal.r === r && this.world.goal.c === c) {
            ctx.fillStyle = "#ffcf24";
            ctx.fillRect(x, y, Math.ceil(cell), Math.ceil(cell));
          }
        }
      }

      // Discovered crystals
      for (const cr of this.world.crystals) {
        if (!cr.collected && cr.face === face && exp[cr.r][cr.c]) {
          ctx.fillStyle = "#00f0ff";
          ctx.beginPath();
          ctx.arc(fx + (cr.c + 0.5) * cell, fy + (cr.r + 0.5) * cell, Math.max(1.5, cell * 0.28), 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Player marker
      if (face === player.face) {
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(fx + player.c * cell, fy + player.r * cell, Math.max(3, cell), Math.max(3, cell));
      }

      // Face border + label
      ctx.strokeStyle = face === player.face ? "#00f0ff" : "rgba(88, 166, 255, 0.28)";
      ctx.lineWidth = face === player.face ? 2 : 1;
      ctx.strokeRect(fx, fy, faceBox, faceBox);

      ctx.fillStyle = face === player.face ? "#00f0ff" : "#8b99ad";
      ctx.font = "600 9px 'JetBrains Mono', monospace";
      ctx.fillText(face, fx + 3, fy - 2 > 8 ? fy - 2 : fy + 10);
    }
  }
}

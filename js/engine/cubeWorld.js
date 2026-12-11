import { FACES } from "../../levels/levels.js";

export const FACE_BASIS = {
  TOP: {
    normal: new THREE.Vector3(0, 1, 0),
    right: new THREE.Vector3(1, 0, 0),
    down: new THREE.Vector3(0, 0, 1)
  },
  BOTTOM: {
    normal: new THREE.Vector3(0, -1, 0),
    right: new THREE.Vector3(1, 0, 0),
    down: new THREE.Vector3(0, 0, -1)
  },
  FRONT: {
    normal: new THREE.Vector3(0, 0, 1),
    right: new THREE.Vector3(1, 0, 0),
    down: new THREE.Vector3(0, -1, 0)
  },
  BACK: {
    normal: new THREE.Vector3(0, 0, -1),
    right: new THREE.Vector3(-1, 0, 0),
    down: new THREE.Vector3(0, -1, 0)
  },
  RIGHT: {
    normal: new THREE.Vector3(1, 0, 0),
    right: new THREE.Vector3(0, 0, -1),
    down: new THREE.Vector3(0, -1, 0)
  },
  LEFT: {
    normal: new THREE.Vector3(-1, 0, 0),
    right: new THREE.Vector3(0, 0, 1),
    down: new THREE.Vector3(0, -1, 0)
  }
};

export function cellToWorld(face, r, c, size, heightOffset = 0) {
  const basis = FACE_BASIS[face];
  const half = size / 2;
  const u = c - half + 0.5;
  const v = r - half + 0.5;

  return new THREE.Vector3()
    .addScaledVector(basis.normal, half + heightOffset)
    .addScaledVector(basis.right, u)
    .addScaledVector(basis.down, v);
}

export class CubeWorld3D {
  constructor(container, world, accentHex = "#00f0ff") {
    this.container = container;
    this.world = world;
    this.accentHex = accentHex;
    this.crystalMeshes = [];
    this.goalMesh = null;
    this.portalBeams = null;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(
      70,
      container.clientWidth / Math.max(1, container.clientHeight),
      0.08,
      250
    );

    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(container.clientWidth, container.clientHeight);
    container.appendChild(this.renderer.domElement);

    this.scene.add(new THREE.AmbientLight(0xdbeafe, 0.78));
    const dir1 = new THREE.DirectionalLight(0x60a5fa, 0.85);
    dir1.position.set(25, 35, 30);
    this.scene.add(dir1);

    const dir2 = new THREE.DirectionalLight(0xa78bfa, 0.45);
    dir2.position.set(-25, -30, -20);
    this.scene.add(dir2);

    this._buildCube();
    this._buildPlayer();
  }

  _buildCube() {
    const size = this.world.size;

    // Core cube base
    const coreGeo = new THREE.BoxGeometry(size, size, size);
    const coreMat = new THREE.MeshStandardMaterial({
      color: 0x0b1222,
      roughness: 0.75
    });
    this.scene.add(new THREE.Mesh(coreGeo, coreMat));

    const wireMat = new THREE.LineBasicMaterial({
      color: 0x00f0ff,
      transparent: true,
      opacity: 0.25
    });
    this.scene.add(new THREE.LineSegments(new THREE.EdgesGeometry(coreGeo), wireMat));

    // Walls & Portals per face
    const wallGeo = new THREE.BoxGeometry(0.96, 0.96, 0.96);
    const wallMat = new THREE.MeshStandardMaterial({
      color: 0x1e2c4a,
      roughness: 0.45,
      metalness: 0.15
    });

    const greenMat = new THREE.MeshStandardMaterial({
      color: 0x26e07f,
      emissive: 0x26e07f,
      emissiveIntensity: 0.85
    });
    const redMat = new THREE.MeshStandardMaterial({
      color: 0xff3366,
      emissive: 0xff3366,
      emissiveIntensity: 0.85
    });
    const padGeo = new THREE.BoxGeometry(0.86, 0.86, 0.86);

    for (const face of FACES) {
      const grid = this.world.grids[face];
      const basis = FACE_BASIS[face];
      const q = new THREE.Quaternion().setFromRotationMatrix(
        new THREE.Matrix4().makeBasis(basis.right, basis.normal, basis.down)
      );

      for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
          if (grid[r][c] === 1) {
            const wall = new THREE.Mesh(wallGeo, wallMat);
            wall.position.copy(cellToWorld(face, r, c, size, 0.48));
            wall.quaternion.copy(q);
            this.scene.add(wall);
          }

          const portal = this.world.portalMap[`${face}:${r},${c}`];
          if (portal) {
            const pad = new THREE.Mesh(padGeo, portal.type === "green" ? greenMat : redMat);
            pad.position.copy(cellToWorld(face, r, c, size, 0.14));
            pad.quaternion.copy(q);
            this.scene.add(pad);
          }
        }
      }
    }

    // Golden Goal Cube
    const goalGeo = new THREE.OctahedronGeometry(0.48, 0);
    const goalMat = new THREE.MeshStandardMaterial({
      color: 0xffcf24,
      emissive: 0xffcf24,
      emissiveIntensity: 1.1,
      metalness: 0.5,
      roughness: 0.15
    });
    this.goalMesh = new THREE.Mesh(goalGeo, goalMat);
    this.goalMesh.position.copy(
      cellToWorld(this.world.goal.face, this.world.goal.r, this.world.goal.c, size, 0.65)
    );
    this.scene.add(this.goalMesh);

    const goalLight = new THREE.PointLight(0xffcf24, 1.8, 12);
    goalLight.position.copy(this.goalMesh.position);
    this.scene.add(goalLight);

    // Collectible Crystals
    const crystalGeo = new THREE.OctahedronGeometry(0.35, 0);
    const crystalMat = new THREE.MeshStandardMaterial({
      color: 0x00f0ff,
      emissive: 0x00f0ff,
      emissiveIntensity: 1.2
    });

    this.world.crystals.forEach((cr, idx) => {
      const mesh = new THREE.Mesh(crystalGeo, crystalMat);
      mesh.position.copy(cellToWorld(cr.face, cr.r, cr.c, size, 0.5));
      mesh.userData.index = idx;
      this.scene.add(mesh);
      this.crystalMeshes.push(mesh);
    });
  }

  _buildPlayer() {
    const playerGeo = new THREE.BoxGeometry(0.68, 0.68, 0.68);
    const playerMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: new THREE.Color(this.accentHex),
      emissiveIntensity: 0.65
    });
    this.playerMesh = new THREE.Mesh(playerGeo, playerMat);
    this.scene.add(this.playerMesh);
  }

  hideCrystal(index) {
    if (this.crystalMeshes[index]) {
      this.crystalMeshes[index].visible = false;
    }
  }

  updateCameraAndPlayer(player, viewMode, yaw, pitch, elapsed) {
    const size = this.world.size;
    const basis = FACE_BASIS[player.face];
    const playerPos = cellToWorld(player.face, player.r, player.c, size, 0.42);
    this.playerMesh.position.lerp(playerPos, 0.35);

    const up = basis.normal.clone();
    // Forward direction on current face rotated by yaw around face normal
    const baseForward = basis.down.clone().negate();
    const qYaw = new THREE.Quaternion().setFromAxisAngle(up, yaw);
    const forward = baseForward.clone().applyQuaternion(qYaw).normalize();
    const right = new THREE.Vector3().crossVectors(forward, up).normalize();
    const qPitch = new THREE.Quaternion().setFromAxisAngle(right, pitch);
    const lookDir = forward.clone().applyQuaternion(qPitch).normalize();

    if (viewMode === "fpv") {
      this.playerMesh.visible = false;
      const eyePos = this.playerMesh.position.clone().addScaledVector(up, 0.35);
      this.camera.position.copy(eyePos);
      this.camera.up.copy(up);
      this.camera.lookAt(eyePos.clone().add(lookDir));
    } else {
      this.playerMesh.visible = true;
      const camPos = this.playerMesh.position
        .clone()
        .addScaledVector(up, 6.5)
        .addScaledVector(forward, -6.5);
      this.camera.position.lerp(camPos, 0.16);
      this.camera.up.copy(up);
      this.camera.lookAt(this.playerMesh.position);
    }

    if (this.goalMesh) {
      this.goalMesh.rotation.y = elapsed * 1.8;
      this.goalMesh.rotation.x = elapsed * 1.1;
    }
    for (const m of this.crystalMeshes) {
      if (m.visible) m.rotation.y = elapsed * 2.2;
    }

    this.renderer.render(this.scene, this.camera);
  }

  resize() {
    const w = this.container.clientWidth;
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }
}

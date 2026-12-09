(() => {
  const container = document.getElementById('bgCanvasContainer');
  if (!container || typeof THREE === 'undefined') return;

  // Lightweight Web Audio synth (always on)
  let audioCtx = null;
  function playClick(freq = 540) {
    try {
      audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
      gain.gain.setValueAtTime(0.05, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.08);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + 0.08);
    } catch (_) {}
  }

  window.playSynthWarp = () => playClick(760);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.1, 200);
  camera.position.set(0, 6, 42);

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  container.appendChild(renderer.domElement);

  scene.add(new THREE.AmbientLight(0xdbeafe, 0.7));
  const dirLight = new THREE.DirectionalLight(0x00f0ff, 1.1);
  dirLight.position.set(20, 30, 25);
  scene.add(dirLight);

  const mazeGroup = new THREE.Group();
  mazeGroup.rotation.set(0.25, 0.35, 0);
  scene.add(mazeGroup);

  const outerSize = 24;
  const boxGeo = new THREE.BoxGeometry(outerSize, outerSize, outerSize);

  const faceMat = new THREE.MeshStandardMaterial({
    color: 0x0a1930,
    transparent: true,
    opacity: 0.18,
    roughness: 0.3
  });
  mazeGroup.add(new THREE.Mesh(boxGeo, faceMat));

  const outerWireMat = new THREE.LineBasicMaterial({
    color: 0x00f0ff,
    transparent: true,
    opacity: 0.38
  });
  mazeGroup.add(new THREE.LineSegments(new THREE.EdgesGeometry(boxGeo), outerWireMat));

  // Portals & Goal cubes
  const portalGeo = new THREE.BoxGeometry(1.3, 1.3, 1.3);
  const greenMat = new THREE.MeshStandardMaterial({ color: 0x26e07f, emissive: 0x26e07f, emissiveIntensity: 0.85 });
  const redMat = new THREE.MeshStandardMaterial({ color: 0xff3366, emissive: 0xff3366, emissiveIntensity: 0.85 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xffcf24, emissive: 0xffcf24, emissiveIntensity: 1.1, metalness: 0.6, roughness: 0.15 });
  const playerMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x00f0ff, emissiveIntensity: 0.65 });

  const g1a = new THREE.Mesh(portalGeo, greenMat);
  g1a.position.set(-6, -outerSize / 2 + 0.65, 4);
  const g1b = new THREE.Mesh(portalGeo, greenMat);
  g1b.position.set(-6, outerSize / 2 - 0.65, 4);
  mazeGroup.add(g1a, g1b);

  const greenBeam = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints([g1a.position, g1b.position]),
    new THREE.LineBasicMaterial({ color: 0x26e07f, transparent: true, opacity: 0.35 })
  );
  mazeGroup.add(greenBeam);

  const r1a = new THREE.Mesh(portalGeo, redMat);
  r1a.position.set(4, -outerSize / 2 + 0.65, 8);
  const r1b = new THREE.Mesh(portalGeo, redMat);
  r1b.position.set(4, -outerSize / 2 + 8, outerSize / 2 - 0.65);
  mazeGroup.add(r1a, r1b);

  const redBeam = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints([r1a.position, r1b.position]),
    new THREE.LineBasicMaterial({ color: 0xff3366, transparent: true, opacity: 0.4 })
  );
  mazeGroup.add(redBeam);

  const goalCube = new THREE.Mesh(portalGeo, goldMat);
  goalCube.position.set(8, 8, outerSize / 2 - 1.2);
  mazeGroup.add(goalCube);

  const playerCube = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.1, 1.1), playerMat);
  playerCube.position.set(-10, -outerSize / 2 + 0.65, -8);
  mazeGroup.add(playerCube);

  // Quantum dust particles
  const particleCount = 900;
  const partGeo = new THREE.BufferGeometry();
  const posArray = new Float32Array(particleCount * 3);
  for (let i = 0; i < posArray.length; i++) {
    posArray[i] = (Math.random() - 0.5) * 85;
  }
  partGeo.setAttribute('position', new THREE.BufferAttribute(posArray, 3));
  const particleField = new THREE.Points(
    partGeo,
    new THREE.PointsMaterial({ size: 0.4, color: 0x58a6ff, transparent: true, opacity: 0.5 })
  );
  scene.add(particleField);

  // Expose hooks for auth UI
  window.updatePlayerCubeColor = (hex) => {
    playerMat.emissive.set(hex);
    outerWireMat.color.set(hex);
  };

  let isWarping = false;
  window.setWarpSpeed = (active) => {
    isWarping = active;
  };

  let mouseX = 0;
  let mouseY = 0;
  const spinSpeed = 0.006; // Fixed 2.0x spin

  window.addEventListener('mousemove', (e) => {
    mouseX = (e.clientX / window.innerWidth) * 2 - 1;
    mouseY = -(e.clientY / window.innerHeight) * 2 + 1;
  });

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  const clock = new THREE.Clock();
  function animate() {
    requestAnimationFrame(animate);
    const elapsed = clock.getElapsedTime();

    if (isWarping) {
      mazeGroup.rotation.y += 0.05;
      mazeGroup.rotation.x += 0.03;
      camera.position.z = THREE.MathUtils.lerp(camera.position.z, 18, 0.06);
    } else {
      mazeGroup.rotation.y += spinSpeed;
      mazeGroup.rotation.x += spinSpeed * 0.45;
      camera.position.x = THREE.MathUtils.lerp(camera.position.x, mouseX * 3.5, 0.04);
      camera.position.y = THREE.MathUtils.lerp(camera.position.y, 6 + mouseY * 3.5, 0.04);
      camera.lookAt(0, 0, 0);
    }

    const pulse = 1 + Math.sin(elapsed * 4) * 0.14;
    goalCube.scale.set(pulse, pulse, pulse);
    playerCube.position.y = -outerSize / 2 + 0.65 + Math.sin(elapsed * 3) * 0.15;
    particleField.rotation.y += 0.0006;

    renderer.render(scene, camera);
  }
  animate();
})();

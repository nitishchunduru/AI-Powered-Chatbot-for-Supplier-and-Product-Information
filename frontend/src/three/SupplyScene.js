/**
 * The 3D "supply network": a faceted glass core, supplier nodes orbiting it,
 * light links with travelling data pulses, and a drifting particle field.
 *
 * Interaction:
 *  - spring-damped tilt and a moving specular light that follow the cursor
 *  - drag on the hero to spin the network (with inertia)
 *  - GSAP ScrollTrigger scrubs the camera: fly forward, orbit, then recede
 *
 * Everything is procedural (no model or texture downloads).
 */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);

const VIOLET = new THREE.Color('#8b5cf6');
const CYAN = new THREE.Color('#22d3ee');
const NODE_COUNT = 22;
const PULSE_COUNT = 36;

const particleVertex = /* glsl */ `
  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uSize;
  attribute float aScale;
  attribute vec3 aColor;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vec3 p = position;
    p.y += sin(uTime * 0.18 + position.x * 0.45) * 0.35;
    p.x += cos(uTime * 0.14 + position.z * 0.35) * 0.35;
    p.z += sin(uTime * 0.11 + position.y * 0.5) * 0.25;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = uSize * aScale * uPixelRatio / -mv.z;
    vColor = aColor;
    vAlpha = smoothstep(32.0, 5.0, -mv.z) * (0.55 + 0.45 * sin(uTime * 0.8 + position.x * 3.0));
  }
`;

const particleFragment = /* glsl */ `
  uniform float uOpacity;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    float a = smoothstep(0.5, 0.0, d);
    gl_FragColor = vec4(vColor, a * a * vAlpha * uOpacity);
  }
`;

function glowTexture() {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.25, 'rgba(255,255,255,0.75)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function fibonacciSphere(count, radius, jitter) {
  const points = [];
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < count; i++) {
    const y = 1 - (i / (count - 1)) * 2;
    const r = Math.sqrt(1 - y * y);
    const theta = golden * i;
    const rad = radius + (Math.sin(i * 12.9898) * 0.5 + 0.5) * jitter;
    points.push(new THREE.Vector3(Math.cos(theta) * r * rad, y * rad * 0.82, Math.sin(theta) * r * rad));
  }
  return points;
}

export function createSupplyScene({ canvas, hero, onFirstFrame }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  let pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
  renderer.setPixelRatio(pixelRatio);
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x09090b, 0.045);
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTexture = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTexture;

  // ---- Lights: two coloured rims plus a light that follows the cursor for moving highlights.
  scene.add(new THREE.AmbientLight(0xffffff, 0.25));
  const violetLight = new THREE.PointLight(VIOLET, 40, 20, 2);
  violetLight.position.set(3.5, 2.5, 3);
  const cyanLight = new THREE.PointLight(CYAN, 30, 20, 2);
  cyanLight.position.set(-3.5, -1.5, 2.5);
  const cursorLight = new THREE.PointLight(0xffffff, 35, 14, 2);
  cursorLight.position.set(0, 0, 4);
  scene.add(violetLight, cyanLight, cursorLight);

  // ---- Network group (tilted by cursor, spun by drag and time).
  const rig = new THREE.Group(); // receives cursor tilt
  const network = new THREE.Group(); // receives spin
  rig.add(network);
  scene.add(rig);

  // Glass core
  const coreGeometry = new THREE.IcosahedronGeometry(1, 0);
  const coreMaterial = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#b9a3ff'),
    metalness: 0.05,
    roughness: 0.05,
    transmission: 1,
    thickness: 1.6,
    attenuationColor: new THREE.Color('#7c3aed'),
    attenuationDistance: 2.2,
    ior: 1.45,
    iridescence: 1,
    iridescenceIOR: 1.3,
    clearcoat: 1,
    clearcoatRoughness: 0.05,
    envMapIntensity: 1.4,
    flatShading: true,
    side: THREE.DoubleSide,
  });
  // The core is built from its 20 separate facets so it can unfold on scroll.
  const core = new THREE.Group();
  const edgeMaterial = new THREE.LineBasicMaterial({ color: VIOLET, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending });
  const facets = [];
  const corePositions = coreGeometry.toNonIndexed().attributes.position;
  for (let f = 0; f < corePositions.count; f += 3) {
    const a = new THREE.Vector3().fromBufferAttribute(corePositions, f);
    const b = new THREE.Vector3().fromBufferAttribute(corePositions, f + 1);
    const c = new THREE.Vector3().fromBufferAttribute(corePositions, f + 2);
    const centre = a.clone().add(b).add(c).divideScalar(3);
    const local = [a, b, c].map((v) => v.clone().sub(centre));
    const geometry = new THREE.BufferGeometry().setFromPoints(local);
    geometry.computeVertexNormals();
    const facet = new THREE.Mesh(geometry, coreMaterial);
    const outline = new THREE.LineSegments(
      new THREE.BufferGeometry().setFromPoints([local[0], local[1], local[1], local[2], local[2], local[0]]),
      edgeMaterial,
    );
    facet.add(outline);
    const index = f / 3;
    facets.push({
      mesh: facet,
      home: centre,
      direction: centre.clone().normalize(),
      distance: 0.75 + (Math.sin(index * 91.7) * 0.5 + 0.5) * 0.9,
      axis: new THREE.Vector3(Math.sin(index * 1.7), Math.cos(index * 2.3), Math.sin(index * 3.1)).normalize(),
      turn: (Math.sin(index * 12.3) * 0.5 + 0.5) * 2.4 + 0.6,
    });
    facet.position.copy(centre);
    core.add(facet);
  }
  const heart = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.34, 3),
    new THREE.MeshBasicMaterial({ color: CYAN, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false }),
  );
  const sprite = glowTexture();
  const halo = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: sprite, color: VIOLET, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }),
  );
  halo.scale.setScalar(4.2);
  // A cyan bloom that brightens as the core opens, so the inner light reads as light, not a solid ball.
  const bloom = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: sprite, color: CYAN, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }),
  );
  bloom.scale.setScalar(1.6);
  network.add(halo, bloom, heart, core);

  // Orbit rings
  const rings = [1.75, 2.35, 2.9].map((radius, i) => {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(radius, 0.006, 8, 220),
      new THREE.MeshBasicMaterial({ color: i % 2 ? CYAN : VIOLET, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    ring.rotation.set(Math.PI / 2 + (i - 1) * 0.45, i * 0.6, 0);
    network.add(ring);
    return ring;
  });

  // Supplier nodes
  const nodePositions = fibonacciSphere(NODE_COUNT, 2.2, 0.9);
  const nodeMesh = new THREE.InstancedMesh(
    new THREE.IcosahedronGeometry(0.055, 2),
    new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }),
    NODE_COUNT,
  );
  const matrix = new THREE.Matrix4();
  nodePositions.forEach((p, i) => {
    const s = 0.8 + ((i * 7) % 5) * 0.12;
    matrix.compose(p, new THREE.Quaternion(), new THREE.Vector3(s, s, s));
    nodeMesh.setMatrixAt(i, matrix);
    nodeMesh.setColorAt(i, (i % 3 === 0 ? VIOLET : CYAN).clone().multiplyScalar(1.6));
  });
  // Nodes, links and pulses live in their own group so the network can expand as the core unfolds.
  const web = new THREE.Group();
  network.add(web);
  web.add(nodeMesh);

  const nodeGlow = new THREE.Points(
    new THREE.BufferGeometry().setFromPoints(nodePositions),
    new THREE.PointsMaterial({ map: sprite, color: CYAN, size: 0.32, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false }),
  );
  web.add(nodeGlow);

  // Links: every node to the core surface, and to its two nearest neighbours.
  const segments = [];
  nodePositions.forEach((p, i) => {
    if (i % 2 === 0) segments.push([p.clone().setLength(1.02), p]);
    nodePositions
      .map((q, j) => ({ j, d: p.distanceToSquared(q) }))
      .filter(({ j }) => j > i)
      .sort((a, b) => a.d - b.d)
      .slice(0, 2)
      .forEach(({ j }) => segments.push([p, nodePositions[j]]));
  });
  const linkPositions = new Float32Array(segments.length * 6);
  const linkColors = new Float32Array(segments.length * 6);
  segments.forEach(([a, b], i) => {
    linkPositions.set([a.x, a.y, a.z, b.x, b.y, b.z], i * 6);
    const c1 = i % 2 ? VIOLET : CYAN;
    linkColors.set([c1.r, c1.g, c1.b, CYAN.r * 0.6, CYAN.g * 0.6, CYAN.b * 0.6], i * 6);
  });
  const linkGeometry = new THREE.BufferGeometry();
  linkGeometry.setAttribute('position', new THREE.BufferAttribute(linkPositions, 3));
  linkGeometry.setAttribute('color', new THREE.BufferAttribute(linkColors, 3));
  const links = new THREE.LineSegments(
    linkGeometry,
    new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.32, blending: THREE.AdditiveBlending, depthWrite: false }),
  );
  web.add(links);

  // Data pulses travelling along the links
  const pulses = Array.from({ length: PULSE_COUNT }, (_, i) => ({
    seg: (i * 7) % segments.length,
    t: (i * 0.137) % 1,
    speed: 0.18 + ((i * 31) % 10) * 0.025,
  }));
  const pulsePositions = new Float32Array(PULSE_COUNT * 3);
  const pulseGeometry = new THREE.BufferGeometry();
  pulseGeometry.setAttribute('position', new THREE.BufferAttribute(pulsePositions, 3));
  const pulsePoints = new THREE.Points(
    pulseGeometry,
    new THREE.PointsMaterial({ map: sprite, color: 0xffffff, size: 0.16, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false }),
  );
  web.add(pulsePoints);

  // ---- Particle field
  const particleCount = window.innerWidth > 1400 ? 2600 : 1800;
  const pPositions = new Float32Array(particleCount * 3);
  const pColors = new Float32Array(particleCount * 3);
  const pScales = new Float32Array(particleCount);
  for (let i = 0; i < particleCount; i++) {
    const r = 4 + Math.random() * 16;
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    pPositions.set([r * Math.sin(phi) * Math.cos(theta), (r * Math.cos(phi)) * 0.6, r * Math.sin(phi) * Math.sin(theta) - 4], i * 3);
    const c = VIOLET.clone().lerp(CYAN, Math.random());
    pColors.set([c.r, c.g, c.b], i * 3);
    pScales[i] = 0.4 + Math.random() * 1.6;
  }
  const particleGeometry = new THREE.BufferGeometry();
  particleGeometry.setAttribute('position', new THREE.BufferAttribute(pPositions, 3));
  particleGeometry.setAttribute('aColor', new THREE.BufferAttribute(pColors, 3));
  particleGeometry.setAttribute('aScale', new THREE.BufferAttribute(pScales, 1));
  const particleMaterial = new THREE.ShaderMaterial({
    vertexShader: particleVertex,
    fragmentShader: particleFragment,
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: pixelRatio },
      uSize: { value: 42 },
      uOpacity: { value: 1 },
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const particles = new THREE.Points(particleGeometry, particleMaterial);
  scene.add(particles);

  // ---- Scroll-driven camera state (scrubbed by GSAP, one trigger per section)
  //  hero:     the camera flies in and orbits around the network
  //  features: it pulls back and the scene dims behind the cards
  //  chat:     it recedes further so the conversation stays the focus
  const view = { distance: 8.4, orbit: -0.2, height: 0.4, shift: 0.22, scale: 1, particles: 1, fade: 1, explode: 0 };
  const heroEl = hero;
  const steps = [
    {
      trigger: heroEl,
      start: 'top top',
      end: 'bottom top',
      from: { distance: 8.4, orbit: -0.2, height: 0.4, shift: 0.22, scale: 1, particles: 1, fade: 1, explode: 0 },
      to: { distance: 6.4, orbit: 0.95, height: -0.15, shift: 0.3, scale: 1.05, particles: 1, fade: 0.85, explode: 1 },
    },
    {
      trigger: document.querySelector('#features'),
      start: 'top 65%',
      end: 'top 5%',
      from: { distance: 6.4, orbit: 0.95, height: -0.15, shift: 0.3, scale: 1.05, particles: 1, fade: 0.85, explode: 1 },
      to: { distance: 10.5, orbit: 1.9, height: 0.9, shift: 0.18, scale: 0.9, particles: 0.75, fade: 0.42, explode: 0.55 },
    },
    {
      trigger: document.querySelector('#chat'),
      start: 'top bottom',
      end: 'top 25%',
      from: { distance: 10.5, orbit: 1.9, height: 0.9, shift: 0.18, scale: 0.9, particles: 0.75, fade: 0.42, explode: 0.55 },
      to: { distance: 12.5, orbit: 2.7, height: 0.4, shift: -0.05, scale: 0.85, particles: 0.55, fade: 0.3, explode: 0 },
    },
  ].filter((step) => step.trigger);
  const tweens = steps.map((step) =>
    gsap.fromTo(view, { ...step.from }, {
      ...step.to,
      ease: 'none',
      immediateRender: false,
      scrollTrigger: { trigger: step.trigger, start: step.start, end: step.end, scrub: 1.1, invalidateOnRefresh: true },
    }),
  );
  let intro = 0;

  // ---- Pointer: spring-damped tilt and moving light
  const pointer = { x: 0, y: 0 };
  const tilt = { x: 0, y: 0, vx: 0, vy: 0 };
  const light = { x: 0, y: 0 };
  const onPointerMove = (event) => {
    pointer.x = (event.clientX / window.innerWidth) * 2 - 1;
    pointer.y = (event.clientY / window.innerHeight) * 2 - 1;
  };
  window.addEventListener('pointermove', onPointerMove, { passive: true });

  // ---- Drag to spin (on the hero only, so page scrolling and clicks still work)
  const spin = { angle: 0, velocity: 0.0018, dragging: false, lastX: 0 };
  const onDown = (event) => {
    if (event.target.closest('a, button, input, textarea, label')) return;
    spin.dragging = true;
    spin.lastX = event.clientX;
    heroEl?.classList.add('is-dragging');
  };
  const onMove = (event) => {
    if (!spin.dragging) return;
    const dx = event.clientX - spin.lastX;
    spin.lastX = event.clientX;
    spin.velocity = dx * 0.0009;
    spin.angle += dx * 0.006;
  };
  const onUp = () => {
    spin.dragging = false;
    heroEl?.classList.remove('is-dragging');
  };
  heroEl?.addEventListener('pointerdown', onDown);
  window.addEventListener('pointermove', onMove, { passive: true });
  window.addEventListener('pointerup', onUp);

  // ---- Size
  let width = 0;
  let height = 0;
  const resize = () => {
    width = window.innerWidth;
    height = window.innerHeight;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  };
  resize();
  window.addEventListener('resize', resize);

  // ---- Loop (paused while the tab is hidden; lowers resolution if frames are slow)
  const clock = new THREE.Clock();
  let frameId = 0;
  let firstFrame = true;
  let slowFrames = 0;
  const tmp = new THREE.Vector3();

  const render = () => {
    frameId = requestAnimationFrame(render);
    const delta = Math.min(clock.getDelta(), 0.05);
    const time = clock.elapsedTime;

    if (delta > 0.034) slowFrames++;
    else slowFrames = Math.max(0, slowFrames - 1);
    if (slowFrames > 90 && pixelRatio > 1) {
      pixelRatio = 1;
      renderer.setPixelRatio(1);
      particleMaterial.uniforms.uPixelRatio.value = 1;
      resize();
      slowFrames = 0;
    }

    // Spring towards the pointer (stiffness / damping)
    const k = 7;
    const damping = 0.82;
    tilt.vx += (pointer.y * 0.32 - tilt.x) * k * delta;
    tilt.vy += (pointer.x * 0.45 - tilt.y) * k * delta;
    tilt.vx *= damping;
    tilt.vy *= damping;
    tilt.x += tilt.vx;
    tilt.y += tilt.vy;
    rig.rotation.x = tilt.x;
    rig.rotation.y = tilt.y;

    light.x += (pointer.x * 5 - light.x) * 0.08;
    light.y += (-pointer.y * 3.5 - light.y) * 0.08;
    cursorLight.position.set(light.x, light.y, 3.6);

    if (!spin.dragging) {
      spin.velocity += (0.0018 - spin.velocity) * 0.02;
      spin.angle += spin.velocity * 60 * delta;
    }
    network.rotation.y = spin.angle;
    core.rotation.x = time * 0.12;
    core.rotation.z = time * 0.08;
    // Unfold: each facet slides out along its normal and turns; eased so it starts gently.
    const e = view.explode;
    const unfold = e * e * (3 - 2 * e);
    for (const facet of facets) {
      facet.mesh.position.copy(facet.home).addScaledVector(facet.direction, unfold * facet.distance);
      facet.mesh.quaternion.setFromAxisAngle(facet.axis, unfold * facet.turn + Math.sin(time * 0.6 + facet.turn) * 0.08 * unfold);
    }
    web.scale.setScalar(1 + unfold * 0.35);
    heart.scale.setScalar((1 + Math.sin(time * 2.2) * 0.08) * (1 - unfold * 0.55));
    heart.material.opacity = 0.95 - unfold * 0.8;
    bloom.material.opacity = unfold * (0.75 + Math.sin(time * 2.2) * 0.1);
    bloom.scale.setScalar(1.6 + unfold * 2.2);
    halo.material.opacity = (0.45 + Math.sin(time * 1.6) * 0.1) * (1 + unfold * 0.6);
    rings.forEach((ring, i) => {
      ring.rotation.z += delta * (0.08 + i * 0.05) * (i % 2 ? -1 : 1);
    });

    pulses.forEach((pulse, i) => {
      pulse.t += pulse.speed * delta;
      if (pulse.t > 1) {
        pulse.t = 0;
        pulse.seg = (pulse.seg + 5 + i) % segments.length;
      }
      const [a, b] = segments[pulse.seg];
      tmp.copy(a).lerp(b, pulse.t);
      pulsePositions[i * 3] = tmp.x;
      pulsePositions[i * 3 + 1] = tmp.y;
      pulsePositions[i * 3 + 2] = tmp.z;
    });
    pulseGeometry.attributes.position.needsUpdate = true;

    particleMaterial.uniforms.uTime.value = time;
    particleMaterial.uniforms.uOpacity.value = view.particles;
    particles.rotation.y = time * 0.012;

    // Camera orbits the network; setViewOffset slides the composition sideways.
    rig.scale.setScalar(view.scale);
    camera.position.set(Math.sin(view.orbit) * view.distance, view.height, Math.cos(view.orbit) * view.distance);
    camera.lookAt(0, 0, 0);
    const shift = width < 1000 ? view.shift * 0.4 : view.shift;
    camera.setViewOffset(width, height, -shift * width, 0, width, height);

    intro = Math.min(1, intro + delta / 1.4);
    canvas.style.opacity = String(view.fade * (1 - Math.pow(1 - intro, 3)));

    renderer.render(scene, camera);
    if (firstFrame) {
      firstFrame = false;
      onFirstFrame?.();
    }
  };

  const onVisibility = () => {
    if (document.hidden) {
      cancelAnimationFrame(frameId);
    } else {
      clock.getDelta();
      frameId = requestAnimationFrame(render);
    }
  };
  document.addEventListener('visibilitychange', onVisibility);
  frameId = requestAnimationFrame(render);

  return () => {
    cancelAnimationFrame(frameId);
    tweens.forEach((tween) => {
      tween.scrollTrigger?.kill();
      tween.kill();
    });
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    window.removeEventListener('resize', resize);
    heroEl?.removeEventListener('pointerdown', onDown);
    document.removeEventListener('visibilitychange', onVisibility);
    scene.traverse((object) => {
      object.geometry?.dispose();
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      materials.forEach((m) => m?.dispose());
    });
    sprite.dispose();
    envTexture.dispose();
    pmrem.dispose();
    renderer.dispose();
  };
}

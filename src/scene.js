import * as THREE from 'three';

const BG = 0x070b14;
const ACCENT = 0x18bc9c;
const HOT = 0xff4d8d;
const FRAME_W = 4;
const FRAME_H = 2.25;
const FRAME_Y = 2.1;
const FRAME_X = 3.4;
const FRAME_ROT = 0.45;
const CORRIDOR_START = -16;
const SPACING = 10;
const FOG = 0.034;

/**
 * Builds the 3D scene. The page drives it with `goTo(from, to, t)` (scroll position between two
 * named camera keyframes) and `setActive(i)` (the project card currently in view).
 */
export function createScene(canvas, { projects, mobile, reducedMotion, onSelect }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !mobile, powerPreference: 'high-performance' });
  let dprCap = mobile ? 1.5 : 2;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, dprCap));

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(BG);
  scene.fog = new THREE.FogExp2(BG, FOG);
  let wantFog = FOG;

  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 220);
  const lastProjectZ = CORRIDOR_START - (projects.length - 1) * SPACING;
  const portalZ = lastProjectZ - 22;

  // ---------- environment ----------
  const floorLen = Math.abs(portalZ) + 60;
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(90, floorLen),
    new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color(ACCENT) },
        uBg: { value: new THREE.Color(BG) },
        uDensity: { value: scene.fog.density },
      },
      vertexShader: /* glsl */ `
        varying vec3 vWorld; varying float vDepth;
        void main() {
          vec4 w = modelMatrix * vec4(position, 1.0);
          vWorld = w.xyz;
          vec4 mv = viewMatrix * w;
          vDepth = -mv.z;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor; uniform vec3 uBg; uniform float uDensity;
        varying vec3 vWorld; varying float vDepth;
        float grid(vec2 p, float s) {
          vec2 q = p / s;
          vec2 g = abs(fract(q - 0.5) - 0.5) / fwidth(q);
          return 1.0 - min(min(g.x, g.y), 1.0);
        }
        void main() {
          float g = grid(vWorld.xz, 1.0) * 0.18 + grid(vWorld.xz, 5.0) * 0.45;
          float path = exp(-abs(vWorld.x) * 0.9) * 0.22;
          vec3 col = uBg + uColor * (g * 0.55 + path * 0.25);
          float fog = 1.0 - exp(-pow(uDensity * vDepth, 2.0));
          gl_FragColor = vec4(mix(col, uBg, fog), 1.0);
          #include <colorspace_fragment>
        }`,
    }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.z = -floorLen / 2 + 30;
  scene.add(floor);

  const dotTex = makeRadialTexture('rgba(255,255,255,1)', 'rgba(255,255,255,0)');
  const particleCount = mobile ? 700 : 2200;
  const pPos = new Float32Array(particleCount * 3);
  for (let i = 0; i < particleCount; i++) {
    pPos[i * 3] = (Math.random() - 0.5) * 50;
    pPos[i * 3 + 1] = Math.random() * 16 + 0.2;
    pPos[i * 3 + 2] = 20 - Math.random() * (Math.abs(portalZ) + 30);
  }
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
  const particles = new THREE.Points(pGeo, new THREE.PointsMaterial({
    size: 0.09, map: dotTex, color: 0x7fe9d3, transparent: true, opacity: 0.75,
    depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  scene.add(particles);

  scene.add(new THREE.HemisphereLight(0x3a5a7a, 0x05070c, 1.2));

  // ---------- hero core ----------
  const core = new THREE.Group();
  core.position.set(0, 1.9, 0);
  scene.add(core);
  const shell = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(1.5, 1)),
    new THREE.LineBasicMaterial({ color: ACCENT, transparent: true, opacity: 0.85 }),
  );
  const inner = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.95, 0),
    new THREE.MeshStandardMaterial({ color: 0x13233a, metalness: 0.7, roughness: 0.25, flatShading: true, emissive: 0x05322a }),
  );
  const ring1 = new THREE.Mesh(new THREE.TorusGeometry(2.3, 0.012, 6, 160), new THREE.MeshBasicMaterial({ color: HOT }));
  ring1.rotation.set(1.15, 0.2, 0);
  const ring2 = new THREE.Mesh(new THREE.TorusGeometry(2.75, 0.008, 6, 160), new THREE.MeshBasicMaterial({ color: ACCENT, transparent: true, opacity: 0.6 }));
  ring2.rotation.set(1.6, -0.5, 0);
  const orbiters = new THREE.Group();
  for (let i = 0; i < 5; i++) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.12), new THREE.MeshBasicMaterial({ color: i % 2 ? ACCENT : HOT }));
    m.userData.phase = (i / 5) * Math.PI * 2;
    orbiters.add(m);
  }
  core.add(shell, inner, ring1, ring2, orbiters);
  const keyLight = new THREE.PointLight(ACCENT, 40, 20);
  keyLight.position.set(3, 3, 3);
  const rimLight = new THREE.PointLight(HOT, 25, 20);
  rimLight.position.set(-3, -1, 2);
  core.add(keyLight, rimLight);

  const glowTex = makeRadialTexture('rgba(24,188,156,0.55)', 'rgba(24,188,156,0)');
  const pad = new THREE.Mesh(new THREE.PlaneGeometry(7, 7), new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  pad.rotation.x = -Math.PI / 2;
  pad.position.set(0, 0.01, 0);
  scene.add(pad);

  // ---------- project frames ----------
  const loader = new THREE.TextureLoader();
  const texCache = new Map();
  const loadTex = (file) => {
    if (!texCache.has(file)) {
      const tex = loader.load(`/img/${file}`, () => { tex.userData.ready = true; });
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
      texCache.set(file, tex);
    }
    return texCache.get(file);
  };

  const frameGeo = new THREE.PlaneGeometry(FRAME_W, FRAME_H);
  const bezelGeo = new THREE.PlaneGeometry(FRAME_W + 0.18, FRAME_H + 0.18);
  const outlineGeo = new THREE.EdgesGeometry(bezelGeo);
  const frames = projects.map((p, i) => {
    const side = i % 2 === 0 ? 1 : -1;
    const g = new THREE.Group();
    g.position.set(side * FRAME_X, FRAME_Y, CORRIDOR_START - i * SPACING);
    g.rotation.y = -side * FRAME_ROT;

    const screen = new THREE.Mesh(frameGeo, new THREE.MeshBasicMaterial({ color: 0x1a2433 }));
    const overlay = new THREE.Mesh(frameGeo, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }));
    overlay.position.z = 0.003;
    const bezel = new THREE.Mesh(bezelGeo, new THREE.MeshBasicMaterial({ color: 0x0b1424, side: THREE.DoubleSide }));
    bezel.position.z = -0.01;
    const outline = new THREE.LineSegments(outlineGeo, new THREE.LineBasicMaterial({ color: ACCENT, transparent: true, opacity: 0.35 }));
    outline.position.z = -0.005;
    g.add(bezel, outline, screen, overlay);

    const beam = new THREE.Mesh(
      new THREE.PlaneGeometry(0.04, FRAME_Y - FRAME_H / 2),
      new THREE.MeshBasicMaterial({ color: ACCENT, transparent: true, opacity: 0.5, depthWrite: false }),
    );
    beam.position.set(0, -(FRAME_Y - FRAME_H / 2) / 2 - FRAME_H / 2, -0.02);
    g.add(beam);

    const label = new THREE.Mesh(
      new THREE.PlaneGeometry(3.2, 1.0),
      new THREE.MeshBasicMaterial({ map: makeLabelTexture(p.year, String(i + 1).padStart(2, '0')), transparent: true, depthWrite: false, opacity: 0.8 }),
    );
    label.rotation.x = -Math.PI / 2;
    label.position.set(0, -FRAME_Y + 0.08, 1.4);
    g.add(label);

    const base = new THREE.Mesh(new THREE.PlaneGeometry(3, 3), new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.6 }));
    base.rotation.x = -Math.PI / 2;
    base.position.set(0, -FRAME_Y + 0.07, 0.1);
    g.add(base);

    screen.userData.index = i;
    scene.add(g);
    return { group: g, screen, overlay, outline, side, project: p, imgIndex: 0, loaded: false, hover: 0, focus: 0, nextSwap: 0 };
  });

  const ensureLoaded = (i) => {
    const f = frames[i];
    if (!f || f.loaded) return;
    f.loaded = true;
    const tex = loadTex(f.project.images[0]);
    f.screen.material.map = tex;
    f.screen.material.color.set(0xffffff);
    f.screen.material.needsUpdate = true;
  };

  // ---------- end portal ----------
  const portal = new THREE.Group();
  portal.position.set(0, 2.6, portalZ);
  const pRing = new THREE.Mesh(new THREE.TorusGeometry(3, 0.05, 8, 200), new THREE.MeshBasicMaterial({ color: ACCENT }));
  const pRing2 = new THREE.Mesh(new THREE.TorusGeometry(3.4, 0.015, 6, 200), new THREE.MeshBasicMaterial({ color: HOT }));
  const pDisc = new THREE.Mesh(new THREE.CircleGeometry(3, 64), new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  portal.add(pRing, pRing2, pDisc);
  scene.add(portal);

  // ---------- camera keyframes ----------
  const keyframes = {};
  let fitDist = 5;
  const v = (x, y, z) => new THREE.Vector3(x, y, z);
  function buildKeyframes(aspect, isNarrow) {
    camera.fov = isNarrow ? 64 : 50;
    const tanHalf = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const visibleH = 2 * tanHalf;
    const widthShare = isNarrow ? 0.9 : 0.46;
    const heightShare = isNarrow ? 0.42 : 0.62;
    fitDist = Math.max(FRAME_W / (widthShare * visibleH * aspect), FRAME_H / (heightShare * visibleH));

    keyframes.hero = { pos: v(0, 1.9, isNarrow ? 9.5 : 7.2), target: v(0, 1.75, 0) };
    keyframes.about = { pos: v(5.2, 3.4, 4.2), target: v(0, 1.7, 0) };
    keyframes.experience = { pos: v(-3.2, 5.5, 5), target: v(0, 1.2, -10) };
    keyframes.work = { pos: v(0, 2.6, -3), target: v(0, 2, CORRIDOR_START - 2) };
    frames.forEach((f, i) => {
      const fp = f.group.position;
      const ry = f.group.rotation.y;
      const n = v(Math.sin(ry), 0, Math.cos(ry));
      keyframes[`p${i}`] = { pos: fp.clone().addScaledVector(n, fitDist).add(v(0, 0.15, 0)), target: fp.clone() };
    });
    const midZ = (CORRIDOR_START + lastProjectZ) / 2;
    keyframes.skills = { pos: v(isNarrow ? 9 : 13, isNarrow ? 16 : 11, midZ + 26), target: v(0, 0, midZ - 4), fog: 0.016 };
    keyframes.contact = { pos: v(0, 2.4, portalZ + (isNarrow ? 13 : 10)), target: v(0, 2.5, portalZ) };
  }

  // ---------- state ----------
  const camPos = v(0, 1.9, 12);
  const camTarget = v(0, 1.75, 0);
  const wantPos = camPos.clone();
  const wantTarget = camTarget.clone();
  let active = -1;
  let hovered = -1;
  const pointer = new THREE.Vector2(0, 0);
  const pointerPx = { x: 0, y: 0, inside: false };
  const raycaster = new THREE.Raycaster();
  const screens = frames.map((f) => f.screen);
  let viewW = 1, viewH = 1, offX = 0, offY = 0;

  function resize() {
    viewW = window.innerWidth;
    viewH = window.innerHeight;
    const narrow = viewW <= 760;
    renderer.setSize(viewW, viewH, false);
    camera.aspect = viewW / viewH;
    buildKeyframes(camera.aspect, narrow);
    // Shift the projection so the subject sits beside (desktop) or above (mobile) the text panels.
    offX = narrow ? 0 : -0.2 * viewW;
    offY = narrow ? 0.17 * viewH : 0;
    camera.setViewOffset(viewW, viewH, offX, offY, viewW, viewH);
    camera.updateProjectionMatrix();
  }

  const ease = (t) => t * t * (3 - 2 * t);
  function goTo(from, to, t) {
    const a = keyframes[from];
    const b = keyframes[to] || a;
    if (!a) return;
    const e = ease(THREE.MathUtils.clamp(t, 0, 1));
    wantPos.lerpVectors(a.pos, b.pos, e);
    wantTarget.lerpVectors(a.target, b.target, e);
    wantFog = THREE.MathUtils.lerp(a.fog ?? FOG, b.fog ?? FOG, e);
    // Lift the camera a little mid-transition between neighbouring frames so it sweeps rather than slides.
    if (from[0] === 'p' && to[0] === 'p') wantPos.y += Math.sin(e * Math.PI) * 0.6;
  }

  function setActive(i) {
    if (i === active) return;
    active = i;
    for (let k = i - 1; k <= i + 2; k++) ensureLoaded(k);
    if (i >= 0) frames[i].nextSwap = performance.now() + 3500;
  }

  function onPointerMove(e) {
    pointerPx.x = e.clientX; pointerPx.y = e.clientY; pointerPx.inside = true;
    // The projection matrix already includes the view offset, so plain canvas NDC is correct.
    pointer.x = (e.clientX / viewW) * 2 - 1;
    pointer.y = -(e.clientY / viewH) * 2 + 1;
  }
  function pick() {
    raycaster.setFromCamera(pointer, camera);
    const hit = raycaster.intersectObjects(screens, false)[0];
    return hit && hit.distance < 25 ? hit.object.userData.index : -1;
  }
  function onClick(e) {
    if (e.target.closest('a, button, .panel, dialog, .nav')) return;
    onPointerMove(e);
    const i = pick();
    if (i >= 0) onSelect(i);
  }
  window.addEventListener('pointermove', onPointerMove, { passive: true });
  window.addEventListener('click', onClick);

  // ---------- loop ----------
  const clock = new THREE.Clock();
  let frameCount = 0, slowAccum = 0, degraded = false;
  function swapImage(f, now) {
    const imgs = f.project.images;
    if (imgs.length < 2) return;
    f.imgIndex = (f.imgIndex + 1) % imgs.length;
    const tex = loadTex(imgs[f.imgIndex]);
    f.overlay.material.map = tex;
    f.overlay.material.needsUpdate = true;
    f.overlay.material.opacity = 0;
    f.fading = true;
    f.nextSwap = now + 4000;
  }

  const loop = () => {
    const dt = Math.min(clock.getDelta(), 0.1);
    const time = clock.elapsedTime;
    const now = performance.now();

    // Quality guard: if the first ~2s run slow, drop resolution and particles.
    if (!degraded && frameCount < 120) {
      frameCount++;
      if (frameCount > 20) slowAccum += dt;
      if (frameCount === 120 && slowAccum / 100 > 1 / 40) {
        degraded = true;
        dprCap = 1;
        renderer.setPixelRatio(1);
        pGeo.setDrawRange(0, Math.floor(particleCount / 3));
        resize();
      }
    }

    const k = 1 - Math.exp(-dt * (reducedMotion ? 12 : 4.5));
    camPos.lerp(wantPos, k);
    camTarget.lerp(wantTarget, k);
    camera.position.copy(camPos);
    if (!mobile && pointerPx.inside && !reducedMotion) {
      // Gentle parallax from the mouse.
      camera.position.x += ((pointerPx.x / viewW) - 0.5) * 0.35;
      camera.position.y -= ((pointerPx.y / viewH) - 0.5) * 0.2;
    }
    camera.lookAt(camTarget);
    scene.fog.density += (wantFog - scene.fog.density) * k;
    floor.material.uniforms.uDensity.value = scene.fog.density;

    if (!reducedMotion) {
      core.rotation.y += dt * 0.25;
      shell.rotation.x += dt * 0.1;
      inner.rotation.y -= dt * 0.4;
      ring1.rotation.z += dt * 0.3;
      ring2.rotation.z -= dt * 0.2;
      orbiters.children.forEach((m) => {
        const a = time * 0.8 + m.userData.phase;
        m.position.set(Math.cos(a) * 2.3, Math.sin(a * 1.3) * 0.6, Math.sin(a) * 2.3);
        m.rotation.x += dt; m.rotation.y += dt * 1.3;
      });
      particles.position.y = Math.sin(time * 0.2) * 0.3;
      particles.rotation.y = Math.sin(time * 0.05) * 0.02;
      pRing.rotation.z += dt * 0.2;
      pRing2.rotation.z -= dt * 0.35;
      pDisc.material.opacity = 0.7 + Math.sin(time * 1.5) * 0.2;
    }

    // Hover only on desktop, only when the pointer isn't over UI.
    if (!mobile && pointerPx.inside) {
      const el = document.elementFromPoint(pointerPx.x, pointerPx.y);
      const overUi = el && el.closest('a, button, .panel, dialog, .nav');
      hovered = overUi ? -1 : pick();
      canvas.ownerDocument.body.style.cursor = hovered >= 0 ? 'pointer' : '';
    }

    frames.forEach((f, i) => {
      const isActive = i === active;
      f.focus += ((isActive ? 1 : 0) - f.focus) * Math.min(1, dt * 5);
      f.hover += ((i === hovered ? 1 : 0) - f.hover) * Math.min(1, dt * 8);
      const s = 1 + f.focus * 0.04 + f.hover * 0.03;
      f.group.scale.setScalar(s);
      const dim = 0.45 + 0.55 * Math.max(f.focus, f.hover * 0.8);
      if (f.loaded) f.screen.material.color.setScalar(dim);
      f.overlay.material.color.setScalar(dim);
      f.outline.material.opacity = 0.25 + 0.65 * Math.max(f.focus, f.hover);
      if (!reducedMotion) f.group.position.y = FRAME_Y + Math.sin(time * 0.8 + i) * 0.05;

      if (isActive && !reducedMotion && f.nextSwap && now > f.nextSwap) swapImage(f, now);
      if (f.fading) {
        const m = f.overlay.material;
        if (m.map && m.map.userData.ready) m.opacity = Math.min(1, m.opacity + dt * 1.6);
        if (m.opacity >= 1) {
          f.fading = false;
          f.screen.material.map = m.map;
          f.screen.material.needsUpdate = true;
          m.opacity = 0;
        }
      }
    });

    renderer.render(scene, camera);
  };
  renderer.setAnimationLoop(loop);

  // Stop rendering entirely while the 2D view is shown.
  function setEnabled(on) {
    renderer.setAnimationLoop(on ? loop : null);
    if (on) { clock.getDelta(); resize(); }
    else document.body.style.cursor = '';
  }

  window.addEventListener('resize', resize);
  resize();
  camPos.copy(keyframes.hero.pos).add(v(0, 0.4, 4));
  ensureLoaded(0);
  ensureLoaded(1);
  // Fetch the remaining cover shots once the page is idle, so the overview shot isn't full of blank screens.
  const idle = window.requestIdleCallback || ((fn) => setTimeout(fn, 3000));
  idle(() => frames.forEach((_, i) => ensureLoaded(i)), { timeout: 6000 });

  return { goTo, setActive, setEnabled, keyframeNames: () => Object.keys(keyframes) };
}

function makeRadialTexture(inner, outer) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, inner);
  grad.addColorStop(1, outer);
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeLabelTexture(year, num) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 160;
  const g = c.getContext('2d');
  g.font = '700 120px ui-monospace, Consolas, monospace';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = 'rgba(24,188,156,0.85)';
  g.fillText(year, 256, 84);
  g.font = '700 30px ui-monospace, Consolas, monospace';
  g.fillStyle = 'rgba(255,77,141,0.9)';
  g.fillText(num, 470, 30);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

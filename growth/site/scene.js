import {
  AmbientLight, BoxGeometry, CanvasTexture, Color, DirectionalLight, DynamicDrawUsage, Euler, Group, HemisphereLight,
  InstancedMesh, LineBasicMaterial, LineSegments, BufferGeometry, Float32BufferAttribute, Matrix4, Mesh, MeshBasicMaterial,
  MeshLambertMaterial, PerspectiveCamera, PlaneGeometry, Quaternion, Scene, ShadowMaterial, SphereGeometry, SRGBColorSpace,
  Vector3, WebGLRenderer,
} from "three";

// 125 cartons make every formation: a network globe, loose cartons, three quotation stacks and one 5 x 5 x 5 order.
const COUNT = 125;
const SIZE = [0.5, 0.38, 0.44];
const RADIUS = 2.25;
const PULSES = 36;
const clamp = (n) => Math.min(1, Math.max(0, n));
const ease = (t) => t * t * t * (t * (t * 6 - 15) + 10);

function random(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function formations() {
  const next = random(7);
  const up = new Vector3(0, 1, 0);
  const globe = [], loose = [], stacks = [], order = [];
  const place = (list, p, q, s) => list.push({ p, q, s });
  const flat = () => new Quaternion();
  for (let i = 0; i < COUNT; i++) {
    const y = 1 - (2 * (i + 0.5)) / COUNT, r = Math.sqrt(1 - y * y), a = i * Math.PI * (3 - Math.sqrt(5));
    const normal = new Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
    place(globe, normal.clone().multiplyScalar(RADIUS), new Quaternion().setFromUnitVectors(up, normal), 0.55 + next() * 0.4);
    place(loose, new Vector3((next() - 0.44) * 9, (next() - 0.5) * 7, (next() - 0.6) * 6),
      new Quaternion().setFromEuler(new Euler(next() * 6, next() * 6, next() * 6)), 0.5 + next() * 0.6);
  }
  let index = 0;
  [[-1.95, 27], [0, 44], [1.95, 54]].forEach(([x, total]) => {
    for (let n = 0; n < total; n++, index++)
      place(stacks, new Vector3(x + ((n % 3) - 1) * (SIZE[0] + 0.03), -1.9 + SIZE[1] / 2 + Math.floor(n / 9) * (SIZE[1] + 0.02), ((Math.floor(n / 3) % 3) - 1) * (SIZE[2] + 0.03)), flat(), 1);
  });
  for (let i = 0; i < COUNT; i++)
    place(order, new Vector3(((i % 5) - 2) * (SIZE[0] + 0.03), -1.9 + SIZE[1] / 2 + Math.floor(i / 25) * (SIZE[1] + 0.02), ((Math.floor(i / 5) % 5) - 2) * (SIZE[2] + 0.03)), flat(), 1);
  // Story order. The page scroll moves through these.
  return [globe, loose, globe, stacks, order, globe];
}
function cardboard(top) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  const c = canvas.getContext("2d");
  c.fillStyle = "#f4f4f4";
  c.fillRect(0, 0, 256, 256);
  const next = random(top ? 3 : 5);
  for (let x = 0; x < 256; x += 4) {
    c.fillStyle = `rgba(0,0,0,${0.02 + next() * 0.05})`;
    c.fillRect(x, 0, 2, 256);
  }
  c.strokeStyle = "rgba(0,0,0,.35)";
  c.lineWidth = 5;
  c.strokeRect(0, 0, 256, 256);
  if (top) {
    c.fillStyle = "rgba(255,255,255,.75)";
    c.fillRect(0, 108, 256, 40);
    c.fillStyle = "rgba(0,0,0,.4)";
    c.fillRect(0, 127, 256, 2);
  } else {
    c.strokeStyle = c.fillStyle = "rgba(0,0,0,.55)";
    c.lineWidth = 7;
    for (const x of [176, 212]) {
      c.beginPath();
      c.moveTo(x, 222);
      c.lineTo(x, 176);
      c.moveTo(x - 12, 192);
      c.lineTo(x, 176);
      c.lineTo(x + 12, 192);
      c.stroke();
    }
    c.fillRect(162, 230, 64, 5);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

export function createScene(canvas, { still = false, light = false, onFail } = {}) {
  // Without a real graphics processor this throws, and the still picture stays.
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: !light, powerPreference: "high-performance", failIfMajorPerformanceCaveat: true });
  renderer.debug.checkShaderErrors = false;
  // Phones start without shadows. That removes one shader and one drawing pass.
  renderer.shadowMap.enabled = !light;
  const scene = new Scene();
  const camera = new PerspectiveCamera(34, 1, 0.1, 60);
  const group = new Group();
  scene.add(group);
  const sky = new HemisphereLight(0xffffff, 0x6d8a8c, 1.5);
  const ambient = new AmbientLight(0xffffff, 0.25);
  const sun = new DirectionalLight(0xfff1d6, 3);
  sun.position.set(-4, 7, 6);
  sun.castShadow = !light;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6, near: 1, far: 20 });
  sun.shadow.bias = -0.0008;
  sun.shadow.normalBias = 0.02;
  const rim = new DirectionalLight(0x4fd3c0, 1.4);
  rim.position.set(6, 1, -5);
  scene.add(sky, ambient, sun, rim);

  const textures = [cardboard(false), cardboard(true)];
  const side = new MeshLambertMaterial({ map: textures[0] });
  const lid = new MeshLambertMaterial({ map: textures[1] });
  const geometry = new BoxGeometry(...SIZE);
  const cartons = new InstancedMesh(geometry, [side, side, lid, lid, side, side], COUNT);
  cartons.instanceMatrix.setUsage(DynamicDrawUsage);
  cartons.castShadow = cartons.receiveShadow = true;
  cartons.frustumCulled = false;
  const next = random(11), tint = new Color();
  for (let i = 0; i < COUNT; i++) {
    const roll = next();
    // Kraft is goods, teal is software, yellow is services.
    cartons.setColorAt(i, roll < 0.12 ? tint.set("#0c8577") : roll < 0.2 ? tint.set("#f5b81c") : tint.set("#cf9d62").multiplyScalar(0.86 + next() * 0.28));
  }
  group.add(cartons);

  const shapes = formations(), globe = shapes[0], edges = [];
  for (let i = 0; i < COUNT; i++)
    globe
      .map((g, j) => [g.p.distanceTo(globe[i].p), j])
      .sort((a, b) => a[0] - b[0])
      .slice(1, 5)
      .forEach(([, j]) => i < j && edges.push([globe[i].p.clone().multiplyScalar(1.09), globe[j].p.clone().multiplyScalar(1.09)]));
  const lineGeometry = new BufferGeometry();
  lineGeometry.setAttribute("position", new Float32BufferAttribute(edges.flatMap(([a, b]) => [...a, ...b]), 3));
  const lineMaterial = new LineBasicMaterial({ transparent: true, opacity: 0, depthWrite: false });
  const lines = new LineSegments(lineGeometry, lineMaterial);
  const pulseGeometry = new SphereGeometry(0.035, 8, 8);
  const pulseMaterial = new MeshBasicMaterial({ color: "#f5b81c", transparent: true });
  const pulses = new InstancedMesh(pulseGeometry, pulseMaterial, PULSES);
  pulses.frustumCulled = false;
  group.add(lines, pulses);
  const floorGeometry = new PlaneGeometry(30, 30);
  const floorMaterial = new ShadowMaterial({ opacity: 0 });
  const floor = new Mesh(floorGeometry, floorMaterial);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -1.9;
  floor.receiveShadow = true;
  group.add(floor);

  const push = new Float32Array(COUNT);
  const pointer = { x: 0, y: 0, tx: 0, ty: 0, live: false };
  const position = new Vector3(), quaternion = new Quaternion(), scale = new Vector3(), matrix = new Matrix4();
  const origin = new Vector3(), ray = new Vector3(), toBox = new Vector3();
  let target = 0, stage = 0, spin = 0.6, intro = still ? 1 : 0, clock = 0, last = 0, frame = 0, active = true, tall = false;
  let slow = 0, frames = 0, tier = light ? 1 : 0, disposed = false, compiled = false;

  function resize() {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!w || !h) return;
    // At most about five million pixels, so very large windows stay smooth.
    renderer.setPixelRatio(Math.min(devicePixelRatio, [1.75, 1.25, 1, 0.75][tier], Math.sqrt(5e6 / (w * h))));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    tall = camera.aspect < 0.95;
    camera.updateProjectionMatrix();
    paint();
  }
  function paint() {
    if (!compiled || disposed) return;
    const base = Math.min(shapes.length - 2, Math.floor(stage)), part = stage - base;
    const from = shapes[base], to = shapes[base + 1];
    const settled = (n) => clamp(1 - Math.abs(stage - n) * 2.2);
    const network = Math.max(settled(0) * 0.6, settled(2), settled(5) * 0.8) * ease(clamp(intro * 2 - 1));
    const stacked = ease(clamp(1 - Math.abs(stage - 3.5) + 0.35));
    const nearest = -0.5 + Math.round((spin + 0.5) / (Math.PI * 2)) * Math.PI * 2;
    group.rotation.y = spin + (nearest - spin) * stacked;
    group.rotation.x = 0.16 * (1 - stacked);
    const wide = clamp((camera.aspect - 0.95) / 0.8);
    const across = 7.03 * camera.aspect;
    const fit = tall ? Math.min(0.72, across / (5.4 + stacked * 0.9)) : Math.min(1, across / 9.6);
    group.scale.setScalar(fit);
    group.position.set(tall ? 0 : 1.2 + wide * 1.45, tall ? 3.2 - 2.45 * fit - stacked * 0.2 : 0, 0);
    camera.position.set(pointer.x * 0.7, 0.5 + stacked * 1.5 - pointer.y * 0.45, 11.5);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld();
    group.updateMatrixWorld();
    origin.copy(camera.position);
    group.worldToLocal(origin);
    ray.set(pointer.x, -pointer.y, 0.5).unproject(camera);
    group.worldToLocal(ray).sub(origin).normalize();
    for (let i = 0; i < COUNT; i++) {
      const lag = (i * 37) % COUNT / COUNT;
      const t = ease(clamp(part * 1.45 - lag * 0.45));
      const a = from[i], b = to[i];
      position.lerpVectors(a.p, b.p, t);
      quaternion.slerpQuaternions(a.q, b.q, t);
      let size = a.s + (b.s - a.s) * t;
      if (intro < 1) {
        const enter = ease(clamp(intro * 1.5 - lag * 0.5));
        position.lerpVectors(shapes[1][i].p, position, enter);
        quaternion.slerpQuaternions(shapes[1][i].q, quaternion.clone(), enter);
        size *= 0.4 + enter * 0.6;
      }
      toBox.copy(position).sub(origin);
      const along = toBox.dot(ray), distance = Math.sqrt(Math.max(0, toBox.lengthSq() - along * along));
      const front = position.dot(origin) > 0 ? 1 : 0.3;
      const wish = pointer.live && !still ? clamp(1 - distance / 1.05) * front * (1 - stacked * 0.75) : 0;
      push[i] += (wish - push[i]) * 0.12;
      if (stacked > 0.5) position.y += push[i] * 0.25;
      else position.multiplyScalar(1 + push[i] * 0.24);
      scale.setScalar(size * (1 + push[i] * 0.18));
      cartons.setMatrixAt(i, matrix.compose(position, quaternion, scale));
    }
    cartons.instanceMatrix.needsUpdate = true;
    lineMaterial.opacity = network * 0.75;
    lines.visible = pulses.visible = network > 0.02;
    pulseMaterial.opacity = network;
    for (let i = 0; i < PULSES; i++) {
      const [a, b] = edges[(i * 13) % edges.length], t = (clock * (0.22 + (i % 5) * 0.05) + i * 0.37) % 1;
      pulses.setMatrixAt(i, matrix.makeTranslation(position.lerpVectors(a, b, t)));
    }
    pulses.instanceMatrix.needsUpdate = true;
    floorMaterial.opacity = stacked * 0.28;
    renderer.render(scene, camera);
  }
  function tick(now) {
    frame = 0;
    if (disposed || !active || document.hidden) return (last = 0);
    const raw = last ? now - last : 16, step = Math.min(raw, 50) / 1000;
    last = now;
    clock += step;
    intro = Math.min(1, intro + step / 1.7);
    stage += (target - stage) * (1 - Math.exp(-step * 7));
    pointer.x += (pointer.tx - pointer.x) * (1 - Math.exp(-step * 5));
    pointer.y += (pointer.ty - pointer.y) * (1 - Math.exp(-step * 5));
    if (Math.abs(stage - 3.5) > 1.34) spin += step * 0.11;
    paint();
    // Step quality down below about 40 frames per second. The last step draws only while something moves on purpose.
    slow += raw;
    frames++;
    if (frames === 24 || (frames > 2 && slow > 700)) {
      const average = slow / frames;
      if (average > 25 && tier < 3) {
        tier = average > 60 ? 3 : tier + 1;
        if (tier > 1) renderer.shadowMap.enabled = sun.castShadow = false;
        if (tier === 3) intro = 1;
        resize();
      }
      slow = frames = 0;
    }
    if (tier === 3 && intro === 1 && Math.abs(target - stage) < 0.002) return (last = 0);
    frame = requestAnimationFrame(tick);
  }
  const wake = () => {
    if (compiled && !still && active && !frame && !disposed) frame = requestAnimationFrame(tick);
  };
  const move = (event) => {
    if (event.pointerType === "touch") return;
    pointer.tx = (event.clientX / innerWidth) * 2 - 1;
    pointer.ty = (event.clientY / innerHeight) * 2 - 1;
    pointer.live = true;
  };
  const leave = () => {
    pointer.live = false;
    pointer.tx = pointer.ty = 0;
  };
  const lost = (event) => {
    event.preventDefault();
    onFail?.(true);
  };
  const restored = () => {
    onFail?.(false);
    paint();
  };
  const sizes = new ResizeObserver(resize);
  sizes.observe(canvas);
  addEventListener("pointermove", move, { passive: true });
  document.documentElement.addEventListener("pointerleave", leave);
  document.addEventListener("visibilitychange", wake);
  canvas.addEventListener("webglcontextlost", lost);
  canvas.addEventListener("webglcontextrestored", restored);
  resize();
  // Shaders compile off the main thread where the browser allows it. The still picture shows meanwhile.
  const ready = renderer.compileAsync(scene, camera).then(() => {
    compiled = true;
    paint();
    wake();
  });
  return {
    ready,
    setStage(value) {
      target = Math.min(shapes.length - 1.0001, Math.max(0, value));
      if (still) {
        stage = target;
        paint();
      } else wake();
    },
    setActive(value) {
      active = value;
      wake();
    },
    setTheme(dark) {
      lineMaterial.color.set(dark ? "#6fd6c7" : "#00685e");
      sky.intensity = dark ? 0.9 : 1.7;
      sun.intensity = dark ? 2.6 : 3;
      rim.intensity = dark ? 2.6 : 0.8;
      paint();
    },
    setStill(value) {
      still = value;
      if (still) {
        cancelAnimationFrame(frame);
        frame = 0;
        intro = 1;
        stage = target;
        paint();
      } else {
        last = 0;
        wake();
      }
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(frame);
      sizes.disconnect();
      removeEventListener("pointermove", move);
      document.documentElement.removeEventListener("pointerleave", leave);
      document.removeEventListener("visibilitychange", wake);
      canvas.removeEventListener("webglcontextlost", lost);
      canvas.removeEventListener("webglcontextrestored", restored);
      [geometry, lineGeometry, pulseGeometry, floorGeometry, side, lid, lineMaterial, pulseMaterial, floorMaterial, ...textures].forEach((x) => x.dispose());
      cartons.dispose();
      pulses.dispose();
      renderer.dispose();
    },
  };
}

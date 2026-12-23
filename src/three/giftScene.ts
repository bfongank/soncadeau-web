// Scène 3D de la page d'accueil : un cadeau aux couleurs du site.
// - dans la bannière, il flotte à l'emplacement prévu, suit le pointeur et se
//   fait tourner à la souris ;
// - quand on fait défiler la page, il vient se ranger en bas à gauche et
//   accompagne la lecture : son couvercle s'ouvre et il lance des confettis à
//   chaque nouvelle section ;
// - un clic (ou un appui) dessus le fait sauter, lancer des confettis, puis ouvre le jeu.
import * as THREE from 'three';

const PINK = 0xdb2777;
const PINK_DARK = 0xbe185d;
const PINK_LIGHT = 0xf9a8d4;
const INDIGO = 0x4f46e5;
const CONFETTI_COLORS = [PINK, 0xec4899, PINK_LIGHT, INDIGO, 0x818cf8, 0xffffff, 0xfbbf24];

const GIFT_HEIGHT = 3.3; // hauteur du cadeau, nœud compris, en unités de la scène
const DOCK_SIZE = 88; // hauteur à l'écran une fois rangé, en pixels
const CONFETTI = 160;
const HEARTS = 14;

export interface GiftSceneOptions {
  /** Zone de la bannière où le cadeau se tient tant qu'on n'a pas fait défiler. */
  anchor: HTMLElement;
  /** Éléments dont l'arrivée à l'écran déclenche une ouverture du cadeau. */
  sections: HTMLElement[];
  /** Appelé quand le visiteur clique (ou appuie) sur le cadeau. */
  onActivate?: () => void;
  /** Animation réduite (préférence du système) : pas de mouvement permanent. */
  reducedMotion: boolean;
}

const smooth = (t: number) => {
  const x = Math.min(1, Math.max(0, t));
  return x * x * (3 - 2 * x);
};

const buildGift = () => {
  const gift = new THREE.Group();
  const paper = new THREE.MeshStandardMaterial({ color: PINK, roughness: 0.42, metalness: 0.05 });
  const paperDark = new THREE.MeshStandardMaterial({ color: PINK_DARK, roughness: 0.42, metalness: 0.05 });
  const ribbon = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35, emissive: 0xffffff, emissiveIntensity: 0.18 });
  const inside = new THREE.MeshStandardMaterial({ color: 0x831843, roughness: 0.9, side: THREE.BackSide });

  // Boîte (ouverte sur le dessus : on voit l'intérieur quand le couvercle se lève)
  const body = new THREE.Group();
  const wall = (w: number, h: number, d: number, x: number, y: number, z: number) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), paper);
    mesh.position.set(x, y, z);
    body.add(mesh);
  };
  wall(2, 0.08, 2, 0, -0.76, 0);
  wall(2, 1.6, 0.08, 0, 0, 0.96);
  wall(2, 1.6, 0.08, 0, 0, -0.96);
  wall(0.08, 1.6, 2, 0.96, 0, 0);
  wall(0.08, 1.6, 2, -0.96, 0, 0);
  const lining = new THREE.Mesh(new THREE.BoxGeometry(1.84, 1.5, 1.84), inside);
  body.add(lining);
  const band = (w: number, d: number) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, 1.62, d), ribbon);
    body.add(mesh);
  };
  band(0.36, 2.03);
  band(2.03, 0.36);
  gift.add(body);

  // Couvercle, articulé sur l'arête arrière
  const hinge = new THREE.Group();
  hinge.position.set(0, 0.8, -1.08);
  const lid = new THREE.Group();
  lid.position.set(0, 0.2, 1.08);
  lid.add(new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.42, 2.2), paperDark));
  const lidBandA = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.44, 2.23), ribbon);
  const lidBandB = new THREE.Mesh(new THREE.BoxGeometry(2.23, 0.44, 0.36), ribbon);
  lid.add(lidBandA, lidBandB);

  // Nœud : quatre boucles en croix (lisible sous tous les angles) et un cœur de nœud
  const bow = new THREE.Group();
  bow.position.y = 0.2;
  const loop = new THREE.TorusGeometry(0.3, 0.1, 14, 32);
  for (let index = 0; index < 4; index += 1) {
    const arm = new THREE.Group();
    arm.rotation.y = (index * Math.PI) / 2 + Math.PI / 4;
    const mesh = new THREE.Mesh(loop, ribbon);
    mesh.scale.set(1.5, 0.85, 2.2);
    mesh.position.set(0.47, 0.24, 0);
    mesh.rotation.z = -0.45;
    arm.add(mesh);
    bow.add(arm);
  }
  const knot = new THREE.Mesh(new THREE.SphereGeometry(0.2, 20, 16), ribbon);
  knot.position.y = 0.14;
  bow.add(knot);
  lid.add(bow);
  hinge.add(lid);
  gift.add(hinge);

  // Lueur qui sort de la boîte quand elle s'ouvre
  const glow = new THREE.PointLight(0xffc4e1, 0, 6);
  glow.position.y = 0.3;
  gift.add(glow);

  return { gift, hinge, glow };
};

const heartGeometry = () => {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0.35);
  shape.bezierCurveTo(0, 0.6, -0.5, 0.6, -0.5, 0.25);
  shape.bezierCurveTo(-0.5, -0.05, -0.15, -0.25, 0, -0.45);
  shape.bezierCurveTo(0.15, -0.25, 0.5, -0.05, 0.5, 0.25);
  shape.bezierCurveTo(0.5, 0.6, 0, 0.6, 0, 0.35);
  return new THREE.ShapeGeometry(shape, 10);
};

interface Particle {
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  rotation: THREE.Euler;
  spin: THREE.Vector3;
  size: number;
  life: number;
  duration: number;
}

const newParticles = (count: number): Particle[] =>
  Array.from({ length: count }, () => ({
    position: new THREE.Vector3(),
    velocity: new THREE.Vector3(),
    rotation: new THREE.Euler(),
    spin: new THREE.Vector3(),
    size: 0,
    life: 0,
    duration: 1,
  }));

/**
 * Monte la scène dans `canvas` et renvoie la fonction qui la démonte.
 * Lève une erreur si WebGL n'est pas disponible.
 */
export const mountGiftScene = (canvas: HTMLCanvasElement, options: GiftSceneOptions): (() => void) => {
  const { anchor, sections, reducedMotion, onActivate } = options;
  let activateTimer = 0;
  // Le cadeau s'ouvre, lance ses confettis, puis passe la main (ouverture du jeu)
  const activate = () => {
    burst();
    window.clearTimeout(activateTimer);
    if (onActivate) activateTimer = window.setTimeout(onActivate, 650);
  };
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
  camera.position.set(0, 0, 14);

  scene.add(new THREE.HemisphereLight(0xffffff, 0xf9a8d4, 1.15));
  const sun = new THREE.DirectionalLight(0xffffff, 3);
  sun.position.set(5, 6, 7);
  scene.add(sun);
  const rim = new THREE.DirectionalLight(0x818cf8, 1.1);
  rim.position.set(-6, 2, -3);
  scene.add(rim);

  const { gift, hinge, glow } = buildGift();
  const holder = new THREE.Group(); // position et taille à l'écran
  const spinner = new THREE.Group(); // rotation et petits mouvements
  spinner.add(gift);
  holder.add(spinner);
  scene.add(holder);

  // Ombre douce sous le cadeau
  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = shadowCanvas.height = 128;
  const context = shadowCanvas.getContext('2d');
  if (context) {
    const gradient = context.createRadialGradient(64, 64, 4, 64, 64, 64);
    gradient.addColorStop(0, 'rgba(131, 24, 67, 0.35)');
    gradient.addColorStop(1, 'rgba(131, 24, 67, 0)');
    context.fillStyle = gradient;
    context.fillRect(0, 0, 128, 128);
  }
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(4.2, 4.2),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(shadowCanvas), transparent: true, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = -1.25;
  holder.add(shadow);

  // Confettis et cœurs
  const dummy = new THREE.Object3D();
  const confettiMesh = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(1, 0.6),
    new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }),
    CONFETTI,
  );
  const heartMesh = new THREE.InstancedMesh(
    heartGeometry(),
    new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }),
    HEARTS,
  );
  const color = new THREE.Color();
  for (let i = 0; i < CONFETTI; i += 1) confettiMesh.setColorAt(i, color.setHex(CONFETTI_COLORS[i % CONFETTI_COLORS.length]));
  for (let i = 0; i < HEARTS; i += 1) heartMesh.setColorAt(i, color.setHex(i % 3 === 0 ? PINK_LIGHT : PINK));
  confettiMesh.frustumCulled = false;
  heartMesh.frustumCulled = false;
  scene.add(confettiMesh, heartMesh);
  const confetti = newParticles(CONFETTI);
  const hearts = newParticles(HEARTS);

  // ---------- État ----------
  let width = 1;
  let height = 1;
  let unitsPerPixel = 0.01;
  const pointer = { x: 0, y: 0 };
  let spin = 0.6; // rotation propre du cadeau
  let spinVelocity = 0;
  let lidAngle = 0;
  let lidVelocity = 0;
  let lidKick = 0; // ouverture passagère après un lancer de confettis
  let hop = 0;
  let hopVelocity = 0;
  let dragging = false;
  let dragMoved = false;
  let lastDragX = 0;
  let hovering = false;
  let activeUntil = 0; // en animation réduite, on ne dessine que le temps d'une réaction
  let frame = 0;
  let running = true;
  let previous = performance.now();
  let docked = 0;
  const seen = new WeakSet<Element>();

  const resize = () => {
    width = window.innerWidth;
    height = window.innerHeight;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    unitsPerPixel = (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.position.z) / height;
    wake();
  };

  const burst = (strength = 1) => {
    const origin = holder.position.clone();
    const scale = holder.scale.x;
    origin.y += 0.6 * scale;
    const launch = (list: Particle[], amount: number, sizeBase: number) => {
      let launched = 0;
      for (const particle of list) {
        if (particle.life > 0 || launched >= amount) continue;
        launched += 1;
        const angle = Math.random() * Math.PI * 2;
        const spread = (0.6 + Math.random() * 1.6) * scale * strength;
        particle.position.copy(origin);
        particle.velocity.set(Math.cos(angle) * spread, (3.2 + Math.random() * 3.2) * scale * strength, Math.sin(angle) * spread * 0.6);
        particle.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
        particle.spin.set((Math.random() - 0.5) * 9, (Math.random() - 0.5) * 9, (Math.random() - 0.5) * 9);
        particle.size = sizeBase * (0.7 + Math.random() * 0.7) * scale;
        particle.duration = 1.5 + Math.random() * 1.1;
        particle.life = particle.duration;
      }
    };
    launch(confetti, Math.round(46 * strength), 0.16);
    launch(hearts, Math.round(4 * strength), 0.26);
    lidKick = 1;
    hopVelocity = 3.4;
    wake(3200);
  };

  const wake = (duration = 900) => {
    activeUntil = performance.now() + duration;
  };

  // ---------- Pointeur ----------
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const hitsGift = (event: PointerEvent | MouseEvent) => {
    ndc.set((event.clientX / width) * 2 - 1, -(event.clientY / height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    return raycaster.intersectObject(gift, true).length > 0;
  };

  const onPointerMove = (event: PointerEvent) => {
    pointer.x = (event.clientX / width) * 2 - 1;
    pointer.y = (event.clientY / height) * 2 - 1;
    if (dragging) {
      const delta = event.clientX - lastDragX;
      if (Math.abs(delta) > 2) dragMoved = true;
      spinVelocity = delta * 0.012 * 60;
      spin += delta * 0.012;
      lastDragX = event.clientX;
    } else if (event.pointerType === 'mouse') {
      const over = hitsGift(event);
      if (over !== hovering) {
        hovering = over;
        document.documentElement.style.cursor = over ? 'grab' : '';
      }
    }
    wake();
  };
  const onPointerDown = (event: PointerEvent) => {
    if (!hitsGift(event)) return;
    dragMoved = false;
    if (event.pointerType === 'mouse') {
      dragging = true;
      lastDragX = event.clientX;
      document.documentElement.style.cursor = 'grabbing';
      document.documentElement.style.userSelect = 'none';
      event.preventDefault();
    } else {
      activate();
    }
  };
  const onPointerUp = () => {
    if (!dragging) return;
    dragging = false;
    document.documentElement.style.userSelect = '';
    document.documentElement.style.cursor = hovering ? 'grab' : '';
    if (!dragMoved) activate();
  };

  // ---------- Défilement ----------
  const onScroll = () => wake();
  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting || seen.has(entry.target)) return;
        seen.add(entry.target);
        if (docked > 0.5) burst(0.75);
      });
    },
    { threshold: 0.25 },
  );
  sections.forEach((section) => observer.observe(section));

  // ---------- Boucle ----------
  const updateParticles = (list: Particle[], mesh: THREE.InstancedMesh, dt: number, gravity: number) => {
    let alive = false;
    list.forEach((particle, index) => {
      if (particle.life > 0) {
        alive = true;
        particle.life -= dt;
        particle.velocity.y -= gravity * dt * holder.scale.x * 2.2;
        particle.velocity.multiplyScalar(1 - 0.9 * dt);
        particle.position.addScaledVector(particle.velocity, dt);
        particle.rotation.x += particle.spin.x * dt;
        particle.rotation.y += particle.spin.y * dt;
        particle.rotation.z += particle.spin.z * dt;
        const fade = Math.min(1, particle.life / (particle.duration * 0.35));
        dummy.position.copy(particle.position);
        dummy.rotation.copy(particle.rotation);
        dummy.scale.setScalar(Math.max(0.0001, particle.size * fade));
      } else {
        dummy.position.set(0, -999, 0);
        dummy.scale.setScalar(0.0001);
      }
      dummy.updateMatrix();
      mesh.setMatrixAt(index, dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    return alive;
  };

  const tick = (now: number) => {
    if (!running) return;
    frame = requestAnimationFrame(tick);
    const dt = Math.min(0.05, (now - previous) / 1000);
    previous = now;
    if (reducedMotion && now > activeUntil) return;
    const time = now / 1000;

    // Place et taille : de la bannière vers le coin inférieur gauche
    const rect = anchor.getBoundingClientRect();
    const heroSize = Math.max(120, Math.min(rect.width, rect.height) * 0.92);
    docked = smooth((window.scrollY - rect.height * 0.12) / Math.max(1, rect.height * 0.75));
    const dockX = 16 + DOCK_SIZE * 0.5;
    const dockY = height - 22 - DOCK_SIZE * 0.5;
    const centerX = THREE.MathUtils.lerp(rect.left + rect.width / 2, dockX, docked);
    const centerY = THREE.MathUtils.lerp(rect.top + rect.height / 2, dockY, docked);
    const size = THREE.MathUtils.lerp(heroSize, DOCK_SIZE, docked);
    holder.position.set((centerX - width / 2) * unitsPerPixel, (height / 2 - centerY) * unitsPerPixel, 0);
    holder.scale.setScalar((size * unitsPerPixel) / GIFT_HEIGHT);

    // Rotation : inertie après un glisser, lente dérive sinon, plus le défilement
    if (!dragging) {
      spin += spinVelocity * dt;
      spinVelocity *= Math.pow(0.08, dt);
      if (!reducedMotion) spin += 0.25 * dt;
    }
    const float = reducedMotion ? 0 : Math.sin(time * 1.4) * 0.12;
    hopVelocity -= 14 * dt;
    hop = Math.max(0, hop + hopVelocity * dt);
    if (hop === 0 && hopVelocity < 0) hopVelocity = 0;
    spinner.position.y = float + hop;
    spinner.rotation.y = spin + window.scrollY * 0.0022 + pointer.x * 0.35 * (1 - docked);
    spinner.rotation.x = 0.34 + pointer.y * 0.16 * (1 - docked) + (reducedMotion ? 0 : Math.sin(time * 0.9) * 0.03);
    spinner.rotation.z = reducedMotion ? 0 : Math.sin(time * 1.1) * 0.035;
    shadow.scale.setScalar(1 - Math.min(0.5, (float + hop) * 0.35));

    // Couvercle : entrouvert en bas de page, grand ouvert juste après un lancer
    const page = Math.max(1, document.documentElement.scrollHeight - height);
    const progress = Math.min(1, window.scrollY / page);
    lidKick = Math.max(0, lidKick - dt * 0.55);
    const peek = reducedMotion ? 0 : Math.max(0, Math.sin(time * 0.8 - 1)) ** 6 * 0.22 * (1 - docked);
    const target = Math.min(1.3, peek + docked * 0.3 + smooth((progress - 0.82) / 0.18) * 1.2 + smooth(lidKick * 1.6) * 1.25);
    lidVelocity += ((target - lidAngle) * 90 - lidVelocity * 11) * dt;
    lidAngle += lidVelocity * dt;
    hinge.rotation.x = -Math.max(0, lidAngle);
    glow.intensity = Math.max(0, lidAngle) * 5;

    const confettiAlive = updateParticles(confetti, confettiMesh, dt, 4.2);
    const heartsAlive = updateParticles(hearts, heartMesh, dt, 1.2);
    if (confettiAlive || heartsAlive || Math.abs(lidVelocity) > 0.01 || hop > 0) wake(200);

    renderer.render(scene, camera);
  };

  const onVisibility = () => {
    const visible = document.visibilityState === 'visible';
    if (visible && !running) {
      running = true;
      previous = performance.now();
      frame = requestAnimationFrame(tick);
    } else if (!visible) {
      running = false;
      cancelAnimationFrame(frame);
    }
  };

  resize();
  window.addEventListener('resize', resize);
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('pointermove', onPointerMove, { passive: true });
  window.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointerup', onPointerUp);
  window.addEventListener('pointercancel', onPointerUp);
  document.addEventListener('visibilitychange', onVisibility);
  frame = requestAnimationFrame(tick);

  return () => {
    running = false;
    cancelAnimationFrame(frame);
    window.clearTimeout(activateTimer);
    observer.disconnect();
    window.removeEventListener('resize', resize);
    window.removeEventListener('scroll', onScroll);
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('pointerdown', onPointerDown);
    window.removeEventListener('pointerup', onPointerUp);
    window.removeEventListener('pointercancel', onPointerUp);
    document.removeEventListener('visibilitychange', onVisibility);
    document.documentElement.style.cursor = '';
    document.documentElement.style.userSelect = '';
    scene.traverse((object) => {
      const mesh = object as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.geometry.dispose();
      const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      materials.forEach((material) => {
        (material as THREE.MeshBasicMaterial).map?.dispose();
        material.dispose();
      });
    });
    renderer.dispose();
  };
};

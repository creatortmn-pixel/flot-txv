import {
  ACESFilmicToneMapping, Box3, Color, DirectionalLight, MathUtils, Mesh, MeshBasicMaterial,
  PerspectiveCamera, PlaneGeometry, PMREMGenerator, Scene, Sphere, VSMShadowMap, WebGLRenderer,
} from 'three';
import { OrbitControls } from './vendor/examples/jsm/controls/OrbitControls.js';
import { MeshoptDecoder } from './vendor/examples/jsm/libs/meshopt_decoder.module.js';
import { GLTFLoader } from './vendor/examples/jsm/loaders/GLTFLoader.js';

function makeStudioEnvironment(renderer) {
  const studio = new Scene();
  studio.background = new Color().setScalar(0.075);
  const panel = new PlaneGeometry();
  for (const [x, y, z, width, height, intensity] of [
    [1, 11, 9, 16, 4, 4.8],
    [-4, 7, -14, 16, 4, 9],
    [-10, 5, -5, 6, 4, 2.4],
  ]) {
    const material = new MeshBasicMaterial({ color: new Color().setScalar(intensity) });
    const light = new Mesh(panel, material);
    light.position.set(x, y, z);
    light.scale.set(width, height, 1);
    light.lookAt(0, 0, 0);
    studio.add(light);
  }
  const pmrem = new PMREMGenerator(renderer);
  const environment = pmrem.fromScene(studio, 0.02);
  for (const light of studio.children) light.material.dispose();
  panel.dispose();
  pmrem.dispose();
  return environment;
}

export async function showInstallation(canvas, { pageScroll = false } = {}) {
  const renderer = new WebGLRenderer({ canvas, antialias: true });
  renderer.setClearColor(0x000000);
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.59;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = VSMShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;

  const scene = new Scene();
  const camera = new PerspectiveCamera(34);
  const controls = new OrbitControls(camera, canvas);
  if (pageScroll) {
    canvas.addEventListener('wheel', (event) => {
      if (!event.ctrlKey) event.stopImmediatePropagation();
    }, { capture: true, passive: true });
  }
  controls.enablePan = false;
  controls.enableDamping = true;
  controls.autoRotate = !matchMedia('(prefers-reduced-motion: reduce)').matches;
  controls.autoRotateSpeed = 0.55;
  controls.addEventListener('start', () => { controls.autoRotate = false; });
  canvas.addEventListener('pointerdown', () => { controls.autoRotate = false; }, { once: true });

  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const modelUrl = new URL('./oil-resource-steam.glb', import.meta.url);
  const response = await fetch(modelUrl);
  if (!response.ok) throw new Error(`Could not load ${modelUrl}: HTTP ${response.status}`);
  const { scene: installation } = await loader.parseAsync(await response.arrayBuffer(), new URL('.', modelUrl).href);
  const bounds = new Box3().setFromObject(installation);
  const { radius, center } = bounds.getBoundingSphere(new Sphere());
  installation.position.sub(center);
  installation.traverse((part) => {
    if (!part.isMesh) return;
    const concrete = part.material.name === 'Concrete';
    part.material.envMapIntensity = concrete ? 0.22 : 0.50;
    part.castShadow = !concrete;
    part.receiveShadow = concrete;
  });
  scene.add(installation);

  let environment;

  function updateEnvironment() {
    environment?.dispose();
    environment = makeStudioEnvironment(renderer);
    scene.environment = environment.texture;
  }

  updateEnvironment();

  const key = new DirectionalLight(0xfff7eb, 2.35);
  key.position.set(1, 11, 9).setLength(radius * 2);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, {
    left: -radius, right: radius, top: radius, bottom: -radius,
    near: radius, far: radius * 3,
  });
  key.shadow.bias = -0.001;
  key.shadow.radius = 7;
  const rim = new DirectionalLight(0xe8efff, 0.55);
  rim.position.set(5, 10, -7);
  scene.add(key, rim);

  camera.near = radius / 100;
  camera.far = radius * 100;
  controls.minDistance = radius * 0.57;
  controls.maxDistance = radius * 20;
  let needsRender = true;
  let fitDistance;

  canvas.addEventListener('webglcontextrestored', () => {
    updateEnvironment();
    renderer.shadowMap.needsUpdate = true;
    needsRender = true;
  });

  function resize() {
    const { clientWidth: width, clientHeight: height } = canvas;
    if (!width || !height) return;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    const vertical = MathUtils.degToRad(camera.fov / 2);
    const horizontal = Math.atan(Math.tan(vertical) * camera.aspect);
    const distance = radius * 1.04 * Math.max(1 / Math.sin(horizontal), 0.62 / Math.sin(vertical));
    if (fitDistance) camera.position.multiplyScalar(distance / fitDistance);
    else camera.position.set(0.42, 0.43, 1).setLength(distance);
    fitDistance = distance;
    camera.updateProjectionMatrix();
    controls.update();
    needsRender = true;
  }

  resize();
  new ResizeObserver(resize).observe(canvas);
  controls.addEventListener('change', () => { needsRender = true; });
  let visible = true;
  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; }).observe(canvas);
  renderer.render(scene, camera);
  let previous;
  renderer.setAnimationLoop((time) => {
    if (visible) controls.update(previous === undefined ? 0 : Math.min((time - previous) / 1000, 0.05));
    previous = time;
    if (visible && needsRender) {
      renderer.render(scene, camera);
      needsRender = false;
    }
  });
}

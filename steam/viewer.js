import {
  AgXToneMapping, Box3, DirectionalLight, MathUtils, PCFSoftShadowMap, PerspectiveCamera,
  PMREMGenerator, Scene, Sphere, WebGLRenderer,
} from 'three';
import { OrbitControls } from './vendor/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from './vendor/examples/jsm/environments/RoomEnvironment.js';
import { MeshoptDecoder } from './vendor/examples/jsm/libs/meshopt_decoder.module.js';
import { GLTFLoader } from './vendor/examples/jsm/loaders/GLTFLoader.js';

export async function showInstallation(canvas, { pageScroll = false } = {}) {
  const renderer = new WebGLRenderer({ canvas, antialias: true });
  renderer.setClearColor(0x000000);
  renderer.toneMapping = AgXToneMapping;
  renderer.toneMappingExposure = 0.72;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFSoftShadowMap;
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
    part.material.envMapIntensity = 0.64;
    part.castShadow = !concrete;
    part.receiveShadow = concrete;
  });
  scene.add(installation);

  let environment;

  function updateEnvironment() {
    environment?.dispose();
    const pmrem = new PMREMGenerator(renderer);
    const studio = new RoomEnvironment(renderer);
    environment = pmrem.fromScene(studio, 0.04);
    scene.environment = environment.texture;
    studio.dispose();
    pmrem.dispose();
  }

  updateEnvironment();

  const key = new DirectionalLight(0xfff7eb, 2.2);
  key.position.set(2, 8, 4).setLength(radius * 2);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, {
    left: -radius, right: radius, top: radius, bottom: -radius,
    near: radius, far: radius * 3,
  });
  key.shadow.normalBias = 0.012;
  const rim = new DirectionalLight(0xe8efff, 1.05);
  rim.position.set(-3, 4, -5);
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

import {
  ACESFilmicToneMapping, Box3, DirectionalLight, MathUtils, PerspectiveCamera,
  PMREMGenerator, Scene, Sphere, WebGLRenderer,
} from 'three';
import { OrbitControls } from './vendor/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from './vendor/examples/jsm/environments/RoomEnvironment.js';
import { MeshoptDecoder } from './vendor/examples/jsm/libs/meshopt_decoder.module.js';
import { GLTFLoader } from './vendor/examples/jsm/loaders/GLTFLoader.js';

const canvas = document.querySelector('canvas');
const status = document.querySelector('#status');

async function showInstallation() {
  const renderer = new WebGLRenderer({ canvas, antialias: true });
  renderer.setClearColor(0x000000);
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.66;

  const scene = new Scene();
  const camera = new PerspectiveCamera(34);
  const controls = new OrbitControls(camera, canvas);
  controls.enablePan = false;
  controls.enableDamping = true;
  controls.autoRotate = !matchMedia('(prefers-reduced-motion: reduce)').matches;
  controls.autoRotateSpeed = 0.55;
  controls.addEventListener('start', () => { controls.autoRotate = false; });
  canvas.addEventListener('pointerdown', () => { controls.autoRotate = false; }, { once: true });

  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const { scene: installation } = await loader.loadAsync('./oil-resource-steam.glb');
  const bounds = new Box3().setFromObject(installation);
  const { radius, center } = bounds.getBoundingSphere(new Sphere());
  installation.position.sub(center);
  scene.add(installation);

  let environment;

  function updateEnvironment() {
    environment?.dispose();
    const pmrem = new PMREMGenerator(renderer);
    const studio = new RoomEnvironment(renderer);
    environment = pmrem.fromScene(studio, 0.08);
    scene.environment = environment.texture;
    studio.dispose();
    pmrem.dispose();
  }

  updateEnvironment();

  const key = new DirectionalLight(0xfff4e5, 1.35);
  key.position.set(3, 7, 5);
  const rim = new DirectionalLight(0xe8efff, 0.85);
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
  renderer.render(scene, camera);
  let previous;
  renderer.setAnimationLoop((time) => {
    controls.update(previous === undefined ? 0 : Math.min((time - previous) / 1000, 0.05));
    previous = time;
    if (needsRender) {
      renderer.render(scene, camera);
      needsRender = false;
    }
  });
  status.hidden = true;
}

showInstallation().catch((error) => {
  console.error(error);
  status.textContent = 'Не удалось загрузить 3D-модель. Обновите страницу или откройте её в браузере с поддержкой WebGL.';
});

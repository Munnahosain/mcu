"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { usePathname, useRouter } from "next/navigation";
import { handToTool, onRobotMood, onRobotSay, robotIsBusy, type RobotFiles } from "@/lib/robot";
import { playRobotSound, playSound } from "@/lib/sounds";
import { drawRobotEyes, drawRobotScreen, FACE_SIZE, robotExpression, type RobotScreen, type RobotExpression, type RobotEyeMood } from "@/lib/robot-eye-display";
import { occlude, studioSky, surfaceMaps } from "./robot-look";
import RobotGames, { OPEN_GAMES, type RobotStage } from "./RobotGames";

/**
 * A small 3D robot that lives in the profile card. It looks at the pointer, does tricks, works while the app
 * works, can be petted and pulled about, and takes pictures dropped on it to the right tool.
 */
const TRICKS = { wave: 2.2, spin: 1.3, jump: 1.2, dance: 2.8, no: 1.4, wink: 1.1, dizzy: 2.4, juggle: 3, peek: 2, sneeze: 1.5, yawn: 2.4, pounce: 1.1 } as const;
/** Reactions: these answer something that happened, so they are never picked at random. */
const MOODS = { cheer: 2.2, sad: 2.6, like: 1.6, love: 2.6 } as const;
type Trick = keyof typeof TRICKS | keyof typeof MOODS;
const NAMES = Object.keys(TRICKS) as (keyof typeof TRICKS)[];
const LENGTH: Record<Trick, number> = { ...TRICKS, ...MOODS };
const QUIET_KEY = "mcustock_robot_quiet";
const stored = (key: string) => { try { return localStorage.getItem(key); } catch { return null; } };
const keep = (key: string, value: string) => { try { localStorage.setItem(key, value); } catch { /* private window: forgotten next time */ } };

/** Whether the robot may speak in bubbles. */
export const robotIsQuiet = () => stored(QUIET_KEY) === "1";
export const setRobotQuiet = (quiet: boolean) => keep(QUIET_KEY, quiet ? "1" : "0");
const SLEEP_AFTER = 45;

export default function MiniRobot() {
  const host = useRef<HTMLButtonElement>(null);
  const play = useRef<() => void>(() => undefined);
  const onNavigate = useRef<() => void>(() => undefined);
  const router = useRouter();
  const pathname = usePathname();
  const [bubble, setBubble] = useState("");
  const [burst, setBurst] = useState<{ kind: "heart" | "confetti"; key: number } | null>(null);
  const [dropped, setDropped] = useState<File[]>([]);
  const [games, setGames] = useState(false);
  const stage = useRef<RobotStage>(() => undefined);
  useEffect(() => {
    const open = () => setGames(true);
    window.addEventListener(OPEN_GAMES, open);
    return () => window.removeEventListener(OPEN_GAMES, open);
  }, []);

  useEffect(() => { onNavigate.current(); }, [pathname]);

  const send = (tool: RobotFiles) => {
    handToTool(tool, dropped);
    setDropped([]);
    router.push(tool === "background" ? "/dashboard/bg-remover" : tool === "metadata" ? "/dashboard/generator" : "/dashboard");
  };

  useEffect(() => {
    if (!bubble) return;
    const timer = window.setTimeout(() => setBubble(""), 3200);
    return () => window.clearTimeout(timer);
  }, [bubble]);
  useEffect(() => {
    if (!burst) return;
    const timer = window.setTimeout(() => setBurst(null), 1800);
    return () => window.clearTimeout(timer);
  }, [burst]);

  useEffect(() => {
    let stopped = false;
    let cleanup = () => {};
    void Promise.all([import("three"), import("three/examples/jsm/geometries/RoundedBoxGeometry.js")]).then(([THREE, { RoundedBoxGeometry }]) => {
      const box = host.current;
      if (stopped || !box) return;
      let renderer: InstanceType<typeof THREE.WebGLRenderer>;
      try { renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: "low-power" }); } catch { return; }
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.15;
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      // Drawn once at the largest size and scaled by CSS: resizing the drawing buffer while the card
      // eases between sizes rebuilt it every frame.
      renderer.setSize(128, 128, false);
      renderer.domElement.style.cssText = "width:100%;height:100%";
      box.appendChild(renderer.domElement);

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 30);
      camera.position.set(0, 0.2, 8.8);
      camera.lookAt(0, -0.1, 0);
      const sky = studioSky(THREE, renderer);
      const maps = surfaceMaps(THREE);
      scene.environment = sky.texture;
      scene.environmentIntensity = 0.85;
      scene.add(new THREE.HemisphereLight(0xffffff, 0x6b5b95, 2.1));
      const key = new THREE.DirectionalLight(0xffffff, 1.8);
      key.position.set(-2, 3, 4);
      key.castShadow = true;
      key.shadow.mapSize.set(256, 256);
      key.shadow.camera.left = key.shadow.camera.bottom = -3;
      key.shadow.camera.right = key.shadow.camera.top = 3;
      key.shadow.bias = -0.001;
      scene.add(key);

      const shell = new THREE.MeshPhysicalMaterial({
        color: 0x171b25, roughness: 0.36, metalness: 0.18, clearcoat: 0.72, clearcoatRoughness: 0.18,
        ...maps, normalScale: new THREE.Vector2(0.45, 0.45),
      });
      // A restrained edge-scattering approximation for the moulded plastic.
      shell.onBeforeCompile = (shader) => {
        shader.fragmentShader = shader.fragmentShader.replace(
          "#include <opaque_fragment>",
          `float edgeScatter = pow(1.0 - max(dot(normal, normalize(vViewPosition)), 0.0), 3.0);
           outgoingLight += vec3(0.035, 0.045, 0.08) * edgeScatter;
           #include <opaque_fragment>`
        );
      };
      const trim = new THREE.MeshPhysicalMaterial({ ...maps, normalScale: new THREE.Vector2(.2, .2), roughness: 0.34, metalness: 0.35, clearcoat: 0.5, emissive: 0x062b25, emissiveIntensity: 0.18 });
      const rubber = new THREE.MeshStandardMaterial({ color: 0x171b25, roughness: 0.72, normalMap: maps.normalMap, normalScale: new THREE.Vector2(.25, .25) });
      const glass = new THREE.MeshStandardMaterial({ color: 0x141a33, roughness: 0.12, metalness: 0.45 });
      const bezel = new THREE.MeshPhysicalMaterial({ color: 0xdce2e9, roughness: 0.24, metalness: 0.4, clearcoat: 0.58, clearcoatRoughness: 0.16 });
      const faceCanvas = document.createElement("canvas");
      faceCanvas.width = FACE_SIZE.width;
      faceCanvas.height = FACE_SIZE.height;
      const faceContext = faceCanvas.getContext("2d");
      const faceTexture = new THREE.CanvasTexture(faceCanvas);
      faceTexture.colorSpace = THREE.SRGBColorSpace;
      const display = new THREE.MeshBasicMaterial({ map: faceTexture, toneMapped: false, transparent: true });
      const tint = () => trim.color.set(getComputedStyle(document.documentElement).getPropertyValue("--primary").trim() || "#7c3aed");
      tint();

      const add = <T extends InstanceType<typeof THREE.Object3D>>(parent: InstanceType<typeof THREE.Object3D>, item: T, x = 0, y = 0, z = 0) => {
        item.position.set(x, y, z);
        parent.add(item);
        return item;
      };
      const mesh = (geometry: import("three").BufferGeometry, material: InstanceType<typeof THREE.Material>) => {
        const part = new THREE.Mesh(geometry, material);
        part.castShadow = true;
        part.receiveShadow = true;
        return part;
      };

      const robot = add(scene, new THREE.Group());
      const head = add(robot, new THREE.Group(), 0, 0.42);
      // The same shell, darkened towards the neck and under the chin (ambient occlusion).
      const shaded = shell.clone();
      shaded.vertexColors = true;
      shaded.onBeforeCompile = shell.onBeforeCompile;
      const between = (from: number, to: number, x: number) => Math.max(0, Math.min(1, (x - from) / (to - from)));
      head.scale.set(1.08, 1.08, 1.04);
      add(head, mesh(occlude(THREE, new RoundedBoxGeometry(2.14, 1.6, 1.26, 10, 0.56), (_x, y) => 0.6 + 0.4 * between(-0.8, -0.2, y)), shaded));
      add(head, mesh(new RoundedBoxGeometry(1.96, 1.42, 0.14, 10, 0.35), bezel), 0, -0.02, 0.58);
      add(head, mesh(new RoundedBoxGeometry(1.78, 1.24, 0.12, 10, 0.31), glass), 0, -0.02, 0.68);
      add(head, mesh(new THREE.PlaneGeometry(1.70, 1.14), display), 0, -0.02, 0.752);
      const earcups: Array<InstanceType<typeof THREE.Group>> = [];
      for (const side of [-1, 1]) {
        const cup = add(head, new THREE.Group(), side * 1.05, -0.02, 0.02);
        const shellCup = mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.24, 32), rubber);
        shellCup.rotation.z = Math.PI / 2;
        add(cup, shellCup);
        const ring = add(cup, mesh(new THREE.TorusGeometry(0.29, 0.045, 10, 32), trim), side * 0.13, 0, 0);
        ring.rotation.y = Math.PI / 2;
        add(cup, mesh(new RoundedBoxGeometry(0.06, 0.44, 0.07, 5, 0.03), trim), side * 0.17, 0, 0.12);
        cup.userData.side = side;
        earcups.push(cup);
      }
      const headbandCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.78, 0.39, -0.30), new THREE.Vector3(-0.73, 0.66, -0.30),
        new THREE.Vector3(-0.56, 0.91, -0.26), new THREE.Vector3(-0.30, 1.08, -0.22),
        new THREE.Vector3(0, 1.13, -0.20), new THREE.Vector3(0.30, 1.08, -0.22),
        new THREE.Vector3(0.56, 0.91, -0.26), new THREE.Vector3(0.73, 0.66, -0.30),
        new THREE.Vector3(0.78, 0.39, -0.30),
      ]);
      add(head, mesh(new THREE.TubeGeometry(headbandCurve, 52, 0.095, 12, false), rubber));
      const accentCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.32, 1.08, -0.12), new THREE.Vector3(-0.16, 1.13, -0.105),
        new THREE.Vector3(0, 1.145, -0.10), new THREE.Vector3(0.16, 1.13, -0.105),
        new THREE.Vector3(0.32, 1.08, -0.12),
      ]);
      add(head, mesh(new THREE.TubeGeometry(accentCurve, 24, 0.028, 10, false), trim));
      add(head, mesh(new THREE.SphereGeometry(0.048, 20, 16), rubber), 0, 0.48, 0.653);
      add(head, mesh(new THREE.SphereGeometry(0.019, 16, 12), trim), 0, 0.48, 0.696);

      add(robot, mesh(occlude(THREE, new RoundedBoxGeometry(1.1, 0.74, 0.84, 8, 0.34), (_x, y) => 1 - 0.45 * between(0.02, 0.37, y)), shaded), 0, -0.72);
      add(robot, mesh(new THREE.SphereGeometry(0.13, 18, 14), trim), 0, -0.72, 0.4);
      const arms = [-1, 1].map((side) => {
        const arm = add(robot, new THREE.Group(), side * 0.62, -0.46);
        add(arm, mesh(new THREE.CapsuleGeometry(0.13, 0.36, 6, 12), shell), side * 0.05, -0.28);
        add(arm, mesh(new THREE.SphereGeometry(0.17, 16, 14), trim), side * 0.07, -0.62);
        return arm;
      });
      const legs = [-1, 1].map((side) => {
        const leg = add(robot, new THREE.Group(), side * 0.3, -0.98);
        add(leg, mesh(new RoundedBoxGeometry(0.40, 0.72, 0.42, 8, 0.14), shell), 0, -0.28);
        add(leg, mesh(new RoundedBoxGeometry(0.05, 0.22, 0.03, 4, 0.02), trim), side * -0.10, -0.24, 0.22);
        const mark = add(leg, mesh(new THREE.TorusGeometry(0.11, 0.012, 6, 24), trim), 0, -0.52, 0.22);
        mark.scale.y = 0.82;
        add(leg, mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
          new THREE.Vector3(-0.08, -0.56, 0.235), new THREE.Vector3(-0.025, -0.51, 0.245),
          new THREE.Vector3(0.012, -0.54, 0.245), new THREE.Vector3(0.075, -0.47, 0.235),
        ]), 16, 0.012, 6, false), trim));
        const foot = add(leg, new THREE.Group(), 0, -0.57, 0.12);
        add(foot, mesh(new RoundedBoxGeometry(0.60, 0.28, 0.88, 8, 0.13), rubber), 0, -0.04, 0.10);
        add(foot, mesh(new RoundedBoxGeometry(0.62, 0.07, 0.90, 6, 0.035), shell), 0, -0.19, 0.10);
        add(foot, mesh(new RoundedBoxGeometry(0.59, 0.035, 0.85, 6, 0.017), trim), 0, -0.235, 0.10);
        return { leg, foot };
      });
      const floor = new THREE.Mesh(new THREE.PlaneGeometry(5, 5), new THREE.ShadowMaterial({ opacity: 0.24 }));
      floor.rotation.x = -Math.PI / 2;
      floor.position.y = -1.80;
      floor.receiveShadow = true;
      scene.add(floor);
      // Soft studio bounce and a restrained floor highlight for the small badge.
      const glowCanvas = document.createElement("canvas");
      glowCanvas.width = glowCanvas.height = 64;
      const glowCtx = glowCanvas.getContext("2d");
      if (glowCtx) {
        const gradient = glowCtx.createRadialGradient(32, 32, 0, 32, 32, 32);
        gradient.addColorStop(0, "rgba(139,160,255,.55)");
        gradient.addColorStop(.4, "rgba(100,115,255,.18)");
        gradient.addColorStop(1, "rgba(100,115,255,0)");
        glowCtx.fillStyle = gradient;
        glowCtx.fillRect(0, 0, 64, 64);
      }
      const glowMap = new THREE.CanvasTexture(glowCanvas);
      const glowMat = new THREE.MeshBasicMaterial({ map: glowMap, transparent: true, opacity: .28, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
      const floorGlow = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 1.8), glowMat);
      floorGlow.rotation.x = -Math.PI / 2;
      floorGlow.position.y = -1.70;
      scene.add(floorGlow);
      const backGlow = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 3.6), glowMat);
      backGlow.position.set(0, 0, -1.1);
      scene.add(backGlow);
      const trailMat = new THREE.MeshBasicMaterial({ map: glowMap, transparent: true, opacity: .14, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
      const trails = Array.from({ length: 3 }, () => {
        const trail = new THREE.Mesh(new THREE.PlaneGeometry(1.1, .45), trailMat);
        scene.add(trail);
        return trail;
      });
      const sparkMat = new THREE.MeshBasicMaterial({ color: 0x9cefff, transparent: true, opacity: .8 });
      const sparkGeometry = new THREE.OctahedronGeometry(.045);
      const sparks = Array.from({ length: 12 }, () => {
        const spark = new THREE.Mesh(sparkGeometry, sparkMat);
        scene.add(spark);
        return spark;
      });
      // A small tool prop makes its working animation legible at badge size.
      const hammer = add(arms[1], new THREE.Group(), 0.1, -0.66, 0.16);
      add(hammer, mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.6, 10), new THREE.MeshStandardMaterial({ color: 0xc98a4b, roughness: 0.6 })), 0, 0.18);
      add(hammer, mesh(new RoundedBoxGeometry(0.46, 0.26, 0.26, 3, 0.06), new THREE.MeshStandardMaterial({ color: 0xaeb8cc, roughness: 0.3, metalness: 0.5 })), 0, 0.52);
      hammer.rotation.z = -1.9;
      hammer.scale.setScalar(1.3);
      hammer.visible = false;
      const today = new Date();
      const newYear = (today.getMonth() === 11 && today.getDate() === 31) || (today.getMonth() === 0 && today.getDate() === 1);
      const balls = [0, 1, 2].map((i) => add(robot, mesh(new THREE.SphereGeometry(0.14, 16, 12), new THREE.MeshStandardMaterial({ color: [0xff5fa2, 0xffc533, 0x35c8ff][i], roughness: 0.3 }))));

      let time = 0;
      let trick: Trick | null = null;
      let began = 0;
      let nextAt = 3;
      let stirred = 0;
      let faceMood: RobotEyeMood | null = null;
      let expressionIndex = 0;
      let variant: RobotExpression | null = null;
      let faceUntil = 0;
      let tapTimes: number[] = [];
      let nextFaceAt = 14;
      let walkPosition = 0;
      let screen: RobotScreen | null = null;
      let screenUntil = 0;
      // How the pointer has been moving around the robot: fast passes get a pounce, circles make it dizzy.
      let chase = { angle: 0, turned: 0, at: 0, x: 0, y: 0 };
      let lastPlay = -10;
      const showFace = (mood: RobotEyeMood, seconds = 2) => {
        faceMood = mood;
        variant = robotExpression(mood, expressionIndex++);
        faceUntil = time + seconds * variant.duration;
      };
      let last = performance.now();
      const look = { x: 0, y: 0 };
      const want = { x: 0, y: 0 };

      const start = (name: Trick) => { trick = name; began = time; stirred = time; };
      let lastGreeting = -10;
      onNavigate.current = () => {
        if (time - lastGreeting < 5) return;
        lastGreeting = time;
        showFace("wink", 1.5);
        start("peek");
        playRobotSound("wink");
        if (still.matches) draw();
      };
      play.current = () => {
        tapTimes = [...tapTimes.filter((at) => time - at < 2), time];
        const choices: RobotEyeMood[] = tapTimes.length >= 4 ? ["angry", "furious", "fire"]
          : tapTimes.length >= 2 ? ["surprised", "suspicious", "sideeye"]
          : ["happy", "love", "wink", "cheeky", "cool"];
        const mood = choices[Math.floor(Math.random() * choices.length)];
        showFace(mood);
        playRobotSound(mood);
        start(NAMES[(NAMES.indexOf(trick as keyof typeof TRICKS) + 1) % NAMES.length]);
        if (still.matches) draw();
      };
      let held = false;
      let eager = false;
      // Games put their own picture on the screen and ask for a reaction.
      stage.current = ({ show, mood }) => {
        stirred = time;
        nextAt = time + 6;
        screen = show ?? null;
        screenUntil = time + 2.4;
        if (mood) react(mood);
        if (still.matches) draw();
      };
      const say = (text: string) => { if (!robotIsQuiet()) setBubble(text); };
      let spoke = 0;
      /** A reaction to something that happened; the same one is not repeated within a few seconds. */
      const react = (mood: keyof typeof MOODS) => {
        if (trick === mood) return;
        start(mood);
        showFace(mood === "cheer" ? "happy" : mood === "sad" ? "sad" : mood === "love" ? "love" : "wink");
        playSound(mood);
        if (mood === "cheer") setBurst({ kind: "confetti", key: performance.now() });
        if (mood === "love") setBurst({ kind: "heart", key: performance.now() });
        if (performance.now() - spoke > 6000 && mood !== "like") {
          spoke = performance.now();
          say(mood === "cheer" ? "Done!" : mood === "sad" ? "Oh no, that did not work." : "Hehe, that tickles!");
        }
        if (still.matches) draw();
      };

      const onPointer = (event: PointerEvent) => {
        const at = box.getBoundingClientRect();
        want.x = Math.max(-1, Math.min(1, (event.clientX - (at.left + at.width / 2)) / 420));
        want.y = Math.max(-1, Math.min(1, (event.clientY - (at.top + at.height / 2)) / 420));
        stirred = time;

        if (event.pointerType !== "mouse" || held || trick) { chase.turned = 0; return; }
        const dx = event.clientX - (at.left + at.width / 2);
        const dy = event.clientY - (at.top + at.height / 2);
        const far = Math.hypot(dx, dy);
        const angle = Math.atan2(dy, dx);
        const quick = Math.hypot(event.clientX - chase.x, event.clientY - chase.y) / Math.max(8, event.timeStamp - chase.at);
        let step = angle - chase.angle;
        step -= Math.round(step / (Math.PI * 2)) * Math.PI * 2;
        const near = far < 260 && event.timeStamp - chase.at < 250;
        chase = { angle, turned: near ? chase.turned + step : 0, at: event.timeStamp, x: event.clientX, y: event.clientY };
        if (time - lastPlay < 6) return;
        if (Math.abs(chase.turned) > Math.PI * 5) {
          lastPlay = time;
          chase.turned = 0;
          start("dizzy");
          showFace("dizzy", 2.4);
          playSound("whirl");
        } else if (near && far < 150 && far > 40 && quick > 2.2) {
          lastPlay = time;
          start("pounce");
          showFace("cheeky", 1.2);
          playRobotSound("cheeky");
        }
      };

      const draw = () => {
        if (trick && time - began > LENGTH[trick]) { trick = null; nextAt = time + 3 + Math.random() * 4; }
        const working = !trick && !held && robotIsBusy();
        const asleep = !trick && !working && !held && !eager && time - stirred > SLEEP_AFTER;
        if (!asleep && !working && !held && !eager && !trick && time > faceUntil && time > nextFaceAt) {
          const idleFaces: RobotEyeMood[] = ["wink", "sideeye", "suspicious", "cheeky", "cool", "rich", "glitch", "happy", "love", "surprised", "dizzy", "ko", "cry", "sad", "sleepy", "angry", "furious", "fire", "happy", "wink"];
          showFace(idleFaces[Math.floor(Math.random() * idleFaces.length)], 1.8);
          nextFaceAt = time + 14 + Math.random() * 12;
        }
        if (!trick && !asleep && !working && !held && !eager && time > nextAt) { const at = stirred; start(NAMES[Math.floor(Math.random() * NAMES.length)]); stirred = at; }
        const p = trick ? (time - began) / LENGTH[trick] : 0;
        const ease = Math.sin(Math.PI * p);

        look.x += (want.x - look.x) * 0.12;
        look.y += (want.y - look.y) * 0.12;
        // Short walks across the badge, with a pause between each outing.
        const walkPhase = (time + 1) % 14;
        const walking = !asleep && !held && !working && !trick && walkPhase < 4;
        const walkT = Math.min(1, walkPhase / 4);
        const travel = walking ? Math.sin(walkT * Math.PI * 2) * .58 : 0;
        const direction = Math.cos(walkT * Math.PI * 2) >= 0 ? 1 : -1;
        const step = time * 10;
        walkPosition += (travel - walkPosition) * .18;
        robot.position.set(walkPosition, walking ? Math.abs(Math.sin(step)) * .045 : 0, 0);
        robot.rotation.set(0, 0, 0);
        legs.forEach(({ leg, foot }, i) => {
          const stride = walking ? Math.sin(step + i * Math.PI) : 0;
          leg.rotation.set(stride * .48, 0, walking ? stride * .12 : 0);
          foot.rotation.x = -stride * .18;
        });
        earcups.forEach((cup, i) => {
          const side = i ? 1 : -1;
          cup.rotation.z = asleep ? -side * 0.025 : Math.sin(time * (working || walking ? 11 : 2.4) + i * 2) * (working || walking ? 0.035 : 0.015);
        });
        robot.scale.set(1, 1, 1);
        head.rotation.set(asleep ? 0.28 : look.y * 0.3, asleep ? 0 : look.x * 0.55, asleep ? 0.14 : 0);
        head.position.y = 0.42;
        if (walking) {
          robot.rotation.y = direction * .24;
          head.rotation.y += direction * .18;
        }
        if (faceMood && time < faceUntil && !working && !held) {
          if (variant) head.rotation.z += variant.tilt;
          if (faceMood === "sideeye" || faceMood === "suspicious") head.rotation.y += 0.22;
          if (faceMood === "happy" || faceMood === "love" || faceMood === "cheeky") head.rotation.z += Math.sin(time * 5) * 0.12;
          if (faceMood === "angry" || faceMood === "furious") head.rotation.z -= 0.12;
        }
        arms[0].rotation.set(0, 0, -0.1);
        arms[1].rotation.set(0, 0, 0.1);
        if (walking) {
          arms[0].rotation.x = Math.sin(step) * .3;
          arms[1].rotation.x = -Math.sin(step) * .3;
        }
        balls.forEach((ball) => (ball.visible = false));
        hammer.visible = working;

        if (trick === "wave") arms[1].rotation.z = ease * (2.5 + Math.sin(time * 14) * 0.35);
        else if (trick === "spin") robot.rotation.y = Math.PI * 2 * (p * p * (3 - 2 * p));
        else if (trick === "jump") {
          robot.position.y = Math.abs(Math.sin(p * Math.PI * 2)) * 0.42;
          arms[0].rotation.z = -ease * 2.4;
          arms[1].rotation.z = ease * 2.4;
        } else if (trick === "dance") {
          robot.rotation.z = Math.sin(time * 8) * 0.18 * ease;
          robot.position.x = Math.sin(time * 4) * 0.22 * ease;
          arms[0].rotation.z = -ease * (1.3 + Math.sin(time * 8));
          arms[1].rotation.z = ease * (1.3 - Math.sin(time * 8));
        } else if (trick === "no") head.rotation.y = Math.sin(p * Math.PI * 6) * 0.65;
        else if (trick === "dizzy") {
          head.rotation.z = Math.sin(time * 7) * 0.28 * ease;
          robot.rotation.z = Math.cos(time * 7) * 0.12 * ease;
        } else if (trick === "juggle") {
          arms[0].rotation.x = -1.1 + Math.sin(time * 10) * 0.3;
          arms[1].rotation.x = -1.1 - Math.sin(time * 10) * 0.3;
          balls.forEach((ball, i) => {
            const a = time * 5 + (i * Math.PI * 2) / 3;
            ball.visible = true;
            ball.position.set(Math.cos(a) * 0.8, 0.1 + Math.max(-0.45, Math.sin(a)) * 1.15, 0.9);
          });
          head.rotation.x = -0.18;
        } else if (trick === "sneeze") {
          // A long breath in, then the head snaps forward.
          head.rotation.x = p < 0.6 ? -0.35 * (p / 0.6) : 0.5 * (1 - (p - 0.6) / 0.4);
          robot.position.y = p > 0.6 && p < 0.75 ? 0.14 : 0;
        } else if (trick === "yawn") {
          head.rotation.x = -0.25 * ease;
          arms[0].rotation.z = -2.4 * ease;
          arms[1].rotation.z = 2.4 * ease;
          robot.scale.set(1 - 0.04 * ease, 1 + 0.06 * ease, 1);
        } else if (trick === "pounce") {
          robot.position.x += look.x * 0.7 * ease;
          robot.position.y = ease * 0.5;
          arms[0].rotation.z = -2.6 * ease;
          arms[1].rotation.z = 2.6 * ease;
        } else if (trick === "peek") {
          head.position.y = 0.42 + ease * 0.22;
          head.rotation.z = Math.sin(p * Math.PI * 2) * 0.35;
        } else if (trick === "cheer") {
          robot.position.y = Math.abs(Math.sin(p * Math.PI * 4)) * 0.3 * (1 - p);
          arms[0].rotation.z = -2.5 - Math.sin(time * 16) * 0.2;
          arms[1].rotation.z = 2.5 + Math.sin(time * 16) * 0.2;
        } else if (trick === "sad") {
          head.rotation.set(0.34, Math.sin(p * Math.PI * 4) * 0.22, 0);
          head.position.y = 0.42 - ease * 0.1;
        } else if (trick === "like") {
          arms[1].rotation.z = ease * 2.2;
          head.rotation.x += Math.sin(p * Math.PI * 4) * 0.22;
        } else if (trick === "love") {
          head.rotation.z = Math.sin(time * 6) * 0.2;
          arms[0].rotation.x = -ease * 1.2;
          arms[1].rotation.x = -ease * 1.2;
        }
        if (working) {
          const swing = Math.abs(Math.sin(time * 7));
          arms[1].rotation.set(-0.4 - swing * 0.9, 0, 0.75);
          arms[0].rotation.x = -0.7;
          head.rotation.set(0.2 + swing * 0.06, 0.2, 0);
        }
        if (held) {
          arms[0].rotation.z = -2 - Math.sin(time * 13) * 0.4;
          arms[1].rotation.z = 2 + Math.sin(time * 13) * 0.4;
          robot.rotation.z = Math.sin(time * 9) * 0.15;
        }
        if (eager && !trick) {
          arms[0].rotation.z = -2.2;
          arms[1].rotation.z = 2.2;
          head.rotation.x = -0.2;
        }

        const blink = time % 3.4 < 0.12;
        const expression: RobotEyeMood = faceMood && time < faceUntil ? faceMood
          : asleep ? "sleepy" : trick === "dizzy" ? "dizzy" : trick === "wink" ? "wink"
          : trick === "sad" ? "sad" : trick === "love" ? "love" : trick === "sneeze" ? (p < 0.6 ? "suspicious" : "ko") : trick === "yawn" ? "sleepy" : trick === "pounce" ? "cheeky"
          : trick === "no" ? "sideeye" : trick === "peek" ? "suspicious"
          : trick === "wave" || trick === "dance" || trick === "jump" || trick === "cheer" || trick === "like" ? "happy" : "neutral";
        const activeVariant = faceMood && time < faceUntil ? variant : null;
        if (faceContext) {
          if (screen && time < screenUntil) drawRobotScreen(faceContext, screen);
          else drawRobotEyes(faceContext, expression, {
            x: Math.max(-1, Math.min(1, look.x + (activeVariant?.gazeX ?? 0))),
            y: Math.max(-1, Math.min(1, look.y + (activeVariant?.gazeY ?? 0))),
          }, blink, time, activeVariant?.intensity ?? 1);
          faceTexture.needsUpdate = true;
        }
        sparks.forEach((spark, i) => {
          const celebrating = trick === "cheer" || trick === "juggle" || trick === "spin";
          spark.visible = celebrating;
          if (celebrating) {
            const a = i * Math.PI * 2 / sparks.length + time * 2;
            spark.position.set(Math.cos(a) * (1.1 + ease * .3), -.3 + Math.sin(a) * 1.25, .4);
            spark.rotation.z = a;
            spark.scale.setScalar(.5 + Math.abs(Math.sin(a)) * .5);
          }
        });
        trails.forEach((trail, i) => {
          trail.visible = walking || trick === "spin";
          trail.position.set(walkPosition - direction * (.35 + i * .19), -.4 + i * .3, -.8);
          trail.scale.set(1 + i * .2, 1, 1);
        });
        renderer.render(scene, camera);
      };

      const still = window.matchMedia("(prefers-reduced-motion: reduce)");
      let frame = 0;
      const tick = (now: number) => {
        frame = requestAnimationFrame(tick);
        // Thirty frames a second is plenty for something this small.
        if (now - last < 32) return;
        time += Math.min(0.1, (now - last) / 1000);
        last = now;
        draw();
      };
      const run = () => {
        cancelAnimationFrame(frame);
        if (still.matches) draw();
        else if (!document.hidden) { last = performance.now(); frame = requestAnimationFrame(tick); }
      };
      const onTheme = () => { tint(); if (still.matches) draw(); };

      // Rubbing back and forth over the head is petting; pulling it away is a tease.
      let rub = { x: 0, way: 0, turns: [] as number[] };
      let lastHover = -10;
      const onHover = (event: PointerEvent) => {
        if (event.pointerType !== "mouse" || time - lastHover < 4) return;
        lastHover = time;
        showFace("wink", 1.4);
        if (still.matches) draw();
      };
      const onPet = (event: PointerEvent) => {
        if (event.buttons || event.pointerType !== "mouse") return;
        const way = Math.sign(event.clientX - rub.x);
        if (way && way !== rub.way) rub.turns = [...rub.turns.filter((t) => event.timeStamp - t < 1200), event.timeStamp];
        rub = { x: event.clientX, way: way || rub.way, turns: rub.turns };
        if (rub.turns.length >= 5) { rub.turns = []; showFace("love", 3); react("love"); }
      };
      let pulled = false;
      let motionEnabled = false;
      let previousMotion: { x: number; y: number; z: number } | null = null;
      let lastShake = 0;
      const onMotion = (event: DeviceMotionEvent) => {
        const a = event.accelerationIncludingGravity;
        if (!a || a.x == null || a.y == null || a.z == null || document.hidden) return;
        const current = { x: a.x, y: a.y, z: a.z };
        if (previousMotion && Math.hypot(current.x - previousMotion.x, current.y - previousMotion.y, current.z - previousMotion.z) > 17 && performance.now() - lastShake > 3000) {
          lastShake = performance.now();
          showFace("dizzy", 2.5);
          start("dizzy");
          playSound("whirl");
          if (still.matches) draw();
        }
        previousMotion = current;
      };
      const enableMotion = () => {
        if (motionEnabled || !("DeviceMotionEvent" in window)) return;
        const Motion = window.DeviceMotionEvent as typeof DeviceMotionEvent & { requestPermission?: () => Promise<string> };
        const listen = () => {
          if (stopped || motionEnabled) return;
          motionEnabled = true;
          window.addEventListener("devicemotion", onMotion);
        };
        if (Motion.requestPermission) {
          void Motion.requestPermission().then((permission) => { if (permission === "granted") listen(); }).catch(() => {});
        } else listen();
      };
      const onGrab = (event: PointerEvent) => {
        if (event.button !== 0) return;
        const from = { x: event.clientX, y: event.clientY };
        pulled = false;
        box.setPointerCapture(event.pointerId);
        box.style.transition = "";
        const move = (e: PointerEvent) => {
          const dx = e.clientX - from.x;
          const dy = e.clientY - from.y;
          if (!held && Math.hypot(dx, dy) < 6) return;
          held = pulled = true;
          // The further it is pulled, the harder it resists.
          const far = Math.hypot(dx, dy);
          const give = 90 / (90 + far);
          box.style.translate = `${dx * give}px ${dy * give}px`;
        };
        const drop = () => {
          box.removeEventListener("pointermove", move);
          box.removeEventListener("pointerup", drop);
          box.removeEventListener("pointercancel", drop);
          if (!held) return;
          held = false;
          box.style.transition = "translate 0.7s cubic-bezier(0.2, 2.2, 0.4, 1)";
          box.style.translate = "0px 0px";
          playSound("whirl");
          start("dizzy");
          showFace("dizzy", 2.5);
          say("Whoa, dizzy…");
        };
        box.addEventListener("pointermove", move);
        box.addEventListener("pointerup", drop);
        box.addEventListener("pointercancel", drop);
      };
      // A pull is not a click.
      const onClick = () => {
        enableMotion();
        if (!pulled) play.current();
        pulled = false;
      };
      box.addEventListener("pointermove", onPet);
      box.addEventListener("pointerenter", onHover);
      box.addEventListener("pointerdown", onGrab);
      box.addEventListener("click", onClick);
      const onTwice = () => setGames(true);
      box.addEventListener("dblclick", onTwice);

      // Pictures and videos dropped anywhere on the profile card.
      const card = box.parentElement!;
      const carries = (event: DragEvent) => event.dataTransfer?.types.includes("Files");
      const onOver = (event: DragEvent) => {
        if (!carries(event)) return;
        event.preventDefault();
        event.stopPropagation();
        eager = true;
        stirred = time;
      };
      const onLeave = (event: DragEvent) => { if (!card.contains(event.relatedTarget as Node | null)) eager = false; };
      const onDrop = (event: DragEvent) => {
        if (!carries(event)) return;
        // Tools listen for drops on the whole window; this one belongs to the robot.
        event.preventDefault();
        event.stopPropagation();
        eager = false;
        const files = [...(event.dataTransfer?.files ?? [])].filter((f) => /^(image|video)\//.test(f.type));
        if (!files.length) return react("sad");
        setBubble("");
        setDropped(files);
        start("like");
      };
      card.addEventListener("dragover", onOver);
      card.addEventListener("dragleave", onLeave);
      card.addEventListener("drop", onDrop);

      const offMood = onRobotMood((mood) => {
        if (mood) react(mood);
        else { stirred = time; say("On it…"); }
      });
      const offSay = onRobotSay(say);
      // Any tool saving a file ends with a click on a download link, whether or not the link is on the page.
      const plainClick = HTMLAnchorElement.prototype.click;
      let saved = 0;
      const celebrate = () => { if (performance.now() - saved > 5000) { saved = performance.now(); react("cheer"); } };
      HTMLAnchorElement.prototype.click = function click(this: HTMLAnchorElement) {
        const download = this.hasAttribute("download");
        plainClick.call(this);
        if (download) celebrate();
      };
      // An error message appearing on the page.
      const alarms = new MutationObserver((changes) => {
        for (const change of changes) for (const node of change.addedNodes) {
          if (node instanceof HTMLElement && (node.matches("[role=alert]") || node.querySelector("[role=alert]")) && node.textContent?.trim()) return react("sad");
        }
      });
      alarms.observe(document.body, { childList: true, subtree: true });
      if (newYear && stored("mcustock_robot_newyear") !== today.toDateString()) {
        keep("mcustock_robot_newyear", today.toDateString());
        window.setTimeout(() => { if (!stopped) { react("cheer"); say("Happy New Year!"); } }, 1500);
      }

      window.addEventListener("pointermove", onPointer, { passive: true });
      window.addEventListener("mcustock-theme-changed", onTheme);
      document.addEventListener("visibilitychange", run);
      still.addEventListener("change", run);
      const paint = new MutationObserver(onTheme);
      paint.observe(document.documentElement, { attributes: true, attributeFilter: ["class", "style", "data-theme-palette", "data-theme-palette-dark", "data-theme-palette-light"] });
      draw();
      run();

      cleanup = () => {
        onNavigate.current = () => undefined;
        cancelAnimationFrame(frame);
        paint.disconnect();
        
        alarms.disconnect();
        offMood();
        offSay();
        HTMLAnchorElement.prototype.click = plainClick;
        box.removeEventListener("pointermove", onPet);
        box.removeEventListener("pointerenter", onHover);
        box.removeEventListener("pointerdown", onGrab);
        box.removeEventListener("click", onClick);
        box.removeEventListener("dblclick", onTwice);
        card.removeEventListener("dragover", onOver);
        card.removeEventListener("dragleave", onLeave);
        card.removeEventListener("drop", onDrop);
        window.removeEventListener("pointermove", onPointer);
        window.removeEventListener("devicemotion", onMotion);
        window.removeEventListener("mcustock-theme-changed", onTheme);
        document.removeEventListener("visibilitychange", run);
        still.removeEventListener("change", run);
        scene.traverse((item) => {
          if (item instanceof THREE.Mesh) { item.geometry.dispose(); (item.material as InstanceType<typeof THREE.Material>).dispose(); }
        });
        renderer.dispose();
        faceTexture.dispose();
        glowMap.dispose();
        sky.dispose();
        maps.normalMap.dispose();
        maps.roughnessMap.dispose();
        renderer.domElement.remove();
      };
    });
    return () => { stopped = true; cleanup(); };
  }, []);

  const video = dropped.some((f) => f.type.startsWith("video/"));
  return (
    <>
      <button ref={host} type="button" data-no-drag className="tm-robot" aria-label="Play with the robot" title="Pet me, chase me, double-click to play a game" />
      {burst ? (
        <span key={burst.key} className={`tm-burst tm-burst-${burst.kind}`} aria-hidden="true">
          {Array.from({ length: burst.kind === "heart" ? 5 : 14 }, (_, i) => <i key={i} style={{ "--i": i } as CSSProperties}>{burst.kind === "heart" ? "♥" : ""}</i>)}
        </span>
      ) : null}
      {bubble && !dropped.length ? <span className="tm-say" role="status">{bubble}</span> : null}
      {games && !dropped.length ? <RobotGames stage={stage} onClose={() => setGames(false)} /> : null}
      {dropped.length ? (
        <div className="tm-ask" role="dialog" aria-label="What should happen with the files?" data-no-drag>
          <p>{dropped.length === 1 ? dropped[0].name : `${dropped.length} files`}</p>
          {video ? null : <button type="button" onClick={() => send("background")}>Remove background</button>}
          <button type="button" onClick={() => send("metadata")}>Get metadata</button>
          {video ? null : <button type="button" onClick={() => send("board")}>Put on my board</button>}
          <button type="button" className="tm-ask-no" onClick={() => setDropped([])}>Never mind</button>
        </div>
      ) : null}
    </>
  );
}

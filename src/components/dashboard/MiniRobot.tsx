"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { useRouter } from "next/navigation";
import { handToTool, onRobotMood, onRobotSay, robotIsBusy, type RobotFiles } from "@/lib/robot";
import { playSound } from "@/lib/sounds";
import { beam, bevelled, occlude, particles, spot, studioSky, surfaceMaps } from "./robot-look";

/**
 * A small 3D robot that lives in the profile card. It looks at the pointer, does tricks, works while the app
 * works, can be petted and pulled about, and takes pictures dropped on it to the right tool.
 */
const TRICKS = { wave: 2.2, spin: 1.3, jump: 1.2, dance: 2.8, no: 1.4, wink: 1.1, dizzy: 2.4, juggle: 3, peek: 2 } as const;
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
  const router = useRouter();
  const [bubble, setBubble] = useState("");
  const [burst, setBurst] = useState<{ kind: "heart" | "confetti"; key: number } | null>(null);
  const [dropped, setDropped] = useState<File[]>([]);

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
      // Drawn once at the largest size and scaled by CSS: resizing the drawing buffer while the card
      // eases between sizes rebuilt it every frame.
      renderer.setSize(76, 76, false);
            // Colour grade: filmic tones, then a touch more punch.
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.12;
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFShadowMap;
      // The picture is shown on a second canvas, where fast moves can leave a fading trail.
      const screen = document.createElement("canvas");
      screen.width = renderer.domElement.width;
      screen.height = renderer.domElement.height;
      screen.style.cssText = "width:100%;height:100%;filter:saturate(1.14) contrast(1.05)";
      const paper = screen.getContext("2d")!;
      box.appendChild(screen);

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 30);
      camera.position.set(0, 0.15, 6.7);
      const sky = studioSky(THREE, renderer);
      scene.environment = sky.texture;
      scene.environmentIntensity = 0.75;
      scene.add(new THREE.HemisphereLight(0xffffff, 0x6b5b95, 0.7));
      const key = new THREE.DirectionalLight(0xffffff, 1.9);
      key.position.set(-1.5, 3.5, 3);
      key.castShadow = true;
      key.shadow.mapSize.set(512, 512);
      key.shadow.radius = 6;
      key.shadow.bias = -0.0015;
      key.shadow.normalBias = 0.03;
      Object.assign(key.shadow.camera, { left: -2, right: 2, top: 2, bottom: -2, near: 1, far: 9 });
      scene.add(key);

      const maps = surfaceMaps(THREE);
      const finish = { ...maps, normalScale: new THREE.Vector2(0.22, 0.22) };
      const shell = new THREE.MeshPhysicalMaterial({ ...finish, color: 0xeef0f8, roughness: 0.38, metalness: 0.08, clearcoat: 0.7, clearcoatRoughness: 0.18 });
      // The same shell, darkened in its corners.
      const shaded = shell.clone();
      shaded.vertexColors = true;
      const trim = new THREE.MeshStandardMaterial({ ...finish, roughness: 0.32, metalness: 0.65 });
      const glass = new THREE.MeshPhysicalMaterial({ color: 0x0b1024, roughness: 0.06, metalness: 0.3, clearcoat: 1, clearcoatRoughness: 0.04 });
      const light = new THREE.MeshBasicMaterial({ color: 0x6ff7ff, toneMapped: false });
      const tint = () => trim.color.set(getComputedStyle(document.documentElement).getPropertyValue("--primary").trim() || "#7c3aed");
      tint();

      const add = <T extends InstanceType<typeof THREE.Object3D>>(parent: InstanceType<typeof THREE.Object3D>, item: T, x = 0, y = 0, z = 0) => {
        item.position.set(x, y, z);
        parent.add(item);
        return item;
      };
      const mesh = (geometry: import("three").BufferGeometry, material: InstanceType<typeof THREE.Material>) => new THREE.Mesh(geometry, material);

      const robot = add(scene, new THREE.Group());
      const head = add(robot, new THREE.Group(), 0, 0.42);
      const between = (from: number, to: number, x: number) => Math.max(0, Math.min(1, (x - from) / (to - from)));
      add(head, mesh(occlude(THREE, new RoundedBoxGeometry(1.75, 1.34, 1.3, 8, 0.46), (_x, y) => 0.55 + 0.45 * between(-0.67, -0.15, y)), shaded));
      // A bevelled rim holds the visor.
      add(head, mesh(new RoundedBoxGeometry(1.46, 0.94, 0.16, 4, 0.075), trim), 0, -0.02, 0.59);
      add(head, mesh(new RoundedBoxGeometry(1.34, 0.82, 0.24, 6, 0.11), glass), 0, -0.02, 0.62);
      for (const side of [-1, 1]) add(head, mesh(bevelled(THREE, 0.23, 0.2, 0.07), trim), side * 0.93).rotation.z = Math.PI / 2;
      add(head, mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.3, 8), trim), 0, 0.8);
      const bulb = add(head, mesh(new THREE.SphereGeometry(0.13, 20, 16), trim), 0, 1);

      // Two eyes, each with an open, a smiling and a dizzy shape.
      const eyes = [-1, 1].map((side) => {
        const eye = add(head, new THREE.Group(), side * 0.3, -0.01, 0.76);
        const open = add(eye, mesh(new THREE.CapsuleGeometry(0.1, 0.14, 6, 14), light));
        const smile = add(eye, mesh(new THREE.TorusGeometry(0.13, 0.045, 10, 24, Math.PI), light), 0, -0.04);
        const swirl = add(eye, mesh(new THREE.TorusGeometry(0.13, 0.04, 10, 24, Math.PI * 1.6), light));
        return { open, smile, swirl };
      });

      add(robot, mesh(occlude(THREE, new RoundedBoxGeometry(1.02, 0.78, 0.8, 8, 0.28), (x, y) => (1 - 0.5 * between(0.02, 0.39, y)) * (1 - 0.2 * between(0.3, 0.51, Math.abs(x)))), shaded), 0, -0.68);
      add(robot, mesh(new THREE.SphereGeometry(0.13, 18, 14), trim), 0, -0.64, 0.38);
      const arms = [-1, 1].map((side) => {
        const arm = add(robot, new THREE.Group(), side * 0.62, -0.46);
        add(arm, mesh(new THREE.CapsuleGeometry(0.13, 0.36, 6, 12), shell), side * 0.05, -0.28);
        add(arm, mesh(new THREE.SphereGeometry(0.17, 16, 14), trim), side * 0.07, -0.62);
        return arm;
      });
      // A hammer for working, and a party hat around New Year.
      const hammer = add(arms[1], new THREE.Group(), 0.1, -0.66, 0.16);
      add(hammer, mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.6, 10), new THREE.MeshStandardMaterial({ color: 0xc98a4b, roughness: 0.6 })), 0, 0.18);
      add(hammer, mesh(new RoundedBoxGeometry(0.46, 0.26, 0.26, 3, 0.06), new THREE.MeshStandardMaterial({ color: 0xaeb8cc, roughness: 0.3, metalness: 0.5 })), 0, 0.52);
      hammer.rotation.z = -1.9;
      hammer.scale.setScalar(1.3);
      hammer.visible = false;
      const today = new Date();
      const newYear = (today.getMonth() === 11 && today.getDate() === 31) || (today.getMonth() === 0 && today.getDate() === 1);
      if (newYear) {
        const hat = add(head, new THREE.Group(), 0.12, 0.98, 0);
        hat.rotation.z = -0.18;
        add(hat, mesh(new THREE.ConeGeometry(0.42, 0.82, 28), new THREE.MeshStandardMaterial({ color: 0xff4f8b, roughness: 0.4 })));
        add(hat, mesh(new THREE.TorusGeometry(0.4, 0.06, 10, 32), new THREE.MeshStandardMaterial({ color: 0xffc533, roughness: 0.4 })), 0, -0.4).rotation.x = Math.PI / 2;
        add(hat, mesh(new THREE.SphereGeometry(0.12, 16, 12), new THREE.MeshStandardMaterial({ color: 0x35c8ff })), 0, 0.46);
        bulb.visible = false;
        camera.position.set(0, 0.34, 7.3);
      }
      // Every solid part throws and catches soft shadows.
      robot.traverse((item) => { if (item instanceof THREE.Mesh && item.material !== light) item.castShadow = item.receiveShadow = true; });

      const soft = spot(THREE);
      const glow = (color: number, size: number, opacity: number, blending: import("three").Blending = THREE.AdditiveBlending) => {
        const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: soft, color, opacity, transparent: true, depthWrite: false, blending, toneMapped: false }));
        sprite.scale.setScalar(size);
        return sprite;
      };
      // Light from behind, the bulb's halo, and the shade the robot throws below.
      add(scene, glow(0x4fd8ff, 3.6, 0.16), 0, 0.2, -1.4);
      const halo = add(bulb, glow(0x8ff4ff, 0.75, 0.5));
      const floor = add(scene, glow(0x000000, 1, 0.45, THREE.NormalBlending), 0, -1.36, -0.2);
      // The scanning light that falls from the visor while it works.
      const ray = add(head, beam(THREE), 0, -0.05, 0.7);
      const bits = particles(THREE, soft);
      scene.add(bits.points);

      const balls = [0, 1, 2].map((i) => add(robot, mesh(new THREE.SphereGeometry(0.14, 16, 12), new THREE.MeshStandardMaterial({ color: [0xff5fa2, 0xffc533, 0x35c8ff][i], roughness: 0.3 }))));

      let time = 0;
      let drawn = 0;
      let blurred = 0;
      let trick: Trick | null = null;
      let began = 0;
      let nextAt = 3;
      let stirred = 0;
      let last = performance.now();
      const look = { x: 0, y: 0 };
      const want = { x: 0, y: 0 };

      const start = (name: Trick) => { trick = name; began = time; stirred = time; };
      play.current = () => { playSound("chirp"); start(NAMES[(NAMES.indexOf(trick as keyof typeof TRICKS) + 1) % NAMES.length]); };
      let held = false;
      let eager = false;
      const say = (text: string) => { if (!robotIsQuiet()) setBubble(text); };
      let spoke = 0;
      /** A reaction to something that happened; the same one is not repeated within a few seconds. */
      const react = (mood: keyof typeof MOODS) => {
        if (trick === mood) return;
        start(mood);
        playSound(mood);
        if (mood === "cheer") { bits.emit("glitter", 30, 0, 0.6); bits.emit("snow", 30, 0, 1.2); }
        if (mood === "love") bits.emit("glitter", 14, 0, 0.5);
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
      };

      const draw = () => {
        if (trick && time - began > LENGTH[trick]) { trick = null; nextAt = time + 3 + Math.random() * 4; }
        const working = !trick && !held && robotIsBusy();
        const asleep = !trick && !working && !held && !eager && time - stirred > SLEEP_AFTER;
        if (!trick && !asleep && !working && !held && !eager && time > nextAt) { const at = stirred; start(NAMES[Math.floor(Math.random() * NAMES.length)]); stirred = at; }
        const p = trick ? (time - began) / LENGTH[trick] : 0;
        const ease = Math.sin(Math.PI * p);

        look.x += (want.x - look.x) * 0.12;
        look.y += (want.y - look.y) * 0.12;
        robot.position.set(0, Math.sin(time * 2.2) * 0.04, 0);
        robot.rotation.set(0, 0, 0);
        head.rotation.set(asleep ? 0.28 : look.y * 0.3, asleep ? 0 : look.x * 0.55, asleep ? 0.14 : 0);
        head.position.y = 0.42;
        arms[0].rotation.set(0, 0, -0.1);
        arms[1].rotation.set(0, 0, 0.1);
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
        eyes.forEach((eye, i) => {
          const happy = trick === "wave" || trick === "dance" || trick === "jump" || trick === "cheer" || trick === "love" || trick === "like" || (trick === "wink" && i === 1);
          eye.smile.visible = happy;
          eye.swirl.visible = trick === "dizzy";
          eye.open.visible = !happy && trick !== "dizzy";
          eye.open.scale.y = asleep || blink ? 0.16 : 1;
          eye.swirl.rotation.z = -time * 9;
        });
        light.color.set(asleep ? 0x3b5a7a : 0x6ff7ff);
        bulb.scale.setScalar(asleep ? 0.85 : 1 + Math.sin(time * (working ? 14 : 5)) * (working ? 0.3 : 0.12));
        halo.material.opacity = asleep ? 0.12 : working ? 0.75 : 0.45;

        const dt = Math.min(0.1, Math.max(0, time - drawn));
        drawn = time;
        // Sparks fly each time the hammer lands.
        if (working && Math.sin(time * 14) > 0.5) bits.emit("spark", 2, 0.75, -0.75, 0.9);
        bits.step(dt);
        const scanning = working || trick === "peek";
        (ray.material as import("three").ShaderMaterial).uniforms.power.value = scanning ? 0.3 + Math.sin(time * 9) * 0.08 : 0;
        ray.rotation.set(-1.15, 0, Math.sin(time * 2.6) * 0.5);
        floor.scale.set(1.9 - robot.position.y, 0.34 - robot.position.y * 0.2, 1);
        floor.position.x = robot.position.x;

        renderer.render(scene, camera);
        // Motion blur: during fast moves the last picture fades instead of vanishing.
        const fast = !still.matches && (trick === "spin" || trick === "jump" || trick === "dance" || trick === "cheer" || trick === "juggle" || held);
        blurred = fast ? 6 : Math.max(0, blurred - 1);
        paper.globalCompositeOperation = "destination-out";
        paper.fillStyle = `rgba(0, 0, 0, ${blurred ? 0.55 : 1})`;
        paper.fillRect(0, 0, screen.width, screen.height);
        paper.globalCompositeOperation = "source-over";
        paper.drawImage(renderer.domElement, 0, 0);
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
      const onPet = (event: PointerEvent) => {
        if (event.buttons) return;
        const way = Math.sign(event.clientX - rub.x);
        if (way && way !== rub.way) rub.turns = [...rub.turns.filter((t) => event.timeStamp - t < 1200), event.timeStamp];
        rub = { x: event.clientX, way: way || rub.way, turns: rub.turns };
        if (rub.turns.length >= 5) { rub.turns = []; react("love"); }
      };
      let pulled = false;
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
          say("Whoa, dizzy…");
        };
        box.addEventListener("pointermove", move);
        box.addEventListener("pointerup", drop);
        box.addEventListener("pointercancel", drop);
      };
      // A pull is not a click.
      const onClick = () => { if (!pulled) play.current(); pulled = false; };
      box.addEventListener("pointermove", onPet);
      box.addEventListener("pointerdown", onGrab);
      box.addEventListener("click", onClick);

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
      paint.observe(document.documentElement, { attributes: true, attributeFilter: ["class", "style", "data-palette"] });
      draw();
      run();

      cleanup = () => {
        cancelAnimationFrame(frame);
        paint.disconnect();
        
        alarms.disconnect();
        offMood();
        offSay();
        HTMLAnchorElement.prototype.click = plainClick;
        box.removeEventListener("pointermove", onPet);
        box.removeEventListener("pointerdown", onGrab);
        box.removeEventListener("click", onClick);
        card.removeEventListener("dragover", onOver);
        card.removeEventListener("dragleave", onLeave);
        card.removeEventListener("drop", onDrop);
        window.removeEventListener("pointermove", onPointer);
        window.removeEventListener("mcustock-theme-changed", onTheme);
        document.removeEventListener("visibilitychange", run);
        still.removeEventListener("change", run);
        scene.traverse((item) => {
          if (item instanceof THREE.Mesh || item instanceof THREE.Points) item.geometry.dispose();
          if (item instanceof THREE.Mesh || item instanceof THREE.Points || item instanceof THREE.Sprite) (item.material as InstanceType<typeof THREE.Material>).dispose();
        });
        [soft, maps.normalMap, maps.roughnessMap, sky].forEach((thing) => thing.dispose());
        renderer.dispose();
        screen.remove();
      };
    });
    return () => { stopped = true; cleanup(); };
  }, []);

  const video = dropped.some((f) => f.type.startsWith("video/"));
  return (
    <>
      <button ref={host} type="button" data-no-drag className="tm-robot" aria-label="Play with the robot" title="Pet me, pull me, or drop a picture on me" />
      {burst ? (
        <span key={burst.key} className={`tm-burst tm-burst-${burst.kind}`} aria-hidden="true">
          {Array.from({ length: burst.kind === "heart" ? 5 : 14 }, (_, i) => <i key={i} style={{ "--i": i } as CSSProperties}>{burst.kind === "heart" ? "♥" : ""}</i>)}
        </span>
      ) : null}
      {bubble && !dropped.length ? <span className="tm-say" role="status">{bubble}</span> : null}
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

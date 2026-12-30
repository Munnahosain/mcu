"use client";

import { useEffect, useRef } from "react";

/** A small 3D robot that lives in the profile card. It looks at the pointer and does a trick now and then. */
const TRICKS = { wave: 2.2, spin: 1.3, jump: 1.2, dance: 2.8, no: 1.4, wink: 1.1, dizzy: 2.4, juggle: 3, peek: 2 } as const;
type Trick = keyof typeof TRICKS;
const NAMES = Object.keys(TRICKS) as Trick[];
const SLEEP_AFTER = 45;

export default function MiniRobot() {
  const host = useRef<HTMLButtonElement>(null);
  const play = useRef<() => void>(() => undefined);

  useEffect(() => {
    let stopped = false;
    let cleanup = () => {};
    void Promise.all([import("three"), import("three/examples/jsm/geometries/RoundedBoxGeometry.js")]).then(([THREE, { RoundedBoxGeometry }]) => {
      const box = host.current;
      if (stopped || !box) return;
      let renderer: InstanceType<typeof THREE.WebGLRenderer>;
      try { renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: "low-power" }); } catch { return; }
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      renderer.setSize(box.clientWidth, box.clientHeight);
      box.appendChild(renderer.domElement);
      // The card is bigger on some pages than on others.
      const fit = new ResizeObserver(() => { if (box.clientWidth) renderer.setSize(box.clientWidth, box.clientHeight); });
      fit.observe(box);

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(28, box.clientWidth / box.clientHeight, 0.1, 30);
      camera.position.set(0, 0.15, 6.7);
      scene.add(new THREE.HemisphereLight(0xffffff, 0x6b5b95, 2.1));
      const key = new THREE.DirectionalLight(0xffffff, 1.8);
      key.position.set(-2, 3, 4);
      scene.add(key);

      const shell = new THREE.MeshStandardMaterial({ color: 0xf4f5fb, roughness: 0.28, metalness: 0.12 });
      const trim = new THREE.MeshStandardMaterial({ roughness: 0.35, metalness: 0.2 });
      const glass = new THREE.MeshStandardMaterial({ color: 0x141a33, roughness: 0.12, metalness: 0.45 });
      const light = new THREE.MeshBasicMaterial({ color: 0x6ff7ff });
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
      add(head, mesh(new RoundedBoxGeometry(1.75, 1.34, 1.3, 5, 0.46), shell));
      add(head, mesh(new RoundedBoxGeometry(1.34, 0.82, 0.24, 4, 0.11), glass), 0, -0.02, 0.6);
      for (const side of [-1, 1]) add(head, mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.2, 24), trim), side * 0.93).rotation.z = Math.PI / 2;
      add(head, mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.3, 8), trim), 0, 0.8);
      const bulb = add(head, mesh(new THREE.SphereGeometry(0.13, 20, 16), trim), 0, 1);

      // Two eyes, each with an open, a smiling and a dizzy shape.
      const eyes = [-1, 1].map((side) => {
        const eye = add(head, new THREE.Group(), side * 0.3, -0.01, 0.74);
        const open = add(eye, mesh(new THREE.CapsuleGeometry(0.1, 0.14, 6, 14), light));
        const smile = add(eye, mesh(new THREE.TorusGeometry(0.13, 0.045, 10, 24, Math.PI), light), 0, -0.04);
        const swirl = add(eye, mesh(new THREE.TorusGeometry(0.13, 0.04, 10, 24, Math.PI * 1.6), light));
        return { open, smile, swirl };
      });

      add(robot, mesh(new RoundedBoxGeometry(1.02, 0.78, 0.8, 4, 0.28), shell), 0, -0.68);
      add(robot, mesh(new THREE.SphereGeometry(0.13, 18, 14), trim), 0, -0.64, 0.38);
      const arms = [-1, 1].map((side) => {
        const arm = add(robot, new THREE.Group(), side * 0.62, -0.46);
        add(arm, mesh(new THREE.CapsuleGeometry(0.13, 0.36, 6, 12), shell), side * 0.05, -0.28);
        add(arm, mesh(new THREE.SphereGeometry(0.17, 16, 14), trim), side * 0.07, -0.62);
        return arm;
      });
      const balls = [0, 1, 2].map((i) => add(robot, mesh(new THREE.SphereGeometry(0.14, 16, 12), new THREE.MeshStandardMaterial({ color: [0xff5fa2, 0xffc533, 0x35c8ff][i], roughness: 0.3 }))));

      let time = 0;
      let trick: Trick | null = null;
      let began = 0;
      let nextAt = 3;
      let stirred = 0;
      let last = performance.now();
      const look = { x: 0, y: 0 };
      const want = { x: 0, y: 0 };

      const start = (name: Trick) => { trick = name; began = time; stirred = time; };
      play.current = () => start(NAMES[(NAMES.indexOf(trick ?? "peek") + 1) % NAMES.length]);

      const onPointer = (event: PointerEvent) => {
        const at = box.getBoundingClientRect();
        want.x = Math.max(-1, Math.min(1, (event.clientX - (at.left + at.width / 2)) / 420));
        want.y = Math.max(-1, Math.min(1, (event.clientY - (at.top + at.height / 2)) / 420));
        stirred = time;
      };

      const draw = () => {
        if (trick && time - began > TRICKS[trick]) { trick = null; nextAt = time + 3 + Math.random() * 4; }
        const asleep = !trick && time - stirred > SLEEP_AFTER;
        if (!trick && !asleep && time > nextAt) { const at = stirred; start(NAMES[Math.floor(Math.random() * NAMES.length)]); stirred = at; }
        const p = trick ? (time - began) / TRICKS[trick] : 0;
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
        }

        const blink = time % 3.4 < 0.12;
        eyes.forEach((eye, i) => {
          const happy = trick === "wave" || trick === "dance" || trick === "jump" || (trick === "wink" && i === 1);
          eye.smile.visible = happy;
          eye.swirl.visible = trick === "dizzy";
          eye.open.visible = !happy && trick !== "dizzy";
          eye.open.scale.y = asleep || blink ? 0.16 : 1;
          eye.swirl.rotation.z = -time * 9;
        });
        light.color.set(asleep ? 0x3b5a7a : 0x6ff7ff);
        bulb.scale.setScalar(asleep ? 0.85 : 1 + Math.sin(time * 5) * 0.12);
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
        fit.disconnect();
        window.removeEventListener("pointermove", onPointer);
        window.removeEventListener("mcustock-theme-changed", onTheme);
        document.removeEventListener("visibilitychange", run);
        still.removeEventListener("change", run);
        scene.traverse((item) => {
          if (item instanceof THREE.Mesh) { item.geometry.dispose(); (item.material as InstanceType<typeof THREE.Material>).dispose(); }
        });
        renderer.dispose();
        renderer.domElement.remove();
      };
    });
    return () => { stopped = true; cleanup(); };
  }, []);

  return <button ref={host} type="button" data-no-drag className="tm-robot" onClick={() => play.current()} aria-label="Play with the robot" />;
}

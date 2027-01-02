"use client";

import Script from "next/script";
import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { handToTool, onRobotMood, onRobotSay, type RobotFiles } from "@/lib/robot";
import { soundIsOn } from "@/lib/sounds";
import RobotGames, { OPEN_GAMES, type RobotStage } from "./RobotGames";

type TinyRobot = {
  ready: Promise<unknown>;
  play: (name: string, seconds?: number) => void;
  moods: () => string[];
  setSound: (enabled: boolean) => void;
  destroy: () => void;
};

declare global {
  interface Window {
    TinyRobot?: { create: (host: HTMLElement, options: { model: string }) => TinyRobot };
  }
}

const QUIET_KEY = "mcustock_robot_quiet";
const stored = (key: string) => { try { return localStorage.getItem(key); } catch { return null; } };
const keep = (key: string, value: string) => { try { localStorage.setItem(key, value); } catch { /* private window */ } };

export const robotIsQuiet = () => stored(QUIET_KEY) === "1";
export const setRobotQuiet = (quiet: boolean) => keep(QUIET_KEY, quiet ? "1" : "0");

export default function MiniRobot() {
  const host = useRef<HTMLButtonElement>(null);
  const instance = useRef<TinyRobot | null>(null);
  const stage = useRef<RobotStage>(() => undefined);
  const [scriptReady, setScriptReady] = useState(false);
  const [bubble, setBubble] = useState("");
  const [burst, setBurst] = useState<{ kind: "heart" | "confetti"; key: number } | null>(null);
  const [dropped, setDropped] = useState<File[]>([]);
  const [games, setGames] = useState(false);
  const router = useRouter();
  const pathname = usePathname();

  const play = useCallback((name: string, seconds?: number) => {
    const robot = instance.current;
    if (!robot) return;
    const available = robot.moods();
    robot.play(available.includes(name) ? name : "neutral", seconds);
  }, []);

  const mountRobot = useCallback(() => {
    if (!host.current || instance.current || !window.TinyRobot) return;
    try {
      const robot = window.TinyRobot.create(host.current, { model: "/tiny-robot/robot.glb" });
      instance.current = robot;
      robot.setSound(soundIsOn());
      void robot.ready.catch((error) => console.error("Tiny Robot model failed to load", error));
    } catch (error) {
      console.error("Tiny Robot failed to initialize", error);
    }
  }, []);

  useEffect(() => {
    if (scriptReady) mountRobot();
    return () => {
      instance.current?.destroy();
      instance.current = null;
    };
  }, [mountRobot, scriptReady]);

  useEffect(() => {
    const syncSound = () => instance.current?.setSound(soundIsOn());
    window.addEventListener("mcustock-sound-setting-changed", syncSound);
    return () => window.removeEventListener("mcustock-sound-setting-changed", syncSound);
  }, []);

  useEffect(() => {
    const open = () => setGames(true);
    window.addEventListener(OPEN_GAMES, open);
    return () => window.removeEventListener(OPEN_GAMES, open);
  }, []);

  useEffect(() => {
    if (pathname) play("hello");
  }, [pathname, play]);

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
    const offMood = onRobotMood((mood) => {
      if (!mood) { setBubble("On it…"); return; }
      const mapped = mood === "cheer" ? "happy" : mood;
      play(mapped);
      if (mood === "cheer") setBurst({ kind: "confetti", key: Date.now() });
      if (mood === "like") setBurst({ kind: "heart", key: Date.now() });
      if (!robotIsQuiet() && mood !== "like") setBubble(mood === "sad" ? "Oh no, that did not work." : "Done!");
    });
    const offSay = onRobotSay((text) => { if (!robotIsQuiet()) setBubble(text); });
    return () => { offMood(); offSay(); };
  }, [play]);

  useEffect(() => {
    stage.current = ({ show, mood }) => {
      const gameMoods = { rock: "cool", paper: "idea", scissors: "wink", wait: "thinking", go: "excited", left: "search", right: "peek" };
      const name = mood === "cheer" ? "happy" : mood === "like" ? "love" : mood ?? (show ? gameMoods[show] : undefined) ?? "neutral";
      play(name);
    };
  }, [play]);

  const send = (tool: RobotFiles) => {
    handToTool(tool, dropped);
    setDropped([]);
    router.push(tool === "background" ? "/dashboard/bg-remover" : tool === "metadata" ? "/dashboard/generator" : "/dashboard");
  };

  const video = dropped.some((file) => file.type.startsWith("video/"));
  const handleDrop: React.DragEventHandler<HTMLButtonElement> = (event) => {
    if (!event.dataTransfer.types.includes("Files")) return;
    event.preventDefault();
    event.stopPropagation();
    const files = [...event.dataTransfer.files].filter((file) => /^(image|video)\//.test(file.type));
    if (files.length) setDropped(files);
    else play("sad");
  };

  return (
    <>
      <Script
        src="/tiny-robot/tiny-robot.js"
        strategy="afterInteractive"
        onReady={() => { setScriptReady(true); mountRobot(); }}
        onError={(event) => console.error("Tiny Robot script failed to load", event)}
      />
      <button
        ref={host}
        type="button"
        data-no-drag
        className="tm-robot"
        aria-label="Play with the robot"
        title="Pet me, double-click to play a game, or drop a picture"
        onClick={() => play("happy")}
        onDoubleClick={() => setGames(true)}
        onDrop={handleDrop}
        onDragOver={(event) => { if (event.dataTransfer.types.includes("Files")) event.preventDefault(); }}
      />
      {burst ? <span key={burst.key} className={`tm-burst tm-burst-${burst.kind}`} aria-hidden="true">{Array.from({ length: burst.kind === "heart" ? 5 : 14 }, (_, index) => <i key={index} style={{ "--i": index } as React.CSSProperties}>{burst.kind === "heart" ? "♥" : ""}</i>)}</span> : null}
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

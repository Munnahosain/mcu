"use client";

// Three quick games with the little robot. The panel holds the buttons; the robot's screen plays its part.
import { useEffect, useRef, useState, type RefObject } from "react";
import type { RobotScreen } from "@/lib/robot-eye-display";
import { rpsResult, type Hand } from "@/lib/robot-games";

export const OPEN_GAMES = "mcustock-robot-games";
export type RobotStage = (play: { show?: RobotScreen; mood?: "cheer" | "sad" | "like" }) => void;

type Game = "rps" | "side" | "quick";
const HANDS: Hand[] = ["rock", "paper", "scissors"];
const pickOne = <T,>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)];

export default function RobotGames({ stage, onClose }: { stage: RefObject<RobotStage>; onClose: () => void }) {
  const [game, setGame] = useState<Game>("rps");
  const [note, setNote] = useState("Pick your hand.");
  const [score, setScore] = useState({ you: 0, robot: 0 });
  const [waiting, setWaiting] = useState<"idle" | "wait" | "go">("idle");
  const timer = useRef(0);
  const since = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const point = (won: boolean | null, show: RobotScreen, line: string) => {
    if (won !== null) setScore((s) => (won ? { ...s, you: s.you + 1 } : { ...s, robot: s.robot + 1 }));
    // The robot is happy when it wins.
    stage.current({ show, mood: won === null ? "like" : won ? "sad" : "cheer" });
    setNote(line);
  };

  const hand = (yours: Hand) => {
    const theirs = pickOne(HANDS);
    const result = rpsResult(yours, theirs);
    point(result === "draw" ? null : result === "win", theirs, result === "draw" ? `Both ${theirs}. Again!` : `I had ${theirs}. ${result === "win" ? "You win!" : "I win!"}`);
  };

  const side = (guess: "left" | "right") => {
    const way = pickOne(["left", "right"] as const);
    point(guess === way, way, guess === way ? "You read my mind!" : "Wrong way!");
  };

  const quick = () => {
    if (waiting === "idle") {
      setWaiting("wait");
      setNote("Wait for green…");
      stage.current({ show: "wait" });
      timer.current = window.setTimeout(() => {
        since.current = performance.now();
        setWaiting("go");
        setNote("Now!");
        stage.current({ show: "go" });
      }, 900 + Math.random() * 1300);
      return;
    }
    window.clearTimeout(timer.current);
    const ms = Math.round(performance.now() - since.current);
    setWaiting("idle");
    if (waiting === "wait") point(false, "wait", "Too early!");
    else point(ms < 400, "go", `${ms} ms. ${ms < 400 ? "Fast!" : "I was faster."}`);
  };

  const choose = (next: Game) => {
    window.clearTimeout(timer.current);
    setWaiting("idle");
    setGame(next);
    setNote(next === "rps" ? "Pick your hand." : next === "side" ? "Which way will I point?" : "Press Start, then hit it on green.");
  };

  return (
    <div className="tm-ask tm-games" role="dialog" aria-label="Games" data-no-drag onKeyDown={(e) => { if (e.key === "Escape") onClose(); }}>
      <div role="group" aria-label="Choose a game">
        {([["rps", "Hands"], ["side", "Which way"], ["quick", "Reflex"]] as const).map(([id, label]) => (
          <button key={id} type="button" aria-pressed={game === id} onClick={() => choose(id)}>{label}</button>
        ))}
      </div>
      <p role="status">{note}</p>
      <div>
        {game === "rps" ? HANDS.map((h) => <button key={h} type="button" onClick={() => hand(h)}>{h[0].toUpperCase() + h.slice(1)}</button>)
          : game === "side" ? (["left", "right"] as const).map((w) => <button key={w} type="button" onClick={() => side(w)}>{w === "left" ? "Left" : "Right"}</button>)
          : <button type="button" onClick={quick}>{waiting === "idle" ? "Start" : "Hit!"}</button>}
      </div>
      <p className="tm-score">You {score.you} · Me {score.robot}</p>
      <button type="button" className="tm-ask-no" onClick={onClose}>Close</button>
    </div>
  );
}

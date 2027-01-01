export type Hand = "rock" | "paper" | "scissors";

const BEATS: Record<Hand, Hand> = { rock: "scissors", paper: "rock", scissors: "paper" };

/** The result for the person playing the first hand. */
export function rpsResult(you: Hand, robot: Hand): "win" | "lose" | "draw" {
  if (you === robot) return "draw";
  return BEATS[you] === robot ? "win" : "lose";
}

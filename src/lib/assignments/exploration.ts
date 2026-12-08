export const EXPLORATION_HEARTBEAT_MS = 10_000;
export const EXPLORATION_IDLE_MS = 60_000;

export type ExplorationEvent = {
  segmentId: string;
  sequence: number;
  event: "pulse" | "stop";
  engaged: boolean;
};

export function isExplorationStatus(value: unknown): value is "tracking" | "interaction_required" | "review" {
  return value === "tracking" || value === "interaction_required" || value === "review";
}

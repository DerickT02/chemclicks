"use client";

import { useRouter } from "next/navigation";
import { useEffect, useEffectEvent, useRef, type ReactNode } from "react";
import {
  EXPLORATION_HEARTBEAT_MS,
  EXPLORATION_IDLE_MS,
  isExplorationStatus,
  type ExplorationEvent,
} from "@/lib/assignments/exploration";

type Segment = { id: string; sequence: number; pending: boolean; disconnected: boolean };

type Props = {
  assignmentId: string;
  reviewOnly: boolean;
  explorationSaved: boolean;
  children: ReactNode;
};

const ACTIVITY_EVENTS = ["pointerdown", "pointermove", "keydown", "wheel"] as const;

export default function AssignedExploration({ assignmentId, reviewOnly, explorationSaved, children }: Props) {
  const explorer = useRef<HTMLElement>(null);
  const router = useRouter();
  const readExplorationSaved = useEffectEvent(() => explorationSaved);

  useEffect(() => {
    if (reviewOnly) return;
    const endpoint = `/student/assignments/${encodeURIComponent(assignmentId)}/exploration`;
    let mode: "tracking" | "interaction_required" | "review" = "tracking";
    let segment: Segment | null = null;
    let lastActivity = performance.now();
    let idleTimer: ReturnType<typeof setTimeout> | undefined;
    let pagePresent = true;
    let focused = document.hasFocus();
    let engaged = false;
    let engagementSaved = readExplorationSaved();

    function send(stream: Segment, event: ExplorationEvent["event"], usedExplorer: boolean) {
      const body: ExplorationEvent = {
        segmentId: stream.id,
        sequence: ++stream.sequence,
        event,
        engaged: usedExplorer,
      };
      return fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        keepalive: event === "stop",
        signal: event === "pulse" ? AbortSignal.timeout(EXPLORATION_HEARTBEAT_MS) : undefined,
      });
    }

    function clearSegment() {
      const stream = segment;
      segment = null;
      clearTimeout(idleTimer);
      return stream;
    }

    function pause() {
      const stream = clearSegment();
      // Invalidate this stream before sending: a slow response cannot restart
      // it. Keepalive also covers SPA unmount and a page entering the bfcache.
      if (stream) void send(stream, "stop", false).catch(() => {});
    }

    function available() {
      return pagePresent && focused && document.visibilityState === "visible" && navigator.onLine;
    }

    function checkIdle() {
      clearTimeout(idleTimer);
      const remaining = EXPLORATION_IDLE_MS - (performance.now() - lastActivity);
      if (remaining <= 0) pause();
      else if (segment) idleTimer = setTimeout(checkIdle, remaining);
    }

    function pulse() {
      if (mode === "review" || !available()
        || performance.now() - lastActivity >= EXPLORATION_IDLE_MS
        || (mode === "interaction_required" && !engaged)) return;
      if (!segment || segment.disconnected) {
        segment = { id: crypto.randomUUID(), sequence: 0, pending: false, disconnected: false };
        checkIdle();
      }
      const stream = segment;
      if (!stream || stream.pending) return;
      stream.pending = true;
      const usedExplorer = engaged && !engagementSaved;

      void send(stream, "pulse", usedExplorer).then(async (response) => {
        if (response.status === 401 || response.status === 403) return null;
        if (!response.ok) throw new Error("Exploration could not be saved");
        const receipt: { status?: unknown } = await response.json();
        if (!isExplorationStatus(receipt.status)) throw new Error("Invalid exploration receipt");
        return receipt.status;
      }).then((status) => {
        if (segment !== stream) return;
        stream.pending = false;
        mode = status ?? "review";
        if (mode !== "tracking") clearSegment();
        if (usedExplorer && (status === "tracking" || status === "review")) {
          engagementSaved = true;
          if (!readExplorationSaved()) router.refresh();
        }
        // An interaction may have occurred while the first pulse was in flight.
        if (engaged && !engagementSaved && !usedExplorer) pulse();
      }).catch(() => {
        stream.pending = false;
        stream.disconnected = true;
      });
    }

    function wake() {
      if (!available()) return;
      lastActivity = performance.now();
      pulse();
    }

    function activity(event: Event) {
      if (!available() || mode === "review") return;
      if (performance.now() - lastActivity >= EXPLORATION_IDLE_MS) pause();
      lastActivity = performance.now();
      const usedExplorer = event.type !== "pointermove"
        && event.target instanceof Node && explorer.current?.contains(event.target);
      if (usedExplorer && !engagementSaved) {
        engaged = true;
        if (!segment?.disconnected) pulse();
      } else if (!segment && mode === "tracking") {
        pulse();
      }
    }

    function visibility() {
      if (available()) wake();
      else pause();
    }
    function pageHide() {
      pagePresent = false;
      pause();
    }
    function pageShow() {
      pagePresent = true;
      focused = document.hasFocus();
      wake();
    }
    function blur() {
      focused = false;
      pause();
    }
    function focus() {
      focused = true;
      wake();
    }

    // Defer the first request so StrictMode's setup/cleanup replay doesn't
    // create a visit, and so rendering or prefetching never starts one.
    const firstPulse = setTimeout(wake, 0);
    const heartbeat = setInterval(pulse, EXPLORATION_HEARTBEAT_MS);
    document.addEventListener("visibilitychange", visibility);
    for (const event of ACTIVITY_EVENTS) document.addEventListener(event, activity, { capture: true, passive: true });
    window.addEventListener("pagehide", pageHide);
    window.addEventListener("pageshow", pageShow);
    window.addEventListener("blur", blur);
    window.addEventListener("focus", focus);
    window.addEventListener("offline", pause);
    window.addEventListener("online", wake);
    return () => {
      clearTimeout(firstPulse);
      clearInterval(heartbeat);
      document.removeEventListener("visibilitychange", visibility);
      for (const event of ACTIVITY_EVENTS) document.removeEventListener(event, activity, true);
      window.removeEventListener("pagehide", pageHide);
      window.removeEventListener("pageshow", pageShow);
      window.removeEventListener("blur", blur);
      window.removeEventListener("focus", focus);
      window.removeEventListener("offline", pause);
      window.removeEventListener("online", wake);
      pause();
    };
  }, [assignmentId, reviewOnly, router]);

  return <section ref={explorer} aria-label="Interactive exercise" className="rounded-xl border border-border bg-card p-6">{children}</section>;
}

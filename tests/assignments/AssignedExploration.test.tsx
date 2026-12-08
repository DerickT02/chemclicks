/** @vitest-environment jsdom */
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { StrictMode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import AssignedExploration from "@/components/assignments/AssignedExploration";
import AssignmentAccess from "@/components/assignments/AssignmentAccess";
import { EXPLORATION_HEARTBEAT_MS, EXPLORATION_IDLE_MS, type ExplorationEvent } from "@/lib/assignments/exploration";

const assignmentId = "assignment-a";
const fetchMock = vi.fn<typeof fetch>();
const refresh = vi.fn();
const router = { refresh };
vi.mock("next/navigation", () => ({ useRouter: () => router }));
const receipt = (status = "tracking") => Response.json({ status });
const events = () => fetchMock.mock.calls.map(([, options]) => JSON.parse(String(options?.body)) as ExplorationEvent);
const exercise = (reviewOnly = false, explorationSaved = false) => <AssignedExploration
  assignmentId={assignmentId} reviewOnly={reviewOnly} explorationSaved={explorationSaved}
>
  <button>Explore</button>
</AssignedExploration>;
const advance = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
let visibility: DocumentVisibilityState;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "Date", "performance"] });
  refresh.mockReset();
  visibility = "visible";
  vi.spyOn(document, "visibilityState", "get").mockImplementation(() => visibility);
  vi.spyOn(document, "hasFocus").mockReturnValue(true);
  vi.stubGlobal("fetch", fetchMock.mockReset().mockImplementation(async () => receipt()));
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("automatic exploration lifecycle", () => {
  it("mounts under StrictMode with one visit, then flushes on SPA unmount", async () => {
    const view = render(<StrictMode>{exercise()}</StrictMode>);
    expect(screen.getByRole("button", { name: "Explore" })).toBeTruthy();
    expect(events()).toEqual([]);
    await advance(0);
    await advance(EXPLORATION_HEARTBEAT_MS);
    view.unmount();

    expect(events()).toEqual([
      { segmentId: expect.any(String), sequence: 1, event: "pulse", engaged: false },
      { segmentId: events()[0].segmentId, sequence: 2, event: "pulse", engaged: false },
      { segmentId: events()[0].segmentId, sequence: 3, event: "stop", engaged: false },
    ]);
    expect(fetchMock.mock.calls[2]).toEqual([
      `/student/assignments/${assignmentId}/exploration`, expect.objectContaining({ method: "POST", keepalive: true }),
    ]);
    await advance(EXPLORATION_IDLE_MS);
    expect(events()).toHaveLength(3);
  });

  it("does not start hidden, and resumes with fresh streams after tab switches and bfcache restores", async () => {
    visibility = "hidden";
    render(exercise());
    await advance(EXPLORATION_HEARTBEAT_MS);
    expect(events()).toEqual([]);
    visibility = "visible";
    fireEvent(document, new Event("visibilitychange"));
    await advance(0);
    fireEvent(window, new Event("pagehide"));
    visibility = "hidden";
    fireEvent(document, new Event("visibilitychange"));
    await advance(3_600_000);
    expect(events().map((event) => event.event)).toEqual(["pulse", "stop"]);
    visibility = "visible";
    fireEvent(window, new Event("pageshow"));
    await advance(0);
    visibility = "hidden";
    fireEvent(document, new Event("visibilitychange"));
    expect(events().map((event) => event.event)).toEqual(["pulse", "stop", "pulse", "stop"]);
    expect(events()[2].segmentId).not.toBe(events()[0].segmentId);
    expect(events()[2].sequence).toBe(1);
  });

  it("stops exactly on idle and blur, then resumes on use or focus", async () => {
    render(exercise());
    await advance(EXPLORATION_IDLE_MS - 1);
    expect(events().at(-1)?.event).toBe("pulse");
    await advance(1);
    expect(events().at(-1)?.event).toBe("stop");
    const idleStream = events().at(-1)?.segmentId;
    await advance(3 * EXPLORATION_HEARTBEAT_MS);
    expect(events().at(-1)?.event).toBe("stop");
    fireEvent.pointerDown(screen.getByRole("button", { name: "Explore" }));
    expect(events().at(-1)).toMatchObject({ event: "pulse", sequence: 1, engaged: true });
    expect(events().at(-1)?.segmentId).not.toBe(idleStream);
    await advance(0);
    fireEvent(window, new Event("blur"));
    expect(events().at(-1)?.event).toBe("stop");
    await advance(EXPLORATION_HEARTBEAT_MS);
    expect(events().at(-1)?.event).toBe("stop");
    fireEvent(window, new Event("focus"));
    expect(events().at(-1)).toMatchObject({ event: "pulse", sequence: 1, engaged: false });
  });

  it("uses a new stream after failed delivery and ignores a response from a stopped visit", async () => {
    fetchMock.mockRejectedValueOnce(new Error("disconnected"));
    let previousVisit: (response: Response) => void = () => {};
    fetchMock.mockImplementationOnce(() => new Promise((resolve) => { previousVisit = resolve; }));
    render(exercise());
    await advance(EXPLORATION_HEARTBEAT_MS);
    expect(events()[1].segmentId).not.toBe(events()[0].segmentId);
    fireEvent(window, new Event("pagehide"));
    fireEvent(window, new Event("pageshow"));
    await act(async () => { previousVisit(receipt("review")); });
    await advance(EXPLORATION_HEARTBEAT_MS);
    expect(events().map((event) => event.event)).toEqual(["pulse", "pulse", "stop", "pulse", "pulse"]);
    expect(events()[4].segmentId).toBe(events()[3].segmentId);
  });

  it("stops after a quiz starts elsewhere, and only exercise input can save missing participation", async () => {
    fetchMock.mockResolvedValueOnce(receipt("interaction_required"));
    render(<>{exercise()}<button>Take quiz</button></>);
    await advance(0);
    expect(events().map((event) => event.event)).toEqual(["pulse"]);
    expect(refresh).not.toHaveBeenCalled();
    fireEvent.keyDown(screen.getByRole("button", { name: "Take quiz" }), { key: "Enter" });
    await advance(2 * EXPLORATION_HEARTBEAT_MS);
    expect(events()).toHaveLength(1);
    fetchMock.mockResolvedValueOnce(receipt("review"));
    fireEvent.keyDown(screen.getByRole("button", { name: "Explore" }), { key: "Enter" });
    expect(events().at(-1)).toMatchObject({ event: "pulse", sequence: 1, engaged: true });
    await advance(0);
    await advance(2 * EXPLORATION_HEARTBEAT_MS);
    expect(events().map((event) => event.event)).toEqual(["pulse", "pulse"]);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("clears timing on review without posting stop, even on unmount", async () => {
    fetchMock.mockResolvedValueOnce(receipt("review"));
    const view = render(exercise());
    await advance(0);
    view.unmount();
    expect(events().map((event) => event.event)).toEqual(["pulse"]);
    expect(refresh).not.toHaveBeenCalled();
  });

  it.each([401, 403])("does not post stop or refresh after a %s even on an engaged pulse", async (status) => {
    const view = render(exercise());
    await advance(0);
    fetchMock.mockResolvedValueOnce(new Response(null, { status }));
    fireEvent.pointerDown(screen.getByRole("button", { name: "Explore" }));
    expect(events()[1]).toMatchObject({ event: "pulse", engaged: true });
    await advance(2 * EXPLORATION_HEARTBEAT_MS);
    view.unmount();
    expect(events().map((event) => event.event)).toEqual(["pulse", "pulse"]);
    expect(refresh).not.toHaveBeenCalled();
  });

  it("refreshes once after confirmed participation without restarting the visit", async () => {
    const view = render(exercise());
    await advance(0);
    fireEvent.pointerDown(screen.getByRole("button", { name: "Explore" }));
    expect(events()[1]).toMatchObject({ event: "pulse", engaged: true });
    expect(refresh).not.toHaveBeenCalled();
    await advance(0);
    expect(refresh).toHaveBeenCalledTimes(1);
    view.rerender(exercise(false, true));
    fireEvent.pointerDown(screen.getByRole("button", { name: "Explore" }));
    await advance(EXPLORATION_HEARTBEAT_MS);
    expect(events()).toHaveLength(3);
    expect(events()[2]).toMatchObject({ segmentId: events()[0].segmentId, event: "pulse", engaged: false });
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("keeps timing without refreshing if participation was already saved on render", async () => {
    render(exercise(false, true));
    await advance(0);
    fireEvent.pointerDown(screen.getByRole("button", { name: "Explore" }));
    await advance(EXPLORATION_HEARTBEAT_MS);
    expect(events()).toHaveLength(2);
    expect(events().every((event) => event.event === "pulse" && !event.engaged)).toBe(true);
    expect(refresh).not.toHaveBeenCalled();
  });

  it("flushes at the deadline when AssignmentAccess unmounts the exercise", async () => {
    const closesAt = new Date(Date.now() + 5_000).toISOString();
    render(<AssignmentAccess closesAt={closesAt}>{exercise()}</AssignmentAccess>);
    await advance(4_999);
    expect(events().map((event) => event.event)).toEqual(["pulse"]);
    await advance(1);
    expect(screen.queryByRole("button", { name: "Explore" })).toBeNull();
    expect(events().map((event) => event.event)).toEqual(["pulse", "stop"]);
  });

  it("does not start new timing for completed work", async () => {
    render(exercise(true));
    fireEvent.pointerDown(screen.getByRole("button", { name: "Explore" }));
    await advance(EXPLORATION_IDLE_MS);
    expect(events()).toEqual([]);
  });
});

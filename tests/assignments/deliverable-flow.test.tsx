import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { ACTIVITY_REGISTRY, canAssignActivity } from "@/lib/activities/registry";
import type { ActivityType } from "@/lib/db/activities";

const mocks = vi.hoisted(() => ({
  type: "lewis_diagram", insert: vi.fn(), assignments: vi.fn(), attempts: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn() }),
  redirect: () => { throw new Error("Unexpected redirect"); },
  notFound: () => { throw new Error("Unexpected not-found"); },
}));
vi.mock("@/lib/server/teacher", () => ({ requireTeacherId: async () => "teacher" }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({
  auth: { getUser: async () => ({ data: { user: { id: "teacher" } }, error: null }) },
  from: (table: string) => {
    const chain = { select: () => chain, eq: () => chain,
      maybeSingle: async () => ({ data: { id: table === "classes" ? classId : activityId, type: mocks.type }, error: null }),
    };
    return chain;
  },
}) }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({}) }));
vi.mock("@/lib/db/class_activities", () => ({ insertClassActivity: mocks.insert }));
vi.mock("@/lib/db/student-assignments", () => ({ getStudentAssignments: mocks.assignments, getStudentAssignmentSchedules: mocks.assignments }));
vi.mock("@/lib/server/student-assignments", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/server/student-assignments")>()),
  getAssignmentAttempts: mocks.attempts,
}));
vi.mock("@/lib/assignments/prerequisites", () => ({
  getAssignmentGate: async () => ({ status: "open", entry: { complete: false }, next: null }),
}));
vi.mock("@/components/assignments/AssignmentAccess", () => ({ default: ({ children }: { children: React.ReactNode }) => children }));
vi.mock("@/components/bohr-models/BohrModelViewer", () => ({ default: () => <p>Explorer: bohr</p> }));
vi.mock("@/components/lewis/LewisDotExplorer", () => ({ default: () => <p>Explorer: lewis-diagram</p> }));
vi.mock("@/components/lewis/CovalentBondExplorer", () => ({ default: () => <p>Explorer: covalent</p> }));
vi.mock("@/components/lewis/IonicCompoundExplorer", () => ({ default: () => <p>Explorer: ionic</p> }));
vi.mock("@/components/measurement/GraduatedCylinder", () => ({ default: () => <p>Explorer: cylinder</p> }));
vi.mock("@/components/measurement/PrecisionRuler", () => ({ default: () => <p>Explorer: ruler</p> }));

import { saveAssignment } from "@/app/admin/assignments/actions";
import AssignmentPage from "@/app/(student)/student/assignments/[assignmentId]/page";

const classId = "11111111-1111-4111-8111-111111111111";
const activityId = "22222222-2222-4222-8222-222222222222";
const assignmentId = "33333333-3333-4333-8333-333333333333";
const enabled = Object.entries(ACTIVITY_REGISTRY).filter(([type]) => canAssignActivity(type));

beforeEach(() => {
  vi.clearAllMocks();
  mocks.insert.mockResolvedValue({ data: { id: assignmentId }, error: null });
  mocks.assignments.mockResolvedValue({ status: "ok", assignments: [] });
  mocks.attempts.mockResolvedValue([]);
});

describe("mocked assign → explore contract", () => {
  it.each(enabled)("opens the %s exercise with no prior attempts", async (type, definition) => {
    mocks.type = type;
    const assignmentForm = new FormData();
    assignmentForm.set("class_id", classId);
    assignmentForm.set("activity_id", activityId);
    expect((await saveAssignment({ status: "idle", message: "" }, assignmentForm)).status).toBe("success");
    expect(mocks.insert).toHaveBeenCalledWith(expect.anything(), {
      class_id: classId, activity_id: activityId, opens_at: null, closes_at: null,
    });

    mocks.assignments.mockResolvedValue({ status: "ok", assignments: [{
      id: assignmentId, opens_at: null, closes_at: null,
      activity: { id: activityId, title: "Assigned activity", type: type as ActivityType, order_index: 1 },
    }] });
    const html = renderToStaticMarkup(await AssignmentPage({ params: Promise.resolve({ assignmentId }) }));
    expect(html).toContain(`Explorer: ${definition.explorer}`);
    expect(html).toContain("Saved exploration history (0)");
    expect(html).not.toContain("exercise is not available yet");
    expect(html).not.toMatch(/Start exploration|Finish exploration/);
  });
});

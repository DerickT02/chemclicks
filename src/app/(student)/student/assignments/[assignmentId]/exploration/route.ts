import { isExplorationStatus, type ExplorationEvent } from "@/lib/assignments/exploration";
import { getStudentSession } from "@/lib/auth/student-session";
import { createServiceClient } from "@/lib/server/database";

const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

function isExplorationEvent(value: unknown): value is ExplorationEvent {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return false;
  const { segmentId, sequence, event, engaged } = value as Record<string, unknown>;
  return typeof segmentId === "string" && UUID.test(segmentId)
    && typeof sequence === "number" && Number.isInteger(sequence) && sequence > 0 && sequence <= 2_147_483_647
    && (event === "pulse" || event === "stop") && typeof engaged === "boolean";
}

export async function POST(request: Request, { params }: { params: Promise<{ assignmentId: string }> }) {
  const site = request.headers.get("sec-fetch-site");
  if (site !== null && site !== "same-origin") return new Response(null, { status: 403 });
  // Requiring JSON also prevents simple cross-site form submissions.
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json") {
    return new Response(null, { status: 415 });
  }

  const { assignmentId } = await params;
  const event: unknown = await request.json().catch(() => null);
  if (!UUID.test(assignmentId) || !isExplorationEvent(event)) return new Response(null, { status: 400 });

  const session = await getStudentSession();
  if (!session) return new Response(null, { status: 401 });
  const { data, error } = await createServiceClient().rpc("record_assignment_exploration", {
    p_student_id: session.studentId,
    p_class_id: session.classId,
    p_assignment_id: assignmentId,
    p_segment_id: event.segmentId,
    p_sequence: event.sequence,
    p_event: event.event,
    p_engaged: event.engaged,
  });
  if (error?.code === "42501") return new Response(null, { status: 403 });
  if (error || !isExplorationStatus(data)) return new Response(null, { status: 503 });
  return Response.json({ status: data });
}

import Link from "next/link";
import AttemptHistory from "@/components/assignments/AttemptHistory";
import QuizAttemptHistory from "@/components/assignments/QuizAttemptHistory";
import LocalizedTimestamp from "@/components/datetime/LocalizedTimestamp";
import { getAssignmentAttempts } from '@/lib/server/student-assignments';
import { notFound, redirect } from "next/navigation";
import { getStudentAssignmentSchedules } from "@/lib/db/student-assignments";
import { scheduleStatus } from "@/lib/assignments/schedule";
import AssignmentAccess from "@/components/assignments/AssignmentAccess";
import AssignedExploration from "@/components/assignments/AssignedExploration";
import BohrModelViewer from "@/components/bohr-models/BohrModelViewer";
import MeasurementComparison from "@/components/measurement/MeasurementComparison";
import LewisDotExplorer from "@/components/lewis/LewisDotExplorer";
import IonicCompoundExplorer from "@/components/lewis/IonicCompoundExplorer";
import CovalentBondExplorer from "@/components/lewis/CovalentBondExplorer";
import LewisQuizCard from "@/components/quiz/lewis/LewisQuizCard";
import MeasurementQuiz from "@/components/measurement/MeasurementQuiz";

import { hasActivityContent } from "@/lib/assignments/activity-content";
import { getActivityDefinition, getNewAssignmentBlockReason } from "@/lib/activities/registry";
import { LEWIS_QUIZZES, lewisQuizForLesson } from "@/lib/assignments/lewis-quizzes";
import { measurementAttemptLabel, measurementQuizModeForActivity } from "@/lib/measurement/modes";
import { getAssignmentGate } from "@/lib/assignments/prerequisites";
import { assignmentPath } from "@/lib/assignments/sequence";
import { BOHR_INTRO_QUIZ_KEY, BOHR_QUIZ_KEY, BOHR_STABILITY_QUIZ_KEY } from "@/lib/db/quiz-questions";

export const dynamic = "force-dynamic";

export default async function AssignmentPage({ params }: {
  params: Promise<{ assignmentId: string }>;
}) {
  const { assignmentId } = await params;
  // Own-class metadata; opening access and saved-history access are separate.
  const result = await getStudentAssignmentSchedules();
  if (result.status === "unauthenticated") redirect("/login/student");
  if (result.status === "error") throw new Error(result.message);
  const assignment = result.assignments.find((item) => item.id === assignmentId);
  if (!assignment) notFound();

  // eslint-disable-next-line react-hooks/purity -- Request-time Server Component availability check.
  const status = scheduleStatus(assignment, Date.now());
  if (status === "Closed") redirect(`/student/assignments/${assignment.id}/history`);
  if (status !== "Open") return (
    <main className="min-h-screen-below-nav space-y-4 bg-background px-6 py-10 text-foreground">
      <h1 className="text-3xl font-semibold">{assignment.activity.title}</h1>
      <p role="status">This activity is not available right now. Check its schedule on My assignments or ask your teacher.</p>
    </main>
  );
  // Completion and the next section, for the "continue" link below.
  const gate = await getAssignmentGate(assignmentId);
  if (gate.status === "unauthenticated") redirect("/login/student");
  if (gate.status === "error") throw new Error(gate.message);
  const type = assignment.activity.type;
  const definition = getActivityDefinition(type);
  const explorer = definition?.explorer;
  const hasExplorer = hasActivityContent(type);
  const bohrLessonMode = type === "bohr_model_stability" ? "stability" : "intro";
  const quizKind = lewisQuizForLesson(type);
  const measurementQuizMode = measurementQuizModeForActivity(type);
  const attempts = hasExplorer ? await getAssignmentAttempts(assignmentId) : [];
  // Quiz attempts share the table; exploration rows carry no quiz key.
  const explorationAttempts = attempts.filter((attempt) => !attempt.quiz_key);
  const bohrQuizAttempts = attempts.filter((attempt) =>
    attempt.quiz_key === BOHR_QUIZ_KEY
      || attempt.quiz_key === BOHR_INTRO_QUIZ_KEY
      || attempt.quiz_key === BOHR_STABILITY_QUIZ_KEY,
  );
  const lewisQuizAttempts = quizKind
    ? attempts.filter((attempt) => attempt.quiz_key === LEWIS_QUIZZES[quizKind].quizKey)
    : [];
  const measurementAttempts = attempts.filter((attempt) => attempt.instrument !== null && attempt.instrument !== undefined);
  const explorationSaved = explorationAttempts.some((attempt) => attempt.status === "completed")
    || (gate.status === "open" && gate.entry.state?.explorationCompleted === true);
  return (
    <main className="min-h-screen-below-nav bg-background px-6 py-10 text-foreground">
      <div className="mx-auto max-w-5xl space-y-6">
        <h1 className="text-3xl font-semibold">{assignment.activity.title}</h1>
        <AssignmentAccess key={assignment.id} closesAt={assignment.closes_at}>
          {hasExplorer ? (
            <>
              <section aria-label="Exploration instructions" className="space-y-3 rounded-xl border border-border bg-card p-5">
                <h2 className="text-lg font-semibold">Goal: {definition?.description}</h2>
                <p className="text-sm text-muted-foreground">Try a few examples or readings below. Your exploration is saved automatically. Only active time before your first quiz is timed.</p>
                {explorationSaved && <p role="status">Exploration saved. This records participation, not a quiz score. You can still use the exercise to review.</p>}
              </section>
              <AssignedExploration
                assignmentId={assignmentId}
                explorationSaved={explorationSaved}
                reviewOnly={gate.status === "open" && gate.entry.complete}
              >
                {explorer === "bohr" && <BohrModelViewer mode={bohrLessonMode} />}
                {explorer === "lewis-diagram" && <LewisDotExplorer />}
                {explorer === "ionic" && <IonicCompoundExplorer />}
                {explorer === "covalent" && <CovalentBondExplorer />}
                {explorer === "cylinder" && <MeasurementComparison instrument="cylinder" />}
                {explorer === "ruler" && <MeasurementComparison instrument="ruler" />}
              </AssignedExploration>
              <AttemptHistory attempts={explorationAttempts} />
            </>
          ) : (
            <section className="space-y-2 rounded-xl border border-border bg-card p-6 text-muted-foreground" role="status">
              <p>This activity’s exercise is not available yet.</p>
              <p>{getNewAssignmentBlockReason(type)}</p>
            </section>
          )}
          {explorer === "bohr" && (
            <QuizAttemptHistory
              title={type === "bohr_model_stability" ? "Bohr Model Stability quiz" : "Bohr Model Introduction quiz"}
              attempts={bohrQuizAttempts}
            />
          )}
          {quizKind && <QuizAttemptHistory title={LEWIS_QUIZZES[quizKind].title} attempts={lewisQuizAttempts} />}
          {measurementQuizMode && (
            <>
              <section aria-label="Measurement quiz history" className="rounded-xl border border-border bg-card p-6">
                <h2 className="text-xl font-semibold">Measurement quiz history</h2>
                {measurementAttempts.length === 0 ? (
                  <p className="mt-3 text-sm text-muted-foreground">No quiz attempts yet.</p>
                ) : (
                  <ol className="mt-4 space-y-3">
                    {measurementAttempts.map((attempt) => (
                      <li key={attempt.id} className="rounded-lg border border-border bg-muted p-3 text-sm">
                        <p className="font-medium">
                          {`${measurementAttemptLabel(attempt.instrument, attempt.precision_mode)} · Attempt ${attempt.attempt_number}`}
                        </p>
                        {attempt.status === "completed" ? (
                          <p className="mt-1">
                            {`${attempt.score ?? 0} of ${attempt.question_total ?? 0} correct · ${attempt.passed ? "Passed" : "Not passed"}`}
                            {attempt.completed_at && (
                              <> · completed <LocalizedTimestamp value={attempt.completed_at} /></>
                            )}
                          </p>
                        ) : (
                          <p className="mt-1">In progress</p>
                        )}
                      </li>
                    ))}
                  </ol>
                )}
              </section>
              <section className="rounded-xl border border-border bg-card p-6">
                <h2 className="mb-4 text-xl font-semibold">Measurement quiz</h2>
                <MeasurementQuiz assignmentId={assignmentId} mode={measurementQuizMode.key} />
              </section>
            </>
          )}
          {quizKind && <LewisQuizCard kind={quizKind} assignmentId={assignmentId} assignments={result.assignments} />}
          {explorer === "bohr" && (
            <section className="space-y-3 rounded-xl border border-border bg-card p-6">
              <h2 className="text-lg font-semibold">
                {type === "bohr_model_stability" ? "Bohr Model Stability Quiz" : "Bohr Model Introduction Quiz"}
              </h2>
              <Link href={`/student/quizzes/bohr?assignmentId=${encodeURIComponent(assignmentId)}`} prefetch={false}
                className="inline-flex rounded-md bg-accent px-4 py-2 text-sm font-semibold text-accent-foreground">
                Start quiz
              </Link>
            </section>
          )}
        </AssignmentAccess>
        {gate.status === "open" && gate.entry.complete && (
          <section aria-label="Next section" className="space-y-3 rounded-xl border border-border bg-card p-5">
            {gate.next ? (
              <>
                <p className="font-semibold">Section complete.</p>
                <Link href={assignmentPath(gate.next.assignment)} prefetch={false}
                  className="inline-flex rounded-md bg-accent px-4 py-2 text-sm font-semibold text-accent-foreground">
                  Continue to {gate.next.assignment.activity.title}
                </Link>
              </>
            ) : (
              <>
                <p className="font-semibold">You&apos;ve finished all open sections.</p>
                <Link href="/student" className="inline-flex rounded-md border border-border px-4 py-2 text-sm font-semibold">
                  Back to assignments
                </Link>
              </>
            )}
          </section>
        )}
      </div>
    </main>
  );
}

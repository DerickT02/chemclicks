import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ACTIVITY_REGISTRY } from "@/lib/activities/registry";

const sql = readFileSync(new URL(
  "../../supabase/migrations/20261109000000_automatic_assignment_exploration.sql", import.meta.url,
), "utf8").replace(/--[^\n]*/g, "").replace(/\s+/g, " ").toLowerCase();

describe("automatic exploration migration", () => {
  it("matches the set of supported explorers and rechecks membership and schedule", () => {
    const allowlist = sql.match(/a\.type::text in \(([^)]+)\)/)?.[1].match(/'[^']+'/g)?.map(type => type.slice(1, -1));
    expect(allowlist?.sort()).toEqual(Object.keys(ACTIVITY_REGISTRY).sort());
    expect(sql).toContain("s.auth_user_id = p_auth_user_id and ca.id = p_assignment_id");
    expect(sql).toContain("s.verified and c.is_active and ca.archived_at is null");
    expect(sql).toContain("v_opens_at > clock_timestamp()");
    expect(sql).toContain("v_closes_at <= v_now");
  });

  it("stores idempotent lease events behind the shared lock, without client or broadcast access", () => {
    expect(sql).toContain("primary key (progress_id, segment_id)");
    expect(sql).toContain("assignment_exploration_segments enable row level security");
    expect(sql).toContain("from public, anon, authenticated");
    expect(sql).toContain("p_event text, p_engaged boolean");
    expect(sql).toContain("class_activity_id = p_assignment_id for update");
    expect(sql).toContain("v_segment.stopped or v_segment.last_sequence >= p_sequence");
    expect(sql).not.toMatch(/after (?:insert|update|delete).*on public\.assignment_exploration_segments/);
  });

  it("unions confirmed intervals and live lease tails only on the first quiz start, preserving legacy durations", () => {
    expect(sql).toContain("v_segment.last_pulse_at + interval '45 seconds'");
    expect(sql).toContain("least(v_now, v_closes_at)");
    expect(sql).toContain("range_agg(sample.span)");
    expect(sql).toContain("not seg.stopped and seg.last_pulse_at is not null");
    expect(sql).toContain("seg.last_pulse_at < new.first_quiz_started_at");
    expect(sql).toContain("new.first_quiz_started_at <= seg.last_pulse_at + interval '45 seconds'");
    expect(sql).toContain("* tstzmultirange(tstzrange(null, new.first_quiz_started_at))");
    expect(sql).toContain("before update of first_quiz_started_at on public.student_progress");
    expect(sql).toContain("old.first_quiz_started_at is null and new.first_quiz_started_at is not null");
    expect(sql).toContain("old.exploration_duration_seconds is null");
  });
});

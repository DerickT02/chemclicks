-- Run only on a disposable, migrated test database with a verified teacher.
BEGIN;

CREATE FUNCTION pg_temp.deny_exploration(auth_id uuid, a uuid)
RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM public.record_assignment_exploration(auth_id, a, gen_random_uuid(), 1, 'pulse', false);
  RAISE EXCEPTION 'Disallowed exploration pulse accepted';
EXCEPTION WHEN insufficient_privilege THEN NULL;
END;
$$;

DO $$
DECLARE
  teacher uuid; c uuid; s uuid; unverified uuid; short_visit_student uuid; diagram uuid; ruler uuid; bohr uuid;
  s_auth uuid := gen_random_uuid();
  unverified_auth uuid := gen_random_uuid();
  short_visit_auth uuid := gen_random_uuid();
  diagram_progress uuid; ruler_progress uuid; bohr_progress uuid;
  first_tab uuid := gen_random_uuid();
  second_tab uuid := gen_random_uuid();
  overlapping_tab uuid := gen_random_uuid();
  reordered uuid := gen_random_uuid();
  crashed uuid := gen_random_uuid();
  first_seen timestamptz;
  cutoff timestamptz;
  tail_start timestamptz;
  expected_duration bigint;
  anchor timestamptz := clock_timestamp() - interval '5 minutes';
  revision_before bigint;
  before_quiz public.student_progress%ROWTYPE;
  frozen public.student_progress%ROWTYPE;
  first_receipt jsonb;
  exploration_receipt text;
  lesson jsonb;
  report jsonb;
BEGIN
  SELECT t.id INTO teacher FROM public.teachers t JOIN auth.users u ON u.id = t.id
  WHERE u.email_confirmed_at IS NOT NULL AND NOT COALESCE(u.is_anonymous, false) LIMIT 1;
  IF teacher IS NULL THEN RAISE EXCEPTION 'Verified teacher anchor required'; END IF;
  INSERT INTO auth.users(id, email) VALUES
    (s_auth, 'student-' || s_auth::text || '@students.auth.chemclicks.invalid'),
    (unverified_auth, 'student-' || unverified_auth::text || '@students.auth.chemclicks.invalid'),
    (short_visit_auth, 'student-' || short_visit_auth::text || '@students.auth.chemclicks.invalid');
  INSERT INTO public.classes(teacher_id, name, section, class_code)
  VALUES (teacher, 'Automatic exploration test', 'Test', upper(substr(md5(random()::text), 1, 6))) RETURNING id INTO c;
  INSERT INTO public.students(class_id, first_name, last_name, student_id, verified, auth_user_id)
  VALUES (c, 'Automatic', 'Test', gen_random_uuid()::text, true, s_auth) RETURNING id INTO s;
  INSERT INTO public.students(class_id, first_name, last_name, student_id, verified, auth_user_id)
  VALUES (c, 'Unverified', 'Test', gen_random_uuid()::text, false, unverified_auth) RETURNING id INTO unverified;
  INSERT INTO public.students(class_id, first_name, last_name, student_id, verified, auth_user_id)
  VALUES (c, 'ShortVisit', 'Test', gen_random_uuid()::text, true, short_visit_auth) RETURNING id INTO short_visit_student;
  INSERT INTO public.class_activities(class_id, activity_id)
  SELECT c, id FROM public.activities WHERE type = 'lewis_diagram' LIMIT 1 RETURNING id INTO diagram;
  INSERT INTO public.class_activities(class_id, activity_id)
  SELECT c, id FROM public.activities WHERE type = 'measurement_ruler_tenths' LIMIT 1 RETURNING id INTO ruler;
  INSERT INTO public.class_activities(class_id, activity_id)
  SELECT c, id FROM public.activities WHERE type = 'bohr_model_intro' LIMIT 1 RETURNING id INTO bohr;

  SET LOCAL ROLE authenticated;
  PERFORM pg_temp.deny_exploration(s_auth, diagram);
  RESET ROLE;
  SET LOCAL ROLE service_role;
  PERFORM pg_temp.deny_exploration(unverified_auth, diagram);
  PERFORM pg_temp.deny_exploration(gen_random_uuid(), diagram);
  PERFORM pg_temp.deny_exploration(teacher, diagram);

  -- A reordered stop is final even when it beats the first pulse.
  PERFORM public.record_assignment_exploration(s_auth, diagram, reordered, 2, 'stop', false);
  PERFORM public.record_assignment_exploration(s_auth, diagram, reordered, 1, 'pulse', false);
  SELECT id INTO diagram_progress FROM public.student_progress WHERE student_id = s AND class_activity_id = diagram;
  IF EXISTS (SELECT 1 FROM public.student_attempts WHERE progress_id = diagram_progress) THEN
    RAISE EXCEPTION 'A delayed pulse reopened a stopped visit';
  END IF;

  PERFORM public.record_assignment_exploration(s_auth, diagram, first_tab, 1, 'pulse', false);
  SELECT last_pulse_at INTO first_seen FROM public.assignment_exploration_segments
  WHERE progress_id = diagram_progress AND segment_id = first_tab;
  PERFORM public.record_assignment_exploration(s_auth, diagram, first_tab, 1, 'pulse', false);
  IF (SELECT last_pulse_at FROM public.assignment_exploration_segments
      WHERE progress_id = diagram_progress AND segment_id = first_tab) IS DISTINCT FROM first_seen THEN
    RAISE EXCEPTION 'Duplicate pulse advanced the lease';
  END IF;

  -- Clear trigger dedupe state to model a later 30s heartbeat transaction.
  PERFORM set_config('chemclicks.teacher_revisions', '', true);
  PERFORM set_config('chemclicks.teacher_students', '', true);
  PERFORM set_config('chemclicks.teacher_broadcasts', '', true);
  SELECT revision INTO revision_before FROM private.teacher_class_versions WHERE class_id = c;
  UPDATE public.assignment_exploration_segments SET last_pulse_at = clock_timestamp() - interval '30 seconds'
  WHERE progress_id = diagram_progress AND segment_id = first_tab;
  PERFORM public.record_assignment_exploration(s_auth, diagram, first_tab, 2, 'pulse', false);
  PERFORM public.record_assignment_exploration(s_auth, diagram, first_tab, 3, 'stop', false);
  PERFORM public.record_assignment_exploration(s_auth, diagram, second_tab, 1, 'pulse', false);
  IF NOT EXISTS (SELECT 1 FROM public.assignment_exploration_segments
                 WHERE progress_id = diagram_progress AND segment_id = first_tab AND stopped AND confirmed <> '{}')
     OR (SELECT revision FROM private.teacher_class_versions WHERE class_id = c) <> revision_before THEN
    RAISE EXCEPTION 'Pulse/stop failed to confirm the segment without notifying teachers';
  END IF;

  PERFORM public.record_assignment_exploration(s_auth, diagram, crashed, 1, 'pulse', false);
  UPDATE public.assignment_exploration_segments SET last_pulse_at = clock_timestamp() - interval '2 hours'
  WHERE progress_id = diagram_progress AND segment_id = crashed;
  PERFORM public.record_assignment_exploration(s_auth, diagram, crashed, 2, 'pulse', false);
  IF (SELECT confirmed FROM public.assignment_exploration_segments
      WHERE progress_id = diagram_progress AND segment_id = crashed) <> '{}'::tstzmultirange THEN
    RAISE EXCEPTION 'A crashed lease bridged an away gap';
  END IF;

  PERFORM public.record_assignment_exploration(s_auth, diagram, second_tab, 2, 'pulse', true);
  SELECT * INTO before_quiz FROM public.student_progress WHERE id = diagram_progress;
  IF NOT before_quiz.exploration_completed OR before_quiz.exploration_started_at IS NULL
     OR (SELECT count(*) FROM public.student_attempts WHERE progress_id = diagram_progress AND quiz_key IS NULL) <> 1
     OR (SELECT stage FROM public.assignment_progress_state(diagram_progress, 'lewis_diagram')) <> 'explored' THEN
    RAISE EXCEPTION 'Exploration participation should be durable without a duplicate attempt or a quiz pass';
  END IF;

  -- Earlier visits confirm 40 s after merging their overlap. Two live tabs
  -- also reach the cutoff; only the longer tail should be added. The recent
  -- stopped stream and the expired crash must not bridge to quiz start.
  PERFORM public.record_assignment_exploration(s_auth, diagram, overlapping_tab, 1, 'pulse', false);
  tail_start := clock_timestamp() - interval '8 seconds';
  UPDATE public.assignment_exploration_segments
  SET confirmed = tstzmultirange(tstzrange(anchor, anchor + interval '20 seconds'))
       + tstzmultirange(tstzrange(anchor + interval '90 seconds', anchor + interval '100 seconds')),
      last_pulse_at = tail_start - interval '3 seconds'
  WHERE progress_id = diagram_progress AND segment_id = first_tab;
  UPDATE public.assignment_exploration_segments
  SET confirmed = tstzmultirange(tstzrange(anchor + interval '95 seconds', anchor + interval '110 seconds')),
      last_pulse_at = tail_start
  WHERE progress_id = diagram_progress AND segment_id = second_tab;
  UPDATE public.assignment_exploration_segments SET last_pulse_at = tail_start + interval '3 seconds'
  WHERE progress_id = diagram_progress AND segment_id = overlapping_tab;
  UPDATE public.assignment_exploration_segments SET last_pulse_at = anchor
  WHERE progress_id = diagram_progress AND segment_id = crashed;

  first_receipt := public.student_quiz_start(s, c, diagram, 'lewis_diagram');
  IF public.student_quiz_start(s, c, diagram, 'lewis_diagram') IS DISTINCT FROM first_receipt
     OR public.record_assignment_exploration(s_auth, diagram, second_tab, 3, 'pulse', true) <> 'review' THEN
    RAISE EXCEPTION 'Quiz resume or post-quiz exploration should be idempotent';
  END IF;
  SELECT * INTO frozen FROM public.student_progress WHERE id = diagram_progress;
  expected_duration := 40 + floor(extract(epoch FROM frozen.first_quiz_started_at - tail_start))::bigint;
  IF frozen.exploration_duration_seconds IS DISTINCT FROM expected_duration
     OR frozen.exploration_completed_at IS DISTINCT FROM before_quiz.exploration_completed_at
     OR frozen.exploration_started_at IS DISTINCT FROM before_quiz.exploration_started_at
     OR EXISTS (SELECT 1 FROM public.assignment_exploration_segments WHERE progress_id = diagram_progress) THEN
    RAISE EXCEPTION 'Expected % seconds from confirmed windows and only the live tail union, got %',
      expected_duration, frozen.exploration_duration_seconds;
  END IF;

  SELECT l INTO lesson FROM jsonb_array_elements(public.teacher_class_lesson_progress(teacher, c)->'students') student,
    jsonb_array_elements(student->'lessons') l
    WHERE student->>'studentId' = s::text AND l->>'assignmentId' = diagram::text;
  SELECT r INTO report FROM jsonb_array_elements(public.teacher_activity_attempt_summary(teacher, c, diagram)->'students') r
    WHERE r->>'studentId' = s::text;
  IF (lesson->>'timeToFirstQuizSeconds')::bigint IS DISTINCT FROM expected_duration
     OR (report->>'timeToFirstQuizSeconds')::bigint IS DISTINCT FROM expected_duration THEN
    RAISE EXCEPTION 'Teacher views did not both report the frozen timer';
  END IF;
  INSERT INTO public.student_attempts(progress_id, attempt_number, quiz_key, status, started_at, completed_at, score, question_total, percentage, passed)
  VALUES (diagram_progress, 1, 'lewis_diagram', 'completed', frozen.first_quiz_started_at, clock_timestamp(), 12, 12, 100, true);
  PERFORM public.student_quiz_retry_start(s, c, diagram, 'lewis_diagram');
  IF (SELECT stage FROM public.assignment_progress_state(diagram_progress, 'lewis_diagram')) <> 'completed'
     OR NOT EXISTS (SELECT 1 FROM public.student_progress WHERE id = diagram_progress
                    AND first_quiz_started_at = frozen.first_quiz_started_at
                    AND exploration_duration_seconds = expected_duration) THEN
    RAISE EXCEPTION 'Quiz retry regressed completion or rewrote the frozen timer';
  END IF;

  -- An established visit may flush at closure but its last interval stops
  -- at the schedule cutoff. A pulse never starts work after closure.
  PERFORM public.record_assignment_exploration(s_auth, ruler, first_tab, 1, 'pulse', false);
  SELECT id INTO ruler_progress FROM public.student_progress WHERE student_id = s AND class_activity_id = ruler;
  cutoff := clock_timestamp() - interval '1 second';
  UPDATE public.assignment_exploration_segments SET last_pulse_at = cutoff - interval '5 seconds'
  WHERE progress_id = ruler_progress AND segment_id = first_tab;
  RESET ROLE;
  UPDATE public.class_activities SET closes_at = cutoff WHERE id = ruler;
  SET LOCAL ROLE service_role;
  PERFORM pg_temp.deny_exploration(s_auth, ruler);
  PERFORM public.record_assignment_exploration(s_auth, ruler, first_tab, 2, 'stop', false);
  IF (SELECT confirmed FROM public.assignment_exploration_segments WHERE progress_id = ruler_progress AND segment_id = first_tab)
      IS DISTINCT FROM tstzmultirange(tstzrange(cutoff - interval '5 seconds', cutoff)) THEN
    RAISE EXCEPTION 'Deadline flush was not clamped';
  END IF;
  RESET ROLE;
  UPDATE public.class_activities SET closes_at = NULL, opens_at = now() + interval '1 day' WHERE id = ruler;
  SET LOCAL ROLE service_role;
  PERFORM pg_temp.deny_exploration(s_auth, ruler);
  RESET ROLE;
  UPDATE public.class_activities SET opens_at = NULL WHERE id = ruler;
  SET LOCAL ROLE service_role;
  PERFORM public.student_measurement_quiz_start(s, c, ruler, 'ruler_tenths');
  IF NOT EXISTS (SELECT 1 FROM public.student_progress WHERE id = ruler_progress
                 AND exploration_duration_seconds = 5 AND exploration_completed)
     OR public.record_assignment_exploration(s_auth, ruler, second_tab, 1, 'pulse', true) <> 'review' THEN
    RAISE EXCEPTION 'Measurement start did not freeze the timer and close open exploration';
  END IF;

  -- A short embedded visit with only one pulse has no confirmed intervals,
  -- but the live tail from that pulse to quiz start still counts.
  PERFORM public.record_assignment_exploration(short_visit_auth, ruler, first_tab, 1, 'pulse', false);
  SELECT id INTO ruler_progress FROM public.student_progress
  WHERE student_id = short_visit_student AND class_activity_id = ruler;
  tail_start := clock_timestamp() - interval '25 seconds';
  UPDATE public.assignment_exploration_segments SET last_pulse_at = tail_start
  WHERE progress_id = ruler_progress AND segment_id = first_tab AND confirmed = '{}' AND NOT stopped;
  IF NOT FOUND THEN RAISE EXCEPTION 'Expected a live single-pulse segment with no confirmed windows'; END IF;
  PERFORM public.student_measurement_quiz_start(short_visit_student, c, ruler, 'ruler_tenths');
  SELECT * INTO frozen FROM public.student_progress WHERE id = ruler_progress;
  expected_duration := floor(extract(epoch FROM frozen.first_quiz_started_at - tail_start))::bigint;
  IF frozen.exploration_duration_seconds IS DISTINCT FROM expected_duration THEN
    RAISE EXCEPTION 'Single live pulse should contribute % seconds, got %',
      expected_duration, frozen.exploration_duration_seconds;
  END IF;

  -- A direct Bohr quiz (or old quiz-first record) does not invent exploration.
  PERFORM public.student_quiz_start(s, c, bohr, 'bohr_model_intro');
  SELECT id INTO bohr_progress FROM public.student_progress WHERE student_id = s AND class_activity_id = bohr;
  IF public.record_assignment_exploration(s_auth, bohr, first_tab, 1, 'pulse', false) <> 'interaction_required'
     OR EXISTS (SELECT 1 FROM public.student_attempts WHERE progress_id = bohr_progress AND quiz_key IS NULL) THEN
    RAISE EXCEPTION 'Quiz-first review invented exploration';
  END IF;
  INSERT INTO public.student_attempts(progress_id, attempt_number, quiz_key, status, started_at, completed_at, score, question_total, percentage, passed)
  VALUES (bohr_progress, 1, 'bohr_model_intro', 'completed', clock_timestamp(), clock_timestamp(), 12, 12, 100, true);
  exploration_receipt := public.record_assignment_exploration(s_auth, bohr, first_tab, 2, 'pulse', true);
  IF exploration_receipt <> 'review'
     OR (SELECT stage FROM public.assignment_progress_state(bohr_progress, 'bohr_model_intro')) <> 'completed'
     OR NOT EXISTS (SELECT 1 FROM public.student_progress WHERE id = bohr_progress
                    AND exploration_duration_seconds IS NULL AND exploration_started_at IS NULL AND exploration_completed) THEN
    RAISE EXCEPTION 'Quiz-first recovery failed to complete with unchanged pre-quiz timing';
  END IF;
  RESET ROLE;
END
$$;

SELECT 'PASS: automatic exploration timing, idempotency, cutoff, completion, quiz paths, and teacher visibility' AS result;
ROLLBACK;

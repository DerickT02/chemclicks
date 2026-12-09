BEGIN;

-- Each visible/active visit has its own stream. Confirmed intervals can
-- overlap across tabs; only their union is reported. This table has no
-- teacher broadcast triggers or client access.
CREATE TABLE public.assignment_exploration_segments (
  progress_id uuid NOT NULL REFERENCES public.student_progress(id) ON DELETE CASCADE,
  segment_id uuid NOT NULL,
  last_sequence integer NOT NULL CHECK (last_sequence > 0),
  last_pulse_at timestamptz,
  confirmed tstzmultirange NOT NULL DEFAULT '{}',
  stopped boolean NOT NULL,
  PRIMARY KEY (progress_id, segment_id)
);

ALTER TABLE public.assignment_exploration_segments ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.assignment_exploration_segments FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.assignment_exploration_segments TO service_role;

CREATE FUNCTION public.record_assignment_exploration(
  p_auth_user_id uuid, p_assignment_id uuid,
  p_segment_id uuid, p_sequence integer, p_event text, p_engaged boolean
) RETURNS text
LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE
  v_student_id uuid;
  v_progress public.student_progress%ROWTYPE;
  v_segment public.assignment_exploration_segments%ROWTYPE;
  v_opens_at timestamptz;
  v_closes_at timestamptz;
  v_now timestamptz;
  v_end timestamptz;
  v_quiz_started boolean;
  v_attempt_id uuid;
BEGIN
  IF p_auth_user_id IS NULL OR p_assignment_id IS NULL
     OR p_segment_id IS NULL OR p_sequence IS NULL OR p_sequence < 1
     OR p_event IS NULL OR p_event NOT IN ('pulse', 'stop') OR p_engaged IS NULL THEN
    RAISE EXCEPTION 'Invalid exploration event' USING ERRCODE = '22023';
  END IF;

  SELECT s.id, ca.opens_at, ca.closes_at INTO v_student_id, v_opens_at, v_closes_at
  FROM public.students s
  JOIN public.classes c ON c.id = s.class_id
  JOIN public.class_activities ca ON ca.class_id = c.id
  JOIN public.activities a ON a.id = ca.activity_id
  WHERE s.auth_user_id = p_auth_user_id AND ca.id = p_assignment_id
    AND s.verified AND c.is_active AND ca.archived_at IS NULL
    AND a.type::text IN (
      'bohr_model_intro', 'bohr_model_stability', 'lewis_diagram',
      'lewis_structures_ionic', 'lewis_structures_covalent',
      'measurement_ruler_tenths', 'measurement_ruler_hundredths',
      'measurement_graduated_cylinder_whole', 'measurement_graduated_cylinder'
    )
  FOR SHARE OF s, c, ca, a;
  IF NOT FOUND OR v_opens_at > clock_timestamp() THEN
    RAISE EXCEPTION 'Assignment unavailable' USING ERRCODE = '42501';
  END IF;

  IF v_closes_at IS NULL OR v_closes_at > clock_timestamp() THEN
    INSERT INTO public.student_progress(student_id, class_activity_id)
    VALUES (v_student_id, p_assignment_id)
    ON CONFLICT (student_id, class_activity_id) DO NOTHING;
  END IF;

  -- The quiz RPCs and the old attempt transitions take this same lock.
  SELECT * INTO v_progress FROM public.student_progress
  WHERE student_id = v_student_id AND class_activity_id = p_assignment_id
  FOR UPDATE;
  v_now := clock_timestamp();
  IF NOT FOUND OR (p_event = 'pulse' AND v_closes_at <= v_now) THEN
    RAISE EXCEPTION 'Assignment unavailable' USING ERRCODE = '42501';
  END IF;

  v_quiz_started := v_progress.quiz_started_at IS NOT NULL
    OR v_progress.first_quiz_started_at IS NOT NULL
    OR EXISTS (SELECT 1 FROM public.student_attempts
               WHERE progress_id = v_progress.id AND quiz_key IS NOT NULL)
    OR EXISTS (SELECT 1 FROM public.measurement_quiz_sessions WHERE progress_id = v_progress.id);

  IF v_quiz_started THEN
    IF v_progress.exploration_completed THEN RETURN 'review'; END IF;
    IF NOT p_engaged OR p_event <> 'pulse' THEN RETURN 'interaction_required'; END IF;
    -- Quiz-first/legacy students can still save exploration by using the
    -- exercise. Do not fabricate a pre-quiz start or change a saved duration.
  ELSE
    SELECT * INTO v_segment FROM public.assignment_exploration_segments
    WHERE progress_id = v_progress.id AND segment_id = p_segment_id;

    IF FOUND AND (v_segment.stopped OR v_segment.last_sequence >= p_sequence) THEN
      RETURN 'tracking';
    END IF;
    IF p_event = 'stop' AND v_closes_at <= v_now AND v_segment.last_pulse_at IS NULL THEN
      RETURN 'review';
    END IF;

    -- No sample after a dead lease can bridge the unobserved gap. A
    -- delivered stop confirms the last short interval, capped at closing.
    v_end := LEAST(v_now, v_closes_at);
    IF v_segment.last_pulse_at < v_end AND v_now <= v_segment.last_pulse_at + interval '45 seconds' THEN
      v_segment.confirmed := v_segment.confirmed
        + tstzmultirange(tstzrange(v_segment.last_pulse_at, v_end, '[)'));
    END IF;

    INSERT INTO public.assignment_exploration_segments (
      progress_id, segment_id, last_sequence, last_pulse_at, confirmed, stopped
    ) VALUES (
      v_progress.id, p_segment_id, p_sequence,
      CASE WHEN p_event = 'pulse' THEN v_now ELSE v_segment.last_pulse_at END,
      COALESCE(v_segment.confirmed, '{}'::tstzmultirange), p_event = 'stop'
    )
    ON CONFLICT (progress_id, segment_id) DO UPDATE
    SET last_sequence = excluded.last_sequence, last_pulse_at = excluded.last_pulse_at,
        confirmed = excluded.confirmed, stopped = excluded.stopped;
    IF p_event = 'stop' THEN RETURN 'tracking'; END IF;
  END IF;

  IF NOT v_quiz_started AND v_progress.exploration_started_at IS NULL THEN
    -- Adopt any legacy open attempt instead of creating another visit attempt.
    IF NOT EXISTS (SELECT 1 FROM public.student_attempts
                   WHERE progress_id = v_progress.id AND quiz_key IS NULL)
       AND NOT v_progress.exploration_completed THEN
      INSERT INTO public.student_attempts(progress_id, attempt_number, started_at)
      VALUES (v_progress.id, 1, v_now);
    END IF;

    UPDATE public.student_progress
    SET status = CASE WHEN status = 'not_started' THEN 'in_progress' ELSE status END,
        started_at = COALESCE(started_at, v_now), exploration_started_at = v_now
    WHERE id = v_progress.id;
  END IF;

  IF p_engaged AND NOT v_progress.exploration_completed THEN
    SELECT id INTO v_attempt_id FROM public.student_attempts
    WHERE progress_id = v_progress.id AND quiz_key IS NULL
    ORDER BY attempt_number DESC LIMIT 1;

    IF v_attempt_id IS NULL THEN
      INSERT INTO public.student_attempts(progress_id, attempt_number, started_at, status, completed_at)
      VALUES (v_progress.id, 1, v_now, 'completed', v_now);
    ELSE
      UPDATE public.student_attempts SET status = 'completed', completed_at = v_now
      WHERE id = v_attempt_id AND status = 'in_progress';
    END IF;
    -- The existing attempt trigger owns the durable exploration marker.
  END IF;

  RETURN CASE WHEN v_quiz_started THEN 'review' ELSE 'tracking' END;
END;
$$;

REVOKE ALL ON FUNCTION public.record_assignment_exploration(uuid, uuid, uuid, integer, text, boolean)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_assignment_exploration(uuid, uuid, uuid, integer, text, boolean)
  TO service_role;

CREATE FUNCTION public.freeze_assignment_exploration_time()
RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE
  v_confirmed tstzmultirange;
BEGIN
  -- Keep historical saved durations and the legacy behavior for students
  -- whose only exploration was recorded by the old manual workflow.
  IF OLD.exploration_duration_seconds IS NULL AND EXISTS (
    SELECT 1 FROM public.assignment_exploration_segments
    WHERE progress_id = NEW.id AND last_pulse_at IS NOT NULL
  ) THEN
    SELECT range_agg(sample.span) INTO v_confirmed
    FROM public.assignment_exploration_segments seg
    -- The quiz start can beat the final stop, so close any still-live lease
    -- at the quiz cutoff. Closed or expired leases add only confirmed time.
    CROSS JOIN LATERAL unnest((
      seg.confirmed + CASE
        WHEN NOT seg.stopped AND seg.last_pulse_at IS NOT NULL
          AND seg.last_pulse_at < NEW.first_quiz_started_at
          AND NEW.first_quiz_started_at <= seg.last_pulse_at + interval '45 seconds'
        THEN tstzmultirange(tstzrange(seg.last_pulse_at, NEW.first_quiz_started_at, '[)'))
        ELSE '{}'::tstzmultirange
      END
    ) * tstzmultirange(tstzrange(NULL, NEW.first_quiz_started_at))) AS sample(span)
    WHERE seg.progress_id = NEW.id;

    SELECT COALESCE(floor(sum(extract(epoch FROM upper(span) - lower(span))))::bigint, 0)
    INTO NEW.exploration_duration_seconds
    FROM unnest(v_confirmed) AS ranges(span);
  END IF;

  DELETE FROM public.assignment_exploration_segments WHERE progress_id = NEW.id;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.freeze_assignment_exploration_time() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.freeze_assignment_exploration_time() TO service_role;

CREATE TRIGGER student_progress_freeze_exploration_time
BEFORE UPDATE OF first_quiz_started_at ON public.student_progress
FOR EACH ROW WHEN (OLD.first_quiz_started_at IS NULL AND NEW.first_quiz_started_at IS NOT NULL)
EXECUTE FUNCTION public.freeze_assignment_exploration_time();

COMMENT ON COLUMN public.student_progress.exploration_duration_seconds IS
  'Seconds of confirmed active exploration and still-live leases up to the first quiz. Older manual records may contain elapsed wall-clock time. Null when not recorded.';

NOTIFY pgrst, 'reload schema';

COMMIT;

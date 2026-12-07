-- Learning Hub Rebuild Migration:
-- learning_audit_log, assessment_attempts, compliance_assignments,
-- schedule_blocks, learning_feed_feedback, plan_approvals.
-- Note: Legacy tables (employee_courses, learning_paths, courses) are deprecated
-- and retained read-only as historical backup; all active reads/writes use lr_*.

CREATE TABLE IF NOT EXISTS learning_audit_log (
    id UUID PRIMARY KEY,
    employee_id UUID,
    actor_id TEXT,
    action TEXT NOT NULL,
    detail TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_learning_audit_emp
    ON learning_audit_log (employee_id, created_at DESC);

CREATE TABLE IF NOT EXISTS assessment_attempts (
    id UUID PRIMARY KEY,
    learning_plan_item_id TEXT NOT NULL,
    employee_id UUID NOT NULL,
    score_pct INTEGER NOT NULL,
    passed BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_assessment_attempts_item
    ON assessment_attempts (learning_plan_item_id, employee_id, created_at DESC);

CREATE TABLE IF NOT EXISTS compliance_assignments (
    id UUID PRIMARY KEY,
    employee_id UUID NOT NULL,
    course_id TEXT NOT NULL,
    kind TEXT NOT NULL DEFAULT 'mandatory',
    due_date TIMESTAMPTZ,
    status TEXT NOT NULL DEFAULT 'assigned',
    evidence_note TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS schedule_blocks (
    id UUID PRIMARY KEY,
    employee_id UUID NOT NULL,
    day_of_week TEXT NOT NULL,
    hours REAL NOT NULL DEFAULT 1.5,
    title TEXT NOT NULL,
    plan_item_id TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS learning_feed_feedback (
    id UUID PRIMARY KEY,
    employee_id UUID NOT NULL,
    resource_id TEXT NOT NULL,
    relevant BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS plan_approvals (
    id UUID PRIMARY KEY,
    plan_id TEXT NOT NULL,
    employee_id UUID NOT NULL,
    manager_id TEXT,
    status TEXT NOT NULL DEFAULT 'pending',
    comment TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

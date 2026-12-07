-- Career Coach Rebuild Migration:
-- promotion_readiness_snapshots, career_audit_log, opportunity_matches,
-- career_mentor_ratings, career_manager_comments, and goal motivation/status.

CREATE TABLE IF NOT EXISTS promotion_readiness_snapshots (
    id UUID PRIMARY KEY,
    employee_id UUID NOT NULL,
    goal_id UUID NOT NULL,
    score INTEGER NOT NULL,
    components JSONB NOT NULL DEFAULT '[]'::jsonb,
    delta_reason TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_readiness_snapshots_emp
    ON promotion_readiness_snapshots (employee_id, created_at DESC);

CREATE TABLE IF NOT EXISTS career_audit_log (
    id UUID PRIMARY KEY,
    employee_id UUID NOT NULL,
    actor_id TEXT,
    action TEXT NOT NULL,
    detail TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_career_audit_emp
    ON career_audit_log (employee_id, created_at DESC);

CREATE TABLE IF NOT EXISTS opportunity_matches (
    id UUID PRIMARY KEY,
    employee_id UUID NOT NULL,
    opportunity_type TEXT NOT NULL,
    reference_id TEXT NOT NULL,
    title TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'interested',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS career_mentor_ratings (
    id UUID PRIMARY KEY,
    employee_id UUID NOT NULL,
    mentor_employee_id TEXT NOT NULL,
    rating INTEGER NOT NULL,
    feedback TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS career_manager_comments (
    id UUID PRIMARY KEY,
    employee_id UUID NOT NULL,
    goal_id UUID NOT NULL,
    manager_id TEXT,
    manager_name TEXT,
    comment TEXT NOT NULL,
    endorsed BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE career_goals
    ADD COLUMN IF NOT EXISTS motivation TEXT;

ALTER TABLE career_goals
    ADD COLUMN IF NOT EXISTS goal_status TEXT DEFAULT 'active';

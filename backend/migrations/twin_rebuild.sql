-- Twin Rebuild Migration: skill_history, twin_events, privacy_settings,
-- twin_questions_log, deletion_requests, idempotency on xp_transactions,
-- and unified twin_timeline view.

CREATE TABLE IF NOT EXISTS skill_history (
    id UUID PRIMARY KEY,
    skill_id UUID,
    employee_id UUID NOT NULL,
    skill_name TEXT NOT NULL,
    previous_proficiency INTEGER,
    new_proficiency INTEGER NOT NULL,
    source TEXT NOT NULL DEFAULT 'manual',
    evidence_id TEXT,
    actor_id TEXT,
    actor_name TEXT,
    note TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_skill_history_employee
    ON skill_history (employee_id, created_at DESC);

CREATE TABLE IF NOT EXISTS twin_events (
    id UUID PRIMARY KEY,
    event_type TEXT NOT NULL,
    employee_id UUID NOT NULL,
    payload JSONB NOT NULL DEFAULT '{}'::jsonb,
    actor_id TEXT,
    idempotency_key TEXT,
    processed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_twin_events_employee
    ON twin_events (employee_id, created_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS idx_twin_events_idempotency
    ON twin_events (employee_id, idempotency_key)
    WHERE idempotency_key IS NOT NULL;

CREATE TABLE IF NOT EXISTS privacy_settings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    employee_id UUID UNIQUE NOT NULL,
    settings JSONB NOT NULL DEFAULT '{}'::jsonb,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS twin_questions_log (
    id UUID PRIMARY KEY,
    employee_id UUID NOT NULL,
    viewer_id TEXT,
    mode TEXT NOT NULL DEFAULT 'self',
    question TEXT NOT NULL,
    answer TEXT NOT NULL,
    citations JSONB NOT NULL DEFAULT '[]'::jsonb,
    redacted_fields JSONB NOT NULL DEFAULT '[]'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_twin_questions_employee
    ON twin_questions_log (employee_id, created_at DESC);

CREATE TABLE IF NOT EXISTS deletion_requests (
    id UUID PRIMARY KEY,
    employee_id UUID NOT NULL,
    reason TEXT,
    status TEXT NOT NULL DEFAULT 'pending',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE xp_transactions
    ADD COLUMN IF NOT EXISTS idempotency_key TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_xp_transactions_idempotency
    ON xp_transactions (employee_id, idempotency_key)
    WHERE idempotency_key IS NOT NULL;

ALTER TABLE skills
    ADD COLUMN IF NOT EXISTS evidence_id TEXT;

ALTER TABLE skills
    ADD COLUMN IF NOT EXISTS last_validated_at TIMESTAMPTZ;

ALTER TABLE skills
    ADD COLUMN IF NOT EXISTS manager_validated BOOLEAN DEFAULT FALSE;

CREATE OR REPLACE VIEW twin_timeline AS
SELECT
    id::text AS id,
    employee_id::text AS employee_id,
    event_type,
    COALESCE(payload->>'title', event_type) AS title,
    payload->>'detail' AS detail,
    COALESCE(payload->>'module', 'twin') AS module,
    NULL::integer AS xp_delta,
    created_at
FROM twin_events
UNION ALL
SELECT
    id::text AS id,
    employee_id::text AS employee_id,
    'xp.awarded' AS event_type,
    reason AS title,
    category AS detail,
    'gamification' AS module,
    amount AS xp_delta,
    created_at
FROM xp_transactions;


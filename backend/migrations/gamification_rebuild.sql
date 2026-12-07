-- Gamification Hub Rebuild Migration (Supabase / PostgreSQL)
-- Preserves existing xp_transactions history and adds idempotent ledger,
-- separate spendable points, missions, leaderboard snapshots, privacy, and audit tables.

-- 1. Central XP Ledger with unique idempotency key on (employee_id, source_type, source_id)
CREATE TABLE IF NOT EXISTS xp_ledger (
    id TEXT PRIMARY KEY,
    employee_id TEXT NOT NULL,
    amount INTEGER NOT NULL,
    reason TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'general',
    source_module TEXT NOT NULL DEFAULT 'gamification',
    source_type TEXT NOT NULL DEFAULT 'legacy',
    source_id TEXT NOT NULL,
    actor_id TEXT,
    emoji TEXT DEFAULT '⚡',
    metadata JSONB DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS ux_xp_ledger_idempotency
    ON xp_ledger (employee_id, source_type, source_id);
CREATE INDEX IF NOT EXISTS ix_xp_ledger_emp_created
    ON xp_ledger (employee_id, created_at DESC);

-- Backfill existing xp_transactions into xp_ledger idempotently
INSERT INTO xp_ledger (id, employee_id, amount, reason, category, source_module, source_type, source_id, emoji, created_at)
SELECT
    id::text,
    employee_id::text,
    amount,
    COALESCE(reason, 'XP awarded'),
    COALESCE(category, 'general'),
    CASE
        WHEN category IN ('learning', 'learning_enroll', 'assessment', 'gap_closure') THEN 'learning'
        WHEN category IN ('career', 'career_checkin', 'milestone') THEN 'career'
        WHEN category IN ('recognition', 'recognition_given', 'profile', 'document', 'skill') THEN 'personal'
        ELSE 'gamification'
    END,
    CASE
        WHEN idempotency_key IS NOT NULL AND position(':' in idempotency_key) > 0
            THEN split_part(idempotency_key, ':', 1)
        ELSE COALESCE(category, 'legacy')
    END,
    CASE
        WHEN idempotency_key IS NOT NULL AND position(':' in idempotency_key) > 0
            THEN substring(idempotency_key from position(':' in idempotency_key) + 1)
        ELSE id::text
    END,
    COALESCE(emoji, '⚡'),
    COALESCE(created_at, NOW())
FROM xp_transactions
ON CONFLICT (employee_id, source_type, source_id) DO NOTHING;

-- 2. Separate spendable points ledger (rewards spend points, never lifetime XP)
CREATE TABLE IF NOT EXISTS points_ledger (
    id TEXT PRIMARY KEY,
    employee_id TEXT NOT NULL,
    amount INTEGER NOT NULL,
    reason TEXT NOT NULL,
    source_type TEXT NOT NULL,
    source_id TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS ux_points_ledger_idempotency
    ON points_ledger (employee_id, source_type, source_id);

ALTER TABLE gamification_profiles ADD COLUMN IF NOT EXISTS points_balance INTEGER NOT NULL DEFAULT 0;
ALTER TABLE gamification_profiles ADD COLUMN IF NOT EXISTS streak_freezes INTEGER NOT NULL DEFAULT 0;
ALTER TABLE gamification_profiles ADD COLUMN IF NOT EXISTS grace_used_at TIMESTAMPTZ;

-- 3. Generated Mission Instances (daily / weekly / personal)
CREATE TABLE IF NOT EXISTS mission_instances (
    id TEXT PRIMARY KEY,
    employee_id TEXT NOT NULL,
    mission_key TEXT NOT NULL,
    cadence TEXT NOT NULL DEFAULT 'daily',
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    category TEXT NOT NULL,
    xp_reward INTEGER NOT NULL DEFAULT 25,
    points_reward INTEGER NOT NULL DEFAULT 25,
    deep_link TEXT NOT NULL,
    trigger_event TEXT NOT NULL,
    target_count INTEGER NOT NULL DEFAULT 1,
    current_count INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'active',
    expires_at TIMESTAMPTZ NOT NULL,
    completed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS ux_mission_instances_emp_key
    ON mission_instances (employee_id, mission_key);

-- 4. Leaderboard Snapshots
CREATE TABLE IF NOT EXISTS leaderboard_snapshots (
    id TEXT PRIMARY KEY,
    scope TEXT NOT NULL,
    scope_key TEXT NOT NULL DEFAULT 'company',
    period TEXT NOT NULL,
    entries JSONB NOT NULL DEFAULT '[]'::jsonb,
    computed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Privacy & Wellbeing Preferences
CREATE TABLE IF NOT EXISTS gamification_privacy (
    id TEXT,
    employee_id TEXT PRIMARY KEY,
    leaderboard_opt_in BOOLEAN NOT NULL DEFAULT TRUE,
    anonymous_display BOOLEAN NOT NULL DEFAULT FALSE,
    hide_my_rank BOOLEAN NOT NULL DEFAULT FALSE,
    mute_celebrations BOOLEAN NOT NULL DEFAULT FALSE,
    weekly_summary_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Reward Stock & Claim Fulfilment
ALTER TABLE reward_items ADD COLUMN IF NOT EXISTS stock_remaining INTEGER;
ALTER TABLE reward_claims ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'pending';
ALTER TABLE reward_claims ADD COLUMN IF NOT EXISTS idempotency_key TEXT;
ALTER TABLE reward_claims ADD COLUMN IF NOT EXISTS fulfilled_at TIMESTAMPTZ;
ALTER TABLE reward_claims ADD COLUMN IF NOT EXISTS admin_note TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS ux_reward_claims_idempotency
    ON reward_claims (employee_id, reward_id);

-- 7. Hint Uses (persisted so penalty applies on step evaluation)
CREATE TABLE IF NOT EXISTS challenge_hint_uses (
    id TEXT PRIMARY KEY,
    employee_id TEXT NOT NULL,
    challenge_id TEXT NOT NULL,
    step_id TEXT NOT NULL,
    hint_level INTEGER NOT NULL,
    xp_penalty INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. Gamification Audit Log & Suspicious Pattern Flags
CREATE TABLE IF NOT EXISTS gamification_audit_log (
    id TEXT PRIMARY KEY,
    employee_id TEXT,
    actor_id TEXT,
    action TEXT NOT NULL,
    detail TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS gamification_suspicious_flags (
    id TEXT PRIMARY KEY,
    employee_id TEXT NOT NULL,
    rule_code TEXT NOT NULL,
    severity TEXT NOT NULL DEFAULT 'medium',
    detail TEXT NOT NULL,
    resolved BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

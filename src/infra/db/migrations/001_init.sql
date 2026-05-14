-- ============================================================================
-- MindVault — Initial schema (PostgreSQL 14+ with pgvector)
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS vector;
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- ---------------- USERS ----------------
CREATE TABLE IF NOT EXISTS users (
    id              BIGSERIAL PRIMARY KEY,
    telegram_id     BIGINT UNIQUE NOT NULL,
    username        TEXT,
    first_name      TEXT,
    last_name       TEXT,
    language_code   TEXT DEFAULT 'ar',
    plan            TEXT NOT NULL DEFAULT 'free' CHECK (plan IN ('free','premium')),
    plan_expires_at TIMESTAMPTZ,
    is_blocked      BOOLEAN NOT NULL DEFAULT FALSE,
    settings        JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_seen_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_users_telegram_id ON users (telegram_id);
CREATE INDEX IF NOT EXISTS idx_users_plan ON users (plan);

-- ---------------- CATEGORIES ----------------
CREATE TABLE IF NOT EXISTS categories (
    id          BIGSERIAL PRIMARY KEY,
    user_id     BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name        TEXT NOT NULL,
    slug        TEXT NOT NULL,
    color       TEXT,
    icon        TEXT,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (user_id, slug)
);
CREATE INDEX IF NOT EXISTS idx_categories_user ON categories (user_id);

-- ---------------- TAGS ----------------
CREATE TABLE IF NOT EXISTS tags (
    id          BIGSERIAL PRIMARY KEY,
    user_id     BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name        TEXT NOT NULL,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (user_id, name)
);
CREATE INDEX IF NOT EXISTS idx_tags_user ON tags (user_id);

-- ---------------- ITEMS ----------------
CREATE TABLE IF NOT EXISTS items (
    id              BIGSERIAL PRIMARY KEY,
    user_id         BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    category_id     BIGINT REFERENCES categories(id) ON DELETE SET NULL,

    kind            TEXT NOT NULL CHECK (kind IN
                    ('idea','note','task','link','quote','project','photo','document','voice','video','audio')),
    title           TEXT,
    content         TEXT,
    summary         TEXT,
    url             TEXT,

    file_id         TEXT,
    file_unique_id  TEXT,
    file_name       TEXT,
    file_mime       TEXT,
    file_size       INTEGER,

    duration_sec    INTEGER,
    transcript      TEXT,

    status          TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','archived','deleted')),
    is_pinned       BOOLEAN NOT NULL DEFAULT FALSE,
    importance      SMALLINT NOT NULL DEFAULT 0,

    source_chat_id  BIGINT,
    source_msg_id   BIGINT,

    metadata        JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_items_user ON items (user_id);
CREATE INDEX IF NOT EXISTS idx_items_user_kind ON items (user_id, kind);
CREATE INDEX IF NOT EXISTS idx_items_user_created ON items (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_items_user_status ON items (user_id, status);
CREATE INDEX IF NOT EXISTS idx_items_content_trgm ON items USING gin (content gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_items_metadata ON items USING gin (metadata);

-- ---------------- ITEM <-> TAG ----------------
CREATE TABLE IF NOT EXISTS item_tags (
    item_id BIGINT NOT NULL REFERENCES items(id) ON DELETE CASCADE,
    tag_id  BIGINT NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
    PRIMARY KEY (item_id, tag_id)
);
CREATE INDEX IF NOT EXISTS idx_item_tags_tag ON item_tags (tag_id);

-- ---------------- EMBEDDINGS (pgvector) ----------------
-- 1536 dims = text-embedding-3-small / ada-002
CREATE TABLE IF NOT EXISTS embeddings (
    item_id     BIGINT PRIMARY KEY REFERENCES items(id) ON DELETE CASCADE,
    user_id     BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    embedding   vector(1536) NOT NULL,
    model       TEXT NOT NULL,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_embeddings_user ON embeddings (user_id);
-- HNSW index for fast ANN search (cosine)
CREATE INDEX IF NOT EXISTS idx_embeddings_hnsw
    ON embeddings USING hnsw (embedding vector_cosine_ops);

-- ---------------- LINKS (graph of related items) ----------------
CREATE TABLE IF NOT EXISTS links (
    id          BIGSERIAL PRIMARY KEY,
    user_id     BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    src_item_id BIGINT NOT NULL REFERENCES items(id) ON DELETE CASCADE,
    dst_item_id BIGINT NOT NULL REFERENCES items(id) ON DELETE CASCADE,
    relation    TEXT NOT NULL DEFAULT 'related',
    score       REAL NOT NULL DEFAULT 0,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (src_item_id, dst_item_id, relation),
    CHECK (src_item_id <> dst_item_id)
);
CREATE INDEX IF NOT EXISTS idx_links_user ON links (user_id);
CREATE INDEX IF NOT EXISTS idx_links_src ON links (src_item_id);
CREATE INDEX IF NOT EXISTS idx_links_dst ON links (dst_item_id);

-- ---------------- REMINDERS ----------------
CREATE TABLE IF NOT EXISTS reminders (
    id          BIGSERIAL PRIMARY KEY,
    user_id     BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    item_id     BIGINT REFERENCES items(id) ON DELETE CASCADE,
    text        TEXT NOT NULL,
    remind_at   TIMESTAMPTZ NOT NULL,
    sent_at     TIMESTAMPTZ,
    status      TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','sent','cancelled')),
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_reminders_due ON reminders (status, remind_at);
CREATE INDEX IF NOT EXISTS idx_reminders_user ON reminders (user_id);

-- ---------------- AI USAGE ----------------
CREATE TABLE IF NOT EXISTS ai_usage (
    id              BIGSERIAL PRIMARY KEY,
    user_id         BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    operation       TEXT NOT NULL,
    model           TEXT NOT NULL,
    prompt_tokens   INTEGER NOT NULL DEFAULT 0,
    completion_tokens INTEGER NOT NULL DEFAULT 0,
    total_tokens    INTEGER NOT NULL DEFAULT 0,
    cost_usd        NUMERIC(10,6) NOT NULL DEFAULT 0,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_ai_usage_user_date ON ai_usage (user_id, created_at DESC);

-- ---------------- DAILY QUOTAS ----------------
CREATE TABLE IF NOT EXISTS quotas (
    user_id     BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    day         DATE NOT NULL,
    ai_queries  INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (user_id, day)
);

-- ---------------- ACTIVITY LOG ----------------
CREATE TABLE IF NOT EXISTS activity_log (
    id          BIGSERIAL PRIMARY KEY,
    user_id     BIGINT REFERENCES users(id) ON DELETE SET NULL,
    action      TEXT NOT NULL,
    payload     JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_activity_user_time ON activity_log (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_activity_action ON activity_log (action);

-- ---------------- updated_at trigger ----------------
CREATE OR REPLACE FUNCTION set_updated_at() RETURNS TRIGGER AS $$
BEGIN NEW.updated_at = NOW(); RETURN NEW; END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_items_updated ON items;
CREATE TRIGGER trg_items_updated BEFORE UPDATE ON items
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_users_updated ON users;
CREATE TRIGGER trg_users_updated BEFORE UPDATE ON users
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

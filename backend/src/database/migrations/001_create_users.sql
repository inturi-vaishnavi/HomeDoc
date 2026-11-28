CREATE TABLE users (
    id TEXT PRIMARY KEY,

    full_name TEXT NOT NULL
        CHECK(length(trim(full_name)) BETWEEN 2 AND 100),

    email TEXT NOT NULL COLLATE NOCASE UNIQUE,

    password_hash TEXT NOT NULL,

    is_active INTEGER NOT NULL DEFAULT 1
        CHECK(is_active IN (0, 1)),

    email_verified_at TEXT,

    created_at TEXT NOT NULL
        DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),

    updated_at TEXT NOT NULL
        DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

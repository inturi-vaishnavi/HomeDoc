
CREATE TABLE user_preferences (
    id TEXT PRIMARY KEY,

    user_id TEXT NOT NULL UNIQUE,

    timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata',

    reminder_enabled INTEGER NOT NULL DEFAULT 1
        CHECK(reminder_enabled IN (0, 1)),

    preferred_language TEXT NOT NULL DEFAULT 'en',

    created_at TEXT NOT NULL
        DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),

    updated_at TEXT NOT NULL
        DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),

    FOREIGN KEY (user_id)
        REFERENCES users(id)
        ON DELETE CASCADE
);

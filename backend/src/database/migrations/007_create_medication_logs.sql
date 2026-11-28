CREATE TABLE medication_logs (
    id TEXT PRIMARY KEY,

    user_id TEXT NOT NULL,

    medication_id TEXT NOT NULL,

    scheduled_for TEXT NOT NULL,

    status TEXT NOT NULL
        CHECK(status IN (
            'taken',
            'skipped',
            'missed'
        )),

    taken_at TEXT,

    notes TEXT,

    created_at TEXT NOT NULL
        DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),

    FOREIGN KEY (user_id)
        REFERENCES users(id)
        ON DELETE CASCADE,

    FOREIGN KEY (medication_id)
        REFERENCES medications(id)
        ON DELETE CASCADE,

    UNIQUE (medication_id, scheduled_for)
);

CREATE INDEX idx_medication_logs_user_id
    ON medication_logs(user_id);

CREATE INDEX idx_medication_logs_medication_id
    ON medication_logs(medication_id);

CREATE INDEX idx_medication_logs_scheduled_for
    ON medication_logs(user_id, scheduled_for);

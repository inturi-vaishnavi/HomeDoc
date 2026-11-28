CREATE TABLE audit_logs (
    id TEXT PRIMARY KEY,

    user_id TEXT,

    action TEXT NOT NULL,

    entity_type TEXT NOT NULL,

    entity_id TEXT,

    metadata TEXT,

    created_at TEXT NOT NULL
        DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),

    FOREIGN KEY (user_id)
        REFERENCES users(id)
        ON DELETE SET NULL
);

CREATE INDEX idx_audit_logs_user_id
    ON audit_logs(user_id);

CREATE INDEX idx_audit_logs_action
    ON audit_logs(action);

CREATE INDEX idx_audit_logs_created_at
    ON audit_logs(created_at);

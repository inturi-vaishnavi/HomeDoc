CREATE TABLE medications (
    id TEXT PRIMARY KEY,

    user_id TEXT NOT NULL,

    source_document_id TEXT,

    medicine_name TEXT NOT NULL,

    dosage TEXT NOT NULL,

    route TEXT NOT NULL DEFAULT 'oral',

    frequency TEXT NOT NULL,

    schedule_times TEXT,

    start_date TEXT NOT NULL,

    end_date TEXT,

    instructions TEXT,

    status TEXT NOT NULL DEFAULT 'active'
        CHECK(status IN (
            'active',
            'paused',
            'completed'
        )),

    created_at TEXT NOT NULL
        DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),

    updated_at TEXT NOT NULL
        DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),

    FOREIGN KEY (user_id)
        REFERENCES users(id)
        ON DELETE CASCADE,

    FOREIGN KEY (source_document_id)
        REFERENCES medical_documents(id)
        ON DELETE SET NULL
);

CREATE INDEX idx_medications_user_id
    ON medications(user_id);

CREATE INDEX idx_medications_status
    ON medications(user_id, status);

CREATE INDEX idx_medications_source_document
    ON medications(source_document_id);

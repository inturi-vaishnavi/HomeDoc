CREATE TABLE medical_documents (
    id TEXT PRIMARY KEY,

    user_id TEXT NOT NULL,

    original_filename TEXT NOT NULL,

    storage_filename TEXT NOT NULL UNIQUE,

    document_type TEXT NOT NULL
        CHECK(document_type IN (
            'prescription',
            'blood_report',
            'scan_report',
            'discharge_summary',
            'medical_bill',
            'other'
        )),

    mime_type TEXT NOT NULL,

    file_size INTEGER NOT NULL
        CHECK(file_size > 0),

    file_hash TEXT NOT NULL,

    processing_status TEXT NOT NULL DEFAULT 'uploaded'
        CHECK(processing_status IN (
            'uploaded',
            'processing',
            'extracted',
            'failed'
        )),

    uploaded_at TEXT NOT NULL
        DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),

    deleted_at TEXT,

    FOREIGN KEY (user_id)
        REFERENCES users(id)
        ON DELETE CASCADE
);

CREATE INDEX idx_medical_documents_user_id
    ON medical_documents(user_id);

CREATE INDEX idx_medical_documents_uploaded_at
    ON medical_documents(user_id, uploaded_at);

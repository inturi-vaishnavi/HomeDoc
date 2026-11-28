
CREATE TABLE document_extractions (
    id TEXT PRIMARY KEY,

    document_id TEXT NOT NULL,

    user_id TEXT NOT NULL,

    extraction_method TEXT NOT NULL
        CHECK(extraction_method IN (
            'local_text',
            'ai',
            'manual'
        )),

    extracted_text TEXT,

    extracted_data TEXT,

    review_status TEXT NOT NULL DEFAULT 'pending_review'
        CHECK(review_status IN (
            'pending_review',
            'confirmed',
            'rejected',
            'needs_correction'
        )),

    error_message TEXT,

    created_at TEXT NOT NULL
        DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),

    reviewed_at TEXT,

    FOREIGN KEY (document_id)
        REFERENCES medical_documents(id)
        ON DELETE CASCADE,

    FOREIGN KEY (user_id)
        REFERENCES users(id)
        ON DELETE CASCADE
);

CREATE INDEX idx_document_extractions_document_id
    ON document_extractions(document_id);

CREATE INDEX idx_document_extractions_user_id
    ON document_extractions(user_id);

CREATE INDEX idx_document_extractions_review_status
    ON document_extractions(user_id, review_status);

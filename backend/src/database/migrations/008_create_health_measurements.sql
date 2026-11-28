CREATE TABLE health_measurements (
    id TEXT PRIMARY KEY,

    user_id TEXT NOT NULL,

    source_document_id TEXT,

    metric_type TEXT NOT NULL
        CHECK(metric_type IN (
            'blood_pressure',
            'blood_glucose',
            'heart_rate',
            'weight',
            'temperature',
            'oxygen_saturation'
        )),

    value REAL NOT NULL
        CHECK(value > 0),

    secondary_value REAL
        CHECK(secondary_value IS NULL OR secondary_value > 0),

    unit TEXT NOT NULL,

    measured_at TEXT NOT NULL,

    notes TEXT,

    created_at TEXT NOT NULL
        DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),

    FOREIGN KEY (user_id)
        REFERENCES users(id)
        ON DELETE CASCADE,

    FOREIGN KEY (source_document_id)
        REFERENCES medical_documents(id)
        ON DELETE SET NULL,

    CHECK (
        (metric_type = 'blood_pressure' AND secondary_value IS NOT NULL)
        OR
        (metric_type != 'blood_pressure' AND secondary_value IS NULL)
    )
);

CREATE INDEX idx_health_measurements_user_id
    ON health_measurements(user_id);

CREATE INDEX idx_health_measurements_metric
    ON health_measurements(user_id, metric_type);

CREATE INDEX idx_health_measurements_measured_at
    ON health_measurements(user_id, measured_at);

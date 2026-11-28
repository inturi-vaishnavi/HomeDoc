CREATE TABLE appointments (
    id TEXT PRIMARY KEY,

    user_id TEXT NOT NULL,

    title TEXT NOT NULL,

    doctor_name TEXT,

    hospital_name TEXT,

    appointment_date TEXT NOT NULL,

    location TEXT,

    notes TEXT,

    status TEXT NOT NULL DEFAULT 'scheduled'
        CHECK(status IN (
            'scheduled',
            'completed',
            'cancelled'
        )),

    created_at TEXT NOT NULL
        DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),

    updated_at TEXT NOT NULL
        DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),

    FOREIGN KEY (user_id)
        REFERENCES users(id)
        ON DELETE CASCADE
);

CREATE INDEX idx_appointments_user_id
    ON appointments(user_id);

CREATE INDEX idx_appointments_date
    ON appointments(user_id, appointment_date);

CREATE INDEX idx_appointments_status
    ON appointments(user_id, status);

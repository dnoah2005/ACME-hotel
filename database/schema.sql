-- ACME Hotel PostgreSQL design. This file is not connected to the browser demo.
-- Alternative design only: NOT a migration or replacement for backend/src/main/resources/schema.sql.
-- Run once in an EMPTY database. The exclusion constraint needs btree_gist.
BEGIN;
CREATE EXTENSION IF NOT EXISTS btree_gist;

CREATE TABLE user_account (
    user_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    login VARCHAR(40) NOT NULL UNIQUE,
    password_hash CHAR(64) NOT NULL,
    password_salt VARCHAR(100) NOT NULL,
    password_iterations INTEGER NOT NULL DEFAULT 100000 CHECK (password_iterations >= 100000),
    role VARCHAR(10) NOT NULL CHECK (role IN ('admin', 'employee', 'customer')),
    first_name VARCHAR(80) NOT NULL CHECK (length(trim(first_name)) > 0),
    last_name VARCHAR(80) NOT NULL CHECK (length(trim(last_name)) > 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (user_id, role),
    CHECK (login = lower(login) AND login ~ '^[a-z0-9._-]{3,40}$'),
    CHECK (password_hash ~ '^[0-9a-f]{64}$')
);

CREATE TABLE customer_profile (
    customer_id BIGINT PRIMARY KEY,
    role VARCHAR(10) NOT NULL DEFAULT 'customer' CHECK (role = 'customer'),
    email VARCHAR(254) NOT NULL CHECK (position('@' IN email) > 1),
    postal_address VARCHAR(300) NOT NULL CHECK (length(trim(postal_address)) > 0),
    FOREIGN KEY (customer_id, role) REFERENCES user_account (user_id, role)
);

CREATE TABLE employee_profile (
    employee_id BIGINT PRIMARY KEY,
    role VARCHAR(10) NOT NULL DEFAULT 'employee' CHECK (role = 'employee'),
    created_by BIGINT NOT NULL REFERENCES user_account (user_id),
    FOREIGN KEY (employee_id, role) REFERENCES user_account (user_id, role)
);

CREATE TABLE payment_profile (
    payment_profile_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    customer_id BIGINT NOT NULL UNIQUE REFERENCES customer_profile (customer_id),
    provider_token TEXT,
    card_last_four CHAR(4) NOT NULL CHECK (card_last_four ~ '^[0-9]{4}$'),
    expiration_year SMALLINT NOT NULL CHECK (expiration_year BETWEEN 2000 AND 9999),
    expiration_month SMALLINT NOT NULL CHECK (expiration_month BETWEEN 1 AND 12)
    -- Full card numbers and CRC/CVV codes are deliberately not stored.
);

CREATE TABLE room (
    room_number SMALLINT PRIMARY KEY,
    floor_number SMALLINT NOT NULL CHECK (floor_number BETWEEN 1 AND 5),
    floor_position SMALLINT NOT NULL CHECK (floor_position BETWEEN 1 AND 12),
    view_type TEXT GENERATED ALWAYS AS
        (CASE WHEN floor_position <= 6 THEN 'ocean' ELSE 'pool' END) STORED,
    bed_type TEXT GENERATED ALWAYS AS
        (CASE WHEN floor_position % 2 = 0 THEN 'double_queen' ELSE 'single_king' END) STORED,
    base_rate_cents INTEGER NOT NULL DEFAULT 10000 CHECK (base_rate_cents > 0),
    UNIQUE (floor_number, floor_position),
    CHECK (room_number = floor_number * 100 + floor_position)
);

CREATE TABLE room_rate_period (
    rate_period_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    room_number SMALLINT REFERENCES room (room_number), -- NULL means all rooms.
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    nightly_rate_cents INTEGER NOT NULL CHECK (nightly_rate_cents BETWEEN 1 AND 100000000),
    created_by BIGINT NOT NULL REFERENCES user_account (user_id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CHECK (end_date > start_date AND end_date - start_date <= 366)
    -- Highest matching rate_period_id wins for each room/night.
);

CREATE TABLE reservation (
    reservation_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    confirmation_code VARCHAR(40) NOT NULL UNIQUE,
    customer_id BIGINT NOT NULL REFERENCES customer_profile (customer_id),
    room_number SMALLINT NOT NULL REFERENCES room (room_number),
    guest_name VARCHAR(161) NOT NULL,
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    status VARCHAR(15) NOT NULL DEFAULT 'upcoming'
        CHECK (status IN ('upcoming', 'checked_in', 'checked_out', 'cancelled')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    checked_in_at TIMESTAMPTZ,
    checked_out_at TIMESTAMPTZ,
    cancelled_at TIMESTAMPTZ,
    CHECK (end_date > start_date AND end_date - start_date <= 366),
    CHECK (checked_out_at IS NULL OR checked_in_at IS NOT NULL),
    CHECK (checked_out_at IS NULL OR checked_out_at >= checked_in_at),
    CHECK (status <> 'checked_in' OR checked_in_at IS NOT NULL),
    CHECK (status <> 'checked_out' OR checked_out_at IS NOT NULL),
    CHECK (status <> 'cancelled' OR cancelled_at IS NOT NULL),
    EXCLUDE USING gist (
        room_number WITH =,
        daterange(start_date, end_date, '[)') WITH &&
    ) WHERE (status IN ('upcoming', 'checked_in'))
);

-- An overdue occupied room must be released by checkout before its next check-in.
CREATE UNIQUE INDEX one_checked_in_guest_per_room
    ON reservation (room_number) WHERE status = 'checked_in';
CREATE INDEX reservation_customer_dates ON reservation (customer_id, start_date);
CREATE INDEX reservation_guest_name ON reservation (lower(guest_name));

CREATE TABLE reservation_night (
    reservation_id BIGINT NOT NULL REFERENCES reservation (reservation_id),
    night_date DATE NOT NULL,
    quoted_rate_cents INTEGER NOT NULL CHECK (quoted_rate_cents BETWEEN 1 AND 100000000),
    PRIMARY KEY (reservation_id, night_date)
);

CREATE TABLE guest_charge (
    charge_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    reservation_id BIGINT NOT NULL REFERENCES reservation (reservation_id),
    description VARCHAR(200) NOT NULL CHECK (length(trim(description)) > 0),
    amount_cents INTEGER NOT NULL CHECK (amount_cents BETWEEN 1 AND 100000000),
    charge_date DATE NOT NULL DEFAULT CURRENT_DATE,
    added_by BIGINT NOT NULL REFERENCES employee_profile (employee_id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE checkout_record (
    checkout_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    reservation_id BIGINT NOT NULL UNIQUE REFERENCES reservation (reservation_id),
    checkout_date DATE NOT NULL DEFAULT CURRENT_DATE,
    processed_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    processed_by BIGINT NOT NULL REFERENCES employee_profile (employee_id),
    card_last_four CHAR(4) NOT NULL CHECK (card_last_four ~ '^[0-9]{4}$'),
    expiration_year SMALLINT NOT NULL CHECK (expiration_year BETWEEN 2000 AND 9999),
    expiration_month SMALLINT NOT NULL CHECK (expiration_month BETWEEN 1 AND 12),
    payment_reference TEXT,
    total_charge_cents BIGINT NOT NULL CHECK (total_charge_cents >= 0)
);

CREATE TABLE checkout_line (
    checkout_id BIGINT NOT NULL REFERENCES checkout_record (checkout_id),
    line_number INTEGER NOT NULL CHECK (line_number > 0),
    service_date DATE NOT NULL,
    description VARCHAR(200) NOT NULL,
    amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
    PRIMARY KEY (checkout_id, line_number)
);

-- Exactly 60 rooms; all default to $100 per night.
INSERT INTO room (room_number, floor_number, floor_position)
SELECT floors.n * 100 + positions.n, floors.n, positions.n
FROM generate_series(1, 5) AS floors(n)
CROSS JOIN generate_series(1, 12) AS positions(n);

-- Development-only initial admin/admin using PBKDF2-HMAC-SHA256, 100000 iterations.
-- New users and password changes require a freshly generated random salt.
INSERT INTO user_account (login, password_hash, password_salt, role, first_name, last_name)
VALUES ('admin', '91c8d27ff41352fd76fee75dc7eda072cd8305861dadef13c91cdf8a2eb8a271',
        'acme-initial-admin-demo', 'admin', 'Hotel', 'Administrator');
COMMIT;

CREATE TABLE IF NOT EXISTS users (
  uid BIGSERIAL PRIMARY KEY, login VARCHAR(60) UNIQUE NOT NULL, password_hash VARCHAR(128) NOT NULL,
  role VARCHAR(15) NOT NULL CHECK (role IN ('ADMIN','EMPLOYEE','CUSTOMER')),
  first_name VARCHAR(80) NOT NULL, last_name VARCHAR(80) NOT NULL, email VARCHAR(160),
  postal_address TEXT, cc_number VARCHAR(32), card_expiration VARCHAR(10), card_crc VARCHAR(8)
);
CREATE TABLE IF NOT EXISTS rooms (
  room_number VARCHAR(3) PRIMARY KEY, view_type VARCHAR(10) NOT NULL CHECK (view_type IN ('OCEAN','POOL')),
  bed_type VARCHAR(20) NOT NULL CHECK (bed_type IN ('SINGLE_KING','DOUBLE_QUEEN'))
);
CREATE TABLE IF NOT EXISTS reservations (
  rid BIGSERIAL PRIMARY KEY, uid BIGINT NOT NULL REFERENCES users(uid), room_number VARCHAR(3) NOT NULL REFERENCES rooms(room_number),
  start_date DATE NOT NULL, end_date DATE NOT NULL, status VARCHAR(15) NOT NULL DEFAULT 'BOOKED' CHECK (status IN ('BOOKED','CHECKED_IN','CHECKED_OUT','CANCELLED')),
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP, CHECK (end_date > start_date)
);
CREATE TABLE IF NOT EXISTS room_prices (
  rpid BIGSERIAL PRIMARY KEY, room_number VARCHAR(3) REFERENCES rooms(room_number), start_date DATE NOT NULL, end_date DATE NOT NULL,
  nightly_price NUMERIC(10,2) NOT NULL CHECK (nightly_price >= 0), CHECK (end_date >= start_date)
);
CREATE TABLE IF NOT EXISTS charges (
  chid BIGSERIAL PRIMARY KEY, rid BIGINT NOT NULL REFERENCES reservations(rid), description VARCHAR(200) NOT NULL,
  amount NUMERIC(10,2) NOT NULL CHECK (amount >= 0), charged_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS checkout_records (
  coid BIGSERIAL PRIMARY KEY, rid BIGINT UNIQUE NOT NULL REFERENCES reservations(rid), cc_number VARCHAR(32) NOT NULL,
  checkout_date DATE NOT NULL, total_charge NUMERIC(10,2) NOT NULL
);
INSERT INTO users(login,password_hash,role,first_name,last_name) VALUES
 ('admin','8c6976e5b5410415bde908bd4dee15dfb167a9c873fc4bb8a81f6f2ab448a918','ADMIN','System','Administrator')
ON CONFLICT (login) DO NOTHING;
INSERT INTO rooms(room_number,view_type,bed_type)
SELECT floor::text || LPAD(number::text,2,'0'), CASE WHEN number <= 6 THEN 'OCEAN' ELSE 'POOL' END,
 CASE WHEN number % 2 = 0 THEN 'DOUBLE_QUEEN' ELSE 'SINGLE_KING' END
FROM generate_series(1,5) floor CROSS JOIN generate_series(1,12) number
ON CONFLICT (room_number) DO NOTHING;

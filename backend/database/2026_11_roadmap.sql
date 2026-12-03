-- Kora roadmap migration (Nov 2026). Run once on top of kickoff_db.sql + existing migrations:
--   mysql -u kora_user -p kickoff_db < backend/database/2026_11_roadmap.sql
-- Adds: bookings & payments (fill-or-refund), waitlist, match chat, recurring series,
-- pitch blocked hours, pitch details for search/geo, player ratings & no-shows, user language,
-- push dedupe log.

ALTER TABLE pitches
    ADD COLUMN description TEXT NULL,
    ADD COLUMN latitude DECIMAL(9,6) NULL,
    ADD COLUMN longitude DECIMAL(9,6) NULL,
    ADD COLUMN surface ENUM('artificial','natural','indoor','concrete') NULL,
    ADD COLUMN is_indoor TINYINT(1) NOT NULL DEFAULT 0;

ALTER TABLE matches
    ADD COLUMN min_players INT NULL,
    ADD COLUMN fill_deadline DATETIME NULL,
    ADD COLUMN series_id INT NULL,
    ADD COLUMN confirmed_at DATETIME NULL,
    ADD INDEX idx_matches_pitch_date (pitch_id, match_date),
    ADD INDEX idx_matches_status_date (status, match_date);

ALTER TABLE match_players
    ADD COLUMN no_show TINYINT(1) NOT NULL DEFAULT 0,
    ADD UNIQUE KEY uniq_match_player (match_id, player_id);

ALTER TABLE users
    ADD COLUMN language VARCHAR(5) NOT NULL DEFAULT 'en';

ALTER TABLE pitch_reviews
    ADD UNIQUE KEY uniq_review (pitch_id, player_id);

-- One booking per game: what the pitch costs, Kora's fee and what each player pays.
CREATE TABLE IF NOT EXISTS bookings (
    id INT AUTO_INCREMENT PRIMARY KEY,
    match_id INT NOT NULL UNIQUE,
    pitch_cost DECIMAL(10,2) NOT NULL,
    fee DECIMAL(10,2) NOT NULL,
    total DECIMAL(10,2) NOT NULL,
    per_player DECIMAL(10,2) NOT NULL,
    status ENUM('collecting','confirmed','cancelled','settled') NOT NULL DEFAULT 'collecting',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (match_id) REFERENCES matches(id) ON DELETE CASCADE
);

-- Each player's share. Authorised on join, captured once the game reaches its minimum,
-- released if it doesn't fill by the deadline or the player leaves before that.
CREATE TABLE IF NOT EXISTS payments (
    id INT AUTO_INCREMENT PRIMARY KEY,
    booking_id INT NOT NULL,
    match_id INT NOT NULL,
    player_id INT NOT NULL,
    amount DECIMAL(10,2) NOT NULL,
    refunded DECIMAL(10,2) NOT NULL DEFAULT 0,
    provider VARCHAR(20) NOT NULL,
    provider_ref VARCHAR(255) NOT NULL,
    status ENUM('authorized','captured','released','refunded') NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_payments_match (match_id),
    FOREIGN KEY (booking_id) REFERENCES bookings(id) ON DELETE CASCADE,
    FOREIGN KEY (player_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS match_waitlist (
    id INT AUTO_INCREMENT PRIMARY KEY,
    match_id INT NOT NULL,
    player_id INT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uniq_wait (match_id, player_id),
    FOREIGN KEY (match_id) REFERENCES matches(id) ON DELETE CASCADE,
    FOREIGN KEY (player_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS match_messages (
    id INT AUTO_INCREMENT PRIMARY KEY,
    match_id INT NOT NULL,
    user_id INT NOT NULL,
    body VARCHAR(500) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_messages_match (match_id, id),
    FOREIGN KEY (match_id) REFERENCES matches(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- Weekly recurring games. The cron job books the next occurrences two weeks ahead.
CREATE TABLE IF NOT EXISTS match_series (
    id INT AUTO_INCREMENT PRIMARY KEY,
    creator_id INT NOT NULL,
    pitch_id INT NOT NULL,
    match_type ENUM('public','private') NOT NULL,
    match_size ENUM('5v5','6v6','7v7','8v8','9v9','11v11') NOT NULL,
    duration INT NOT NULL,
    min_players INT NULL,
    weekday TINYINT NOT NULL,          -- 1 = Monday … 7 = Sunday
    start_time TIME NOT NULL,
    until_date DATE NOT NULL,
    active TINYINT(1) NOT NULL DEFAULT 1,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (creator_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (pitch_id) REFERENCES pitches(id)
);

-- Hours an owner closes the pitch (maintenance, private events).
CREATE TABLE IF NOT EXISTS pitch_blocks (
    id INT AUTO_INCREMENT PRIMARY KEY,
    pitch_id INT NOT NULL,
    starts_at DATETIME NOT NULL,
    ends_at DATETIME NOT NULL,
    reason VARCHAR(120) NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_blocks_pitch (pitch_id, starts_at),
    FOREIGN KEY (pitch_id) REFERENCES pitches(id) ON DELETE CASCADE
);

-- Post-game peer ratings (1–5).
CREATE TABLE IF NOT EXISTS player_ratings (
    id INT AUTO_INCREMENT PRIMARY KEY,
    match_id INT NOT NULL,
    rater_id INT NOT NULL,
    ratee_id INT NOT NULL,
    rating TINYINT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uniq_rating (match_id, rater_id, ratee_id),
    FOREIGN KEY (match_id) REFERENCES matches(id) ON DELETE CASCADE,
    FOREIGN KEY (rater_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (ratee_id) REFERENCES users(id) ON DELETE CASCADE
);

-- Stops the cron job sending the same push twice.
CREATE TABLE IF NOT EXISTS push_log (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    match_id INT NOT NULL,
    kind VARCHAR(30) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uniq_push (user_id, match_id, kind)
);

-- Existing games: give them a booking so prices show consistently.
INSERT INTO bookings (match_id, pitch_cost, fee, total, per_player, status)
SELECT m.id,
       ROUND(p.price_per_hour * m.duration / 60, 2),
       ROUND(GREATEST(5, p.price_per_hour * m.duration / 60 * 0.10), 2),
       ROUND(p.price_per_hour * m.duration / 60 + GREATEST(5, p.price_per_hour * m.duration / 60 * 0.10), 2),
       ROUND((p.price_per_hour * m.duration / 60 + GREATEST(5, p.price_per_hour * m.duration / 60 * 0.10)) / (CAST(m.match_size AS UNSIGNED) * 2), 2),
       CASE m.status WHEN 'cancelled' THEN 'cancelled' WHEN 'completed' THEN 'settled' ELSE 'confirmed' END
FROM matches m JOIN pitches p ON p.id = m.pitch_id
WHERE NOT EXISTS (SELECT 1 FROM bookings b WHERE b.match_id = m.id);

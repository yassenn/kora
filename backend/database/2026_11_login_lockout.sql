-- The login code (models/User.php) locks an account for 30 min after 5 wrong passwords, but no
-- migration ever created the columns it uses. Run this once; if MySQL says "Duplicate column",
-- your database already has them and you can ignore the error.
ALTER TABLE users
    ADD COLUMN failed_attempts INT NOT NULL DEFAULT 0,
    ADD COLUMN lockout_until DATETIME NULL;

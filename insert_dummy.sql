SET @user1_id = 0;
SET @user2_id = 0;
SET @match1_id = 0;
SET @match2_id = 0;

DELETE FROM users WHERE username IN ('dummyuser1', 'dummyuser2');

INSERT INTO users (username, email, password, user_type, is_verified, created_at)
VALUES ('dummyuser1', 'user1@example.com', '$2y$10$7OUcUKCL5W7tENvSM8MUHuv2F.rAJsFhVvAxSSnfIPK/AKNwNAj5e', 'player', 1, NOW());

SET @user1_id = LAST_INSERT_ID();

INSERT INTO users (username, email, password, user_type, is_verified, created_at)
VALUES ('dummyuser2', 'user2@example.com', '$2y$10$7OUcUKCL5W7tENvSM8MUHuv2F.rAJsFhVvAxSSnfIPK/AKNwNAj5e', 'player', 1, NOW());

SET @user2_id = LAST_INSERT_ID();

INSERT INTO matches (pitch_id, creator_id, match_type, match_size, duration, match_date, status, created_at)
VALUES (1, @user1_id, 'public', '5v5', 60, TIMESTAMP(DATE_ADD(CURDATE(), INTERVAL 1 DAY), '18:00:00'), 'scheduled', NOW());

SET @match1_id = LAST_INSERT_ID();

INSERT INTO matches (pitch_id, creator_id, match_type, match_size, duration, match_date, status, created_at)
VALUES (2, @user2_id, 'public', '5v5', 60, TIMESTAMP(DATE_ADD(CURDATE(), INTERVAL 1 DAY), '20:00:00'), 'scheduled', NOW());

SET @match2_id = LAST_INSERT_ID();

INSERT INTO match_players (match_id, player_id, goals, assists)
VALUES (@match1_id, @user1_id, 0, 0),
       (@match1_id, @user2_id, 0, 0),
       (@match2_id, @user1_id, 0, 0),
       (@match2_id, @user2_id, 0, 0);

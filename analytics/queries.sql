-- Ondine listening analytics. Replace `ondine-analytics-dev.ondine_dev` with your project and dataset.
-- Note: Event Hubs Capture wraps each event in an Avro record with a Body field. If you load the raw
-- capture files, first flatten Body into the play_events columns with a scheduled query or a view.

-- 1. Top tracks in the last 7 days
SELECT track_id, COUNT(*) AS starts
FROM `ondine-analytics-dev.ondine_dev.play_events`
WHERE action = 'start' AND at >= TIMESTAMP_SUB(CURRENT_TIMESTAMP(), INTERVAL 7 DAY)
GROUP BY track_id
ORDER BY starts DESC
LIMIT 20;

-- 2. Skip rate per track (skips within 30 seconds)
SELECT track_id,
       COUNTIF(action = 'skip' AND position_sec < 30) / NULLIF(COUNTIF(action = 'start'), 0) AS early_skip_rate
FROM `ondine-analytics-dev.ondine_dev.play_events`
WHERE at >= TIMESTAMP_SUB(CURRENT_TIMESTAMP(), INTERVAL 30 DAY)
GROUP BY track_id
HAVING COUNTIF(action = 'start') >= 50
ORDER BY early_skip_rate DESC;

-- 3. Daily active listeners
SELECT DATE(at) AS day, COUNT(DISTINCT user_id) AS listeners
FROM `ondine-analytics-dev.ondine_dev.play_events`
GROUP BY day
ORDER BY day DESC;

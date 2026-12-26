-- First Pass: one row per unit, one row per sensor, one row per reading.
DROP VIEW IF EXISTS sensor_quality; DROP VIEW IF EXISTS weekly_yield;
DROP TABLE IF EXISTS readings; DROP TABLE IF EXISTS units; DROP TABLE IF EXISTS sensors;
CREATE TABLE units (
  unit_id   INTEGER PRIMARY KEY,          -- 1 is the first unit tested, 1567 the last
  tested_at TEXT NOT NULL,
  failed    INTEGER NOT NULL CHECK (failed IN (0, 1))
);
CREATE TABLE sensors (sensor_id INTEGER PRIMARY KEY);
CREATE TABLE readings (
  unit_id   INTEGER NOT NULL REFERENCES units,
  sensor_id INTEGER NOT NULL REFERENCES sensors,
  value     REAL,                          -- NULL when the sensor recorded nothing
  PRIMARY KEY (unit_id, sensor_id)
) WITHOUT ROWID;

-- Yield by calendar week (weeks start on Monday).
CREATE VIEW weekly_yield AS
SELECT date(tested_at, 'weekday 0', '-6 days') AS week_start,
       COUNT(*)                                AS units,
       SUM(failed)                             AS failures,
       ROUND(1.0 - AVG(failed), 4)             AS first_pass_yield
FROM units GROUP BY week_start ORDER BY week_start;

-- Which sensors are usable? A sensor that never changes, or is mostly blank, can't warn anyone.
CREATE VIEW sensor_quality AS
SELECT sensor_id,
       ROUND(1.0 - COUNT(value) * 1.0 / COUNT(*), 4) AS blank_share,
       COUNT(DISTINCT value)                         AS distinct_values,
       CASE WHEN COUNT(DISTINCT value) <= 1           THEN 'never changes'
            WHEN COUNT(value) * 1.0 / COUNT(*) <= 0.5 THEN 'mostly blank'
            ELSE 'usable' END                        AS status
FROM readings GROUP BY sensor_id;

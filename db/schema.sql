-- Database schema for SudoAir web application

-- Create database (run manually if needed)
-- CREATE DATABASE sudoair;

-- Connect to the database
\c sudoair;

-- Devices table
CREATE TABLE IF NOT EXISTS devices (
    id SERIAL PRIMARY KEY,
    device_id VARCHAR(255) UNIQUE NOT NULL,
    device_name VARCHAR(255),
    location VARCHAR(255),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Air quality readings table
CREATE TABLE IF NOT EXISTS air_quality_readings (
    id SERIAL PRIMARY KEY,
    device_id VARCHAR(255) NOT NULL REFERENCES devices(device_id) ON DELETE CASCADE,
    timestamp TIMESTAMP NOT NULL,
    pm2_5 DECIMAL(10, 2),  -- PM2.5 in µg/m³
    pm10 DECIMAL(10, 2),   -- PM10 in µg/m³
    temperature_c DECIMAL(5, 2),  -- Temperature in Celsius
    humidity DECIMAL(5, 2),  -- Humidity percentage (optional)
    pressure DECIMAL(7, 2),  -- Pressure in hPa (optional)
    raw_data JSONB,  -- Store original JSON from Notehub
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Create indexes for better query performance
CREATE INDEX IF NOT EXISTS idx_device_id ON air_quality_readings(device_id);
CREATE INDEX IF NOT EXISTS idx_timestamp ON air_quality_readings(timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_device_timestamp ON air_quality_readings(device_id, timestamp DESC);

-- Function to calculate AQI from PM2.5
-- Based on US EPA AQI calculation
CREATE OR REPLACE FUNCTION calculate_aqi_pm25(pm25 DECIMAL)
RETURNS INTEGER AS $$
DECLARE
    aqi INTEGER;
    c DECIMAL;
    i_low INTEGER;
    i_high INTEGER;
    c_low DECIMAL;
    c_high DECIMAL;
BEGIN
    c := pm25;

    -- AQI breakpoints for PM2.5
    IF c >= 0 AND c < 12.1 THEN
        i_low := 0; i_high := 50; c_low := 0.0; c_high := 12.0;
    ELSIF c >= 12.1 AND c < 35.5 THEN
        i_low := 51; i_high := 100; c_low := 12.1; c_high := 35.4;
    ELSIF c >= 35.5 AND c < 55.5 THEN
        i_low := 101; i_high := 150; c_low := 35.5; c_high := 55.4;
    ELSIF c >= 55.5 AND c < 150.5 THEN
        i_low := 151; i_high := 200; c_low := 55.5; c_high := 150.4;
    ELSIF c >= 150.5 AND c < 250.5 THEN
        i_low := 201; i_high := 300; c_low := 150.5; c_high := 250.4;
    ELSIF c >= 250.5 AND c < 350.5 THEN
        i_low := 301; i_high := 400; c_low := 250.5; c_high := 350.4;
    ELSIF c >= 350.5 AND c < 500.5 THEN
        i_low := 401; i_high := 500; c_low := 350.5; c_high := 500.4;
    ELSE
        RETURN 500; -- Max out at 500
    END IF;

    aqi := ROUND(((i_high - i_low) / (c_high - c_low)) * (c - c_low) + i_low);
    RETURN aqi;
END;
$$ LANGUAGE plpgsql IMMUTABLE;

-- Function to calculate AQI from PM10
CREATE OR REPLACE FUNCTION calculate_aqi_pm10(pm10 DECIMAL)
RETURNS INTEGER AS $$
DECLARE
    aqi INTEGER;
    c DECIMAL;
    i_low INTEGER;
    i_high INTEGER;
    c_low DECIMAL;
    c_high DECIMAL;
BEGIN
    c := pm10;

    -- AQI breakpoints for PM10
    IF c >= 0 AND c < 55 THEN
        i_low := 0; i_high := 50; c_low := 0; c_high := 54;
    ELSIF c >= 55 AND c < 155 THEN
        i_low := 51; i_high := 100; c_low := 55; c_high := 154;
    ELSIF c >= 155 AND c < 255 THEN
        i_low := 101; i_high := 150; c_low := 155; c_high := 254;
    ELSIF c >= 255 AND c < 355 THEN
        i_low := 151; i_high := 200; c_low := 255; c_high := 354;
    ELSIF c >= 355 AND c < 425 THEN
        i_low := 201; i_high := 300; c_low := 355; c_high := 424;
    ELSIF c >= 425 AND c < 505 THEN
        i_low := 301; i_high := 400; c_low := 425; c_high := 504;
    ELSIF c >= 505 AND c < 605 THEN
        i_low := 401; i_high := 500; c_low := 505; c_high := 604;
    ELSE
        RETURN 500; -- Max out at 500
    END IF;

    aqi := ROUND(((i_high - i_low) / (c_high - c_low)) * (c - c_low) + i_low);
    RETURN aqi;
END;
$$ LANGUAGE plpgsql IMMUTABLE;

-- View for latest readings with calculated AQI
CREATE OR REPLACE VIEW latest_readings AS
SELECT
    d.device_id,
    d.device_name,
    d.location,
    aq.timestamp,
    aq.pm2_5,
    aq.pm10,
    aq.temperature_c,
    aq.humidity,
    aq.pressure,
    calculate_aqi_pm25(aq.pm2_5) as aqi_pm25,
    calculate_aqi_pm10(aq.pm10) as aqi_pm10
FROM devices d
LEFT JOIN LATERAL (
    SELECT *
    FROM air_quality_readings
    WHERE device_id = d.device_id
    ORDER BY timestamp DESC
    LIMIT 1
) aq ON true
ORDER BY d.device_id;

-- Insert sample devices (optional - for testing)
-- You can replace these with your actual device IDs
INSERT INTO devices (device_id, device_name, location) VALUES
    ('device_001', 'Sensor 1', 'Location 1'),
    ('device_002', 'Sensor 2', 'Location 2'),
    ('device_003', 'Sensor 3', 'Location 3'),
    ('device_004', 'Sensor 4', 'Location 4'),
    ('device_005', 'Sensor 5', 'Location 5'),
    ('device_006', 'Sensor 6', 'Location 6'),
    ('device_007', 'Sensor 7', 'Location 7'),
    ('device_008', 'Sensor 8', 'Location 8'),
    ('device_009', 'Sensor 9', 'Location 9'),
    ('device_010', 'Sensor 10', 'Location 10'),
    ('device_011', 'Sensor 11', 'Location 11'),
    ('device_012', 'Sensor 12', 'Location 12')
ON CONFLICT (device_id) DO NOTHING;

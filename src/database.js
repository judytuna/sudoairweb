const { Pool } = require('pg');

class Database {
    constructor(config) {
        this.pool = new Pool({
            host: config.host,
            port: config.port,
            database: config.database,
            user: config.user,
            password: config.password
        });

        // Test connection
        this.pool.on('connect', () => {
            console.log('Connected to PostgreSQL database');
        });

        this.pool.on('error', (err) => {
            console.error('Unexpected database error:', err);
        });
    }

    /**
     * Insert or update a device
     */
    async upsertDevice(deviceId, deviceName, location) {
        const query = `
            INSERT INTO devices (device_id, device_name, location, updated_at)
            VALUES ($1, $2, $3, CURRENT_TIMESTAMP)
            ON CONFLICT (device_id)
            DO UPDATE SET
                device_name = EXCLUDED.device_name,
                location = EXCLUDED.location,
                updated_at = CURRENT_TIMESTAMP
            RETURNING *;
        `;

        try {
            const result = await this.pool.query(query, [deviceId, deviceName, location]);
            return result.rows[0];
        } catch (error) {
            console.error('Error upserting device:', error);
            throw error;
        }
    }

    /**
     * Insert an air quality reading
     */
    async insertReading(reading) {
        const query = `
            INSERT INTO air_quality_readings
            (device_id, timestamp, pm2_5, pm10, temperature_c, humidity, pressure, raw_data)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
            RETURNING *;
        `;

        try {
            const result = await this.pool.query(query, [
                reading.deviceId,
                reading.timestamp,
                reading.pm2_5,
                reading.pm10,
                reading.temperature_c,
                reading.humidity,
                reading.pressure,
                JSON.stringify(reading.raw_data)
            ]);
            return result.rows[0];
        } catch (error) {
            console.error('Error inserting reading:', error);
            throw error;
        }
    }

    /**
     * Get all devices
     */
    async getDevices() {
        const query = 'SELECT * FROM devices ORDER BY device_id;';

        try {
            const result = await this.pool.query(query);
            return result.rows;
        } catch (error) {
            console.error('Error getting devices:', error);
            throw error;
        }
    }

    /**
     * Get latest readings for all devices with calculated AQI
     */
    async getLatestReadings() {
        const query = 'SELECT * FROM latest_readings ORDER BY device_id;';

        try {
            const result = await this.pool.query(query);
            return result.rows;
        } catch (error) {
            console.error('Error getting latest readings:', error);
            throw error;
        }
    }

    /**
     * Get historical readings for a device
     * @param {string} deviceId - Device ID
     * @param {Object} options - Query options
     * @param {Date} options.startTime - Start time for range
     * @param {Date} options.endTime - End time for range
     * @param {number} options.limit - Max number of results
     */
    async getDeviceReadings(deviceId, options = {}) {
        let query = `
            SELECT
                timestamp,
                pm2_5,
                pm10,
                temperature_c,
                humidity,
                pressure,
                calculate_aqi_pm25(pm2_5) as aqi_pm25,
                calculate_aqi_pm10(pm10) as aqi_pm10
            FROM air_quality_readings
            WHERE device_id = $1
        `;

        const params = [deviceId];
        let paramIndex = 2;

        if (options.startTime) {
            query += ` AND timestamp >= $${paramIndex}`;
            params.push(options.startTime);
            paramIndex++;
        }

        if (options.endTime) {
            query += ` AND timestamp <= $${paramIndex}`;
            params.push(options.endTime);
            paramIndex++;
        }

        query += ' ORDER BY timestamp DESC';

        if (options.limit) {
            query += ` LIMIT $${paramIndex}`;
            params.push(options.limit);
        }

        query += ';';

        try {
            const result = await this.pool.query(query, params);
            return result.rows;
        } catch (error) {
            console.error('Error getting device readings:', error);
            throw error;
        }
    }

    /**
     * Get hourly averaged readings for a device
     * @param {string} deviceId - Device ID
     * @param {Object} options - Query options
     * @param {Date} options.startTime - Start time for range
     * @param {Date} options.endTime - End time for range
     */
    async getHourlyAverages(deviceId, options = {}) {
        let query = `
            SELECT
                date_trunc('hour', timestamp) as hour,
                AVG(pm2_5) as avg_pm2_5,
                AVG(pm10) as avg_pm10,
                AVG(temperature_c) as avg_temperature_c,
                AVG(humidity) as avg_humidity,
                AVG(pressure) as avg_pressure,
                COUNT(*) as reading_count
            FROM air_quality_readings
            WHERE device_id = $1
        `;

        const params = [deviceId];
        let paramIndex = 2;

        if (options.startTime) {
            query += ` AND timestamp >= $${paramIndex}`;
            params.push(options.startTime);
            paramIndex++;
        }

        if (options.endTime) {
            query += ` AND timestamp <= $${paramIndex}`;
            params.push(options.endTime);
            paramIndex++;
        }

        query += `
            GROUP BY hour
            ORDER BY hour DESC
        `;

        if (options.limit) {
            query += ` LIMIT $${paramIndex}`;
            params.push(options.limit);
        }

        query += ';';

        try {
            const result = await this.pool.query(query, params);
            return result.rows;
        } catch (error) {
            console.error('Error getting hourly averages:', error);
            throw error;
        }
    }

    /**
     * Get readings for all devices in a time range
     */
    async getAllDeviceReadings(options = {}) {
        let query = `
            SELECT
                device_id,
                timestamp,
                pm2_5,
                pm10,
                temperature_c,
                humidity,
                pressure,
                calculate_aqi_pm25(pm2_5) as aqi_pm25,
                calculate_aqi_pm10(pm10) as aqi_pm10
            FROM air_quality_readings
            WHERE 1=1
        `;

        const params = [];
        let paramIndex = 1;

        if (options.startTime) {
            query += ` AND timestamp >= $${paramIndex}`;
            params.push(options.startTime);
            paramIndex++;
        }

        if (options.endTime) {
            query += ` AND timestamp <= $${paramIndex}`;
            params.push(options.endTime);
            paramIndex++;
        }

        query += ' ORDER BY device_id, timestamp DESC';

        if (options.limit) {
            query += ` LIMIT $${paramIndex}`;
            params.push(options.limit);
        }

        query += ';';

        try {
            const result = await this.pool.query(query, params);
            return result.rows;
        } catch (error) {
            console.error('Error getting all device readings:', error);
            throw error;
        }
    }

    /**
     * Close the database connection pool
     */
    async close() {
        await this.pool.end();
    }
}

module.exports = Database;

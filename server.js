require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const Database = require('./src/database');
const NotehubClient = require('./src/notehub');

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static('public'));

// Initialize database
const db = new Database({
    host: process.env.DB_HOST,
    port: process.env.DB_PORT,
    database: process.env.DB_NAME,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD
});

// Initialize Notehub client
const notehub = new NotehubClient(
    process.env.NOTEHUB_API_KEY,
    process.env.NOTEHUB_PROJECT_ID,
    process.env.NOTEHUB_BASE_URL
);

// ============================================
// API Routes
// ============================================

/**
 * GET /api/devices
 * Get all registered devices
 */
app.get('/api/devices', async (req, res) => {
    try {
        const devices = await db.getDevices();
        res.json({ success: true, data: devices });
    } catch (error) {
        console.error('Error in /api/devices:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

/**
 * GET /api/latest
 * Get latest readings for all devices with calculated AQI
 */
app.get('/api/latest', async (req, res) => {
    try {
        const readings = await db.getLatestReadings();
        res.json({ success: true, data: readings });
    } catch (error) {
        console.error('Error in /api/latest:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

/**
 * GET /api/device/:deviceId/readings
 * Get historical readings for a specific device
 * Query params:
 *   - startTime: ISO 8601 date string
 *   - endTime: ISO 8601 date string
 *   - limit: number of results
 */
app.get('/api/device/:deviceId/readings', async (req, res) => {
    try {
        const { deviceId } = req.params;
        const { startTime, endTime, limit } = req.query;

        const options = {};
        if (startTime) options.startTime = new Date(startTime);
        if (endTime) options.endTime = new Date(endTime);
        if (limit) options.limit = parseInt(limit);

        const readings = await db.getDeviceReadings(deviceId, options);
        res.json({ success: true, data: readings });
    } catch (error) {
        console.error('Error in /api/device/:deviceId/readings:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

/**
 * GET /api/device/:deviceId/hourly
 * Get hourly averaged readings for a specific device
 * Query params:
 *   - startTime: ISO 8601 date string
 *   - endTime: ISO 8601 date string
 *   - limit: number of results (hours)
 */
app.get('/api/device/:deviceId/hourly', async (req, res) => {
    try {
        const { deviceId } = req.params;
        const { startTime, endTime, limit } = req.query;

        const options = {};
        if (startTime) options.startTime = new Date(startTime);
        if (endTime) options.endTime = new Date(endTime);
        if (limit) options.limit = parseInt(limit);

        const readings = await db.getHourlyAverages(deviceId, options);
        res.json({ success: true, data: readings });
    } catch (error) {
        console.error('Error in /api/device/:deviceId/hourly:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

/**
 * GET /api/readings
 * Get all readings across all devices
 * Query params:
 *   - startTime: ISO 8601 date string
 *   - endTime: ISO 8601 date string
 *   - limit: number of results
 */
app.get('/api/readings', async (req, res) => {
    try {
        const { startTime, endTime, limit } = req.query;

        const options = {};
        if (startTime) options.startTime = new Date(startTime);
        if (endTime) options.endTime = new Date(endTime);
        if (limit) options.limit = parseInt(limit);

        const readings = await db.getAllDeviceReadings(options);
        res.json({ success: true, data: readings });
    } catch (error) {
        console.error('Error in /api/readings:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

/**
 * POST /api/sync
 * Manually trigger data sync from Notehub
 */
app.post('/api/sync', async (req, res) => {
    try {
        const result = await syncFromNotehub();
        res.json({ success: true, data: result });
    } catch (error) {
        console.error('Error in /api/sync:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

/**
 * GET /api/notehub/devices
 * Get devices directly from Notehub (for debugging)
 */
app.get('/api/notehub/devices', async (req, res) => {
    try {
        const devices = await notehub.getDevices();
        res.json({ success: true, data: devices });
    } catch (error) {
        console.error('Error in /api/notehub/devices:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// ============================================
// Data Sync Functions
// ============================================

/**
 * Sync data from Notehub to local database
 */
async function syncFromNotehub() {
    console.log('Starting Notehub data sync...');

    try {
        // Get latest readings from Notehub
        const readings = await notehub.getLatestReadings();
        console.log(`Fetched ${readings.length} readings from Notehub`);

        let inserted = 0;
        let devicesSynced = new Set();

        for (const reading of readings) {
            try {
                // Ensure device exists in database
                await db.upsertDevice(
                    reading.deviceId,
                    reading.deviceId, // You can update this with actual device name from Notehub
                    'Unknown' // You can update this with actual location
                );

                // Insert reading
                await db.insertReading(reading);
                inserted++;
                devicesSynced.add(reading.deviceId);
            } catch (error) {
                console.error(`Error syncing reading for device ${reading.deviceId}:`, error);
            }
        }

        console.log(`Sync complete: ${inserted} readings inserted from ${devicesSynced.size} devices`);

        return {
            readingsFetched: readings.length,
            readingsInserted: inserted,
            devicesSynced: devicesSynced.size
        };
    } catch (error) {
        console.error('Error during Notehub sync:', error);
        throw error;
    }
}

/**
 * Start automatic sync interval
 */
function startAutoSync() {
    const intervalMinutes = parseInt(process.env.DATA_SYNC_INTERVAL_MINUTES) || 60;
    const intervalMs = intervalMinutes * 60 * 1000;

    console.log(`Starting auto-sync every ${intervalMinutes} minutes`);

    // Run initial sync
    syncFromNotehub().catch(error => {
        console.error('Error in initial sync:', error);
    });

    // Set up interval
    setInterval(() => {
        syncFromNotehub().catch(error => {
            console.error('Error in scheduled sync:', error);
        });
    }, intervalMs);
}

// ============================================
// Start Server
// ============================================

app.listen(PORT, () => {
    console.log(`SudoAir server running on port ${PORT}`);
    console.log(`Dashboard: http://localhost:${PORT}`);
    console.log(`API: http://localhost:${PORT}/api`);

    // Start automatic data sync
    startAutoSync();
});

// Graceful shutdown
process.on('SIGINT', async () => {
    console.log('\nShutting down gracefully...');
    await db.close();
    process.exit(0);
});

process.on('SIGTERM', async () => {
    console.log('\nShutting down gracefully...');
    await db.close();
    process.exit(0);
});

const fetch = require('node-fetch');

class NotehubClient {
    constructor(apiKey, projectId, baseUrl = 'https://api.notefile.net') {
        this.apiKey = apiKey;
        this.projectId = projectId;
        this.baseUrl = baseUrl;
    }

    /**
     * Get all devices in the project
     */
    async getDevices() {
        try {
            const url = `${this.baseUrl}/v1/projects/${this.projectId}/devices`;
            const response = await fetch(url, {
                method: 'GET',
                headers: {
                    'Authorization': `Bearer ${this.apiKey}`,
                    'Content-Type': 'application/json'
                }
            });

            if (!response.ok) {
                throw new Error(`Notehub API error: ${response.status} ${response.statusText}`);
            }

            const data = await response.json();
            return data.devices || [];
        } catch (error) {
            console.error('Error fetching devices from Notehub:', error);
            throw error;
        }
    }

    /**
     * Get events for a specific device
     * @param {string} deviceId - The device ID
     * @param {Object} options - Query options
     * @param {number} options.pageSize - Number of events to return (default: 100)
     * @param {string} options.startDate - ISO 8601 date string for start of range
     * @param {string} options.endDate - ISO 8601 date string for end of range
     */
    async getDeviceEvents(deviceId, options = {}) {
        try {
            const params = new URLSearchParams({
                pageSize: options.pageSize || 100,
                ...(options.startDate && { startDate: options.startDate }),
                ...(options.endDate && { endDate: options.endDate })
            });

            const url = `${this.baseUrl}/v1/projects/${this.projectId}/devices/${deviceId}/events?${params}`;
            const response = await fetch(url, {
                method: 'GET',
                headers: {
                    'Authorization': `Bearer ${this.apiKey}`,
                    'Content-Type': 'application/json'
                }
            });

            if (!response.ok) {
                throw new Error(`Notehub API error: ${response.status} ${response.statusText}`);
            }

            const data = await response.json();
            return data.events || [];
        } catch (error) {
            console.error(`Error fetching events for device ${deviceId}:`, error);
            throw error;
        }
    }

    /**
     * Get all events for the project
     * @param {Object} options - Query options
     */
    async getProjectEvents(options = {}) {
        try {
            const params = new URLSearchParams({
                pageSize: options.pageSize || 100,
                ...(options.startDate && { startDate: options.startDate }),
                ...(options.endDate && { endDate: options.endDate }),
                ...(options.files && { files: options.files })
            });

            const url = `${this.baseUrl}/v1/projects/${this.projectId}/events?${params}`;
            const response = await fetch(url, {
                method: 'GET',
                headers: {
                    'Authorization': `Bearer ${this.apiKey}`,
                    'Content-Type': 'application/json'
                }
            });

            if (!response.ok) {
                throw new Error(`Notehub API error: ${response.status} ${response.statusText}`);
            }

            const data = await response.json();
            return data.events || [];
        } catch (error) {
            console.error('Error fetching project events from Notehub:', error);
            throw error;
        }
    }

    /**
     * Parse air quality data from Notehub event
     * Adjust this based on your actual data structure
     * @param {Object} event - Notehub event object
     */
    parseAirQualityData(event) {
        try {
            // Adjust these field paths based on your actual Notehub event structure
            // This is a generic example - you'll need to customize it
            const body = event.body || {};

            return {
                deviceId: event.device || event.device_uid,
                timestamp: event.when || event.captured || new Date().toISOString(),
                pm2_5: body.pm2_5 || body['pm2.5'] || body.pm25,
                pm10: body.pm10 || body.pm_10,
                temperature_c: body.temperature || body.temp || body.temperature_c,
                humidity: body.humidity || body.rh,
                pressure: body.pressure || body.press,
                raw_data: event
            };
        } catch (error) {
            console.error('Error parsing air quality data:', error);
            return null;
        }
    }

    /**
     * Get latest air quality readings for all devices
     */
    async getLatestReadings() {
        try {
            const events = await this.getProjectEvents({ pageSize: 50 });

            // Group by device and get latest reading per device
            const latestByDevice = {};

            events.forEach(event => {
                const data = this.parseAirQualityData(event);
                if (data && data.deviceId) {
                    if (!latestByDevice[data.deviceId] ||
                        new Date(data.timestamp) > new Date(latestByDevice[data.deviceId].timestamp)) {
                        latestByDevice[data.deviceId] = data;
                    }
                }
            });

            return Object.values(latestByDevice);
        } catch (error) {
            console.error('Error getting latest readings:', error);
            throw error;
        }
    }
}

module.exports = NotehubClient;

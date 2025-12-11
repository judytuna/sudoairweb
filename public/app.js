// API base URL
const API_BASE = '/api';

// Current state
let currentDevice = null;
let charts = {};

// Initialize the application
document.addEventListener('DOMContentLoaded', () => {
    initializeEventListeners();
    loadDevices();
    loadLatestReadings();
});

/**
 * Set up event listeners
 */
function initializeEventListeners() {
    document.getElementById('deviceSelect').addEventListener('change', handleDeviceChange);
    document.getElementById('timeRange').addEventListener('change', handleTimeRangeChange);
    document.getElementById('refreshBtn').addEventListener('click', handleRefresh);
    document.getElementById('syncBtn').addEventListener('click', handleSync);
}

/**
 * Load available devices
 */
async function loadDevices() {
    try {
        const response = await fetch(`${API_BASE}/devices`);
        const result = await response.json();

        if (result.success) {
            const select = document.getElementById('deviceSelect');
            select.innerHTML = '<option value="">All Devices</option>';

            result.data.forEach(device => {
                const option = document.createElement('option');
                option.value = device.device_id;
                option.textContent = `${device.device_name} (${device.device_id})`;
                select.appendChild(option);
            });
        }
    } catch (error) {
        console.error('Error loading devices:', error);
        showError('Failed to load devices');
    }
}

/**
 * Load latest readings for all devices
 */
async function loadLatestReadings() {
    try {
        const response = await fetch(`${API_BASE}/latest`);
        const result = await response.json();

        if (result.success) {
            displayLatestReadings(result.data);
        }
    } catch (error) {
        console.error('Error loading latest readings:', error);
        showError('Failed to load latest readings');
    }
}

/**
 * Display latest readings in grid
 */
function displayLatestReadings(readings) {
    const grid = document.getElementById('latestGrid');

    if (!readings || readings.length === 0) {
        grid.innerHTML = '<p class="loading">No data available</p>';
        return;
    }

    grid.innerHTML = readings.map(reading => {
        const aqiClass = getAQIClass(Math.max(reading.aqi_pm25 || 0, reading.aqi_pm10 || 0));
        const timestamp = reading.timestamp ? new Date(reading.timestamp).toLocaleString() : 'N/A';

        return `
            <div class="device-card ${aqiClass}">
                <h3>${reading.device_name || reading.device_id}</h3>
                <div class="reading">
                    <span class="label">PM2.5 AQI:</span>
                    <span class="value">${reading.aqi_pm25 || 'N/A'}</span>
                </div>
                <div class="reading">
                    <span class="label">PM10 AQI:</span>
                    <span class="value">${reading.aqi_pm10 || 'N/A'}</span>
                </div>
                <div class="reading">
                    <span class="label">Temperature:</span>
                    <span class="value">${reading.temperature_c ? reading.temperature_c.toFixed(1) + '°C' : 'N/A'}</span>
                </div>
                <div class="reading">
                    <span class="label">PM2.5:</span>
                    <span class="value">${reading.pm2_5 ? reading.pm2_5.toFixed(1) + ' µg/m³' : 'N/A'}</span>
                </div>
                <div class="reading">
                    <span class="label">PM10:</span>
                    <span class="value">${reading.pm10 ? reading.pm10.toFixed(1) + ' µg/m³' : 'N/A'}</span>
                </div>
                <div class="timestamp">Last updated: ${timestamp}</div>
            </div>
        `;
    }).join('');
}

/**
 * Get CSS class based on AQI value
 */
function getAQIClass(aqi) {
    if (aqi <= 50) return 'aqi-good';
    if (aqi <= 100) return 'aqi-moderate';
    if (aqi <= 150) return 'aqi-usg';
    if (aqi <= 200) return 'aqi-unhealthy';
    if (aqi <= 300) return 'aqi-very-unhealthy';
    return 'aqi-hazardous';
}

/**
 * Get color based on AQI value
 */
function getAQIColor(aqi) {
    if (aqi <= 50) return '#00e400';
    if (aqi <= 100) return '#ffff00';
    if (aqi <= 150) return '#ff7e00';
    if (aqi <= 200) return '#ff0000';
    if (aqi <= 300) return '#8f3f97';
    return '#7e0023';
}

/**
 * Handle device selection change
 */
function handleDeviceChange(event) {
    currentDevice = event.target.value || null;
    loadChartData();
}

/**
 * Handle time range change
 */
function handleTimeRangeChange() {
    loadChartData();
}

/**
 * Handle refresh button click
 */
function handleRefresh() {
    loadLatestReadings();
    loadChartData();
}

/**
 * Handle sync button click
 */
async function handleSync() {
    const btn = document.getElementById('syncBtn');
    btn.disabled = true;
    btn.textContent = 'Syncing...';

    try {
        const response = await fetch(`${API_BASE}/sync`, { method: 'POST' });
        const result = await response.json();

        if (result.success) {
            showSuccess(`Synced ${result.data.readingsInserted} readings from ${result.data.devicesSynced} devices`);
            // Reload data after sync
            setTimeout(() => {
                loadLatestReadings();
                loadChartData();
            }, 1000);
        } else {
            showError('Sync failed: ' + result.error);
        }
    } catch (error) {
        console.error('Error syncing data:', error);
        showError('Failed to sync data from Notehub');
    } finally {
        btn.disabled = false;
        btn.textContent = 'Sync from Notehub';
    }
}

/**
 * Load chart data based on selected device and time range
 */
async function loadChartData() {
    const timeRangeHours = parseInt(document.getElementById('timeRange').value);
    const endTime = new Date();
    const startTime = new Date(endTime - timeRangeHours * 60 * 60 * 1000);

    try {
        let url;
        if (currentDevice) {
            url = `${API_BASE}/device/${currentDevice}/hourly?startTime=${startTime.toISOString()}&endTime=${endTime.toISOString()}`;
        } else {
            // For all devices, get individual readings
            url = `${API_BASE}/readings?startTime=${startTime.toISOString()}&endTime=${endTime.toISOString()}&limit=1000`;
        }

        const response = await fetch(url);
        const result = await response.json();

        if (result.success) {
            if (currentDevice) {
                displayHourlyCharts(result.data);
            } else {
                displayAllDevicesCharts(result.data);
            }
        }
    } catch (error) {
        console.error('Error loading chart data:', error);
        showError('Failed to load chart data');
    }
}

/**
 * Display charts for a single device (hourly averages)
 */
function displayHourlyCharts(data) {
    // Sort by hour ascending
    data.sort((a, b) => new Date(a.hour) - new Date(b.hour));

    const labels = data.map(d => new Date(d.hour).toLocaleString());
    const pm25Data = data.map(d => calculateAQI(d.avg_pm2_5, 'pm25'));
    const pm10Data = data.map(d => calculateAQI(d.avg_pm10, 'pm10'));
    const tempData = data.map(d => parseFloat(d.avg_temperature_c));

    createOrUpdateChart('pm25Chart', 'PM2.5 AQI', labels, pm25Data, pm25Data.map(getAQIColor));
    createOrUpdateChart('pm10Chart', 'PM10 AQI', labels, pm10Data, pm10Data.map(getAQIColor));
    createOrUpdateChart('tempChart', 'Temperature (°C)', labels, tempData, '#2196F3', false);
}

/**
 * Display charts for all devices
 */
function displayAllDevicesCharts(data) {
    // Group by device
    const deviceData = {};

    data.forEach(reading => {
        if (!deviceData[reading.device_id]) {
            deviceData[reading.device_id] = [];
        }
        deviceData[reading.device_id].push(reading);
    });

    // For simplicity, show average across all devices by timestamp
    const timestamps = {};

    data.forEach(reading => {
        const ts = new Date(reading.timestamp).toISOString();
        if (!timestamps[ts]) {
            timestamps[ts] = {
                pm25: [],
                pm10: [],
                temp: []
            };
        }
        timestamps[ts].pm25.push(reading.aqi_pm25);
        timestamps[ts].pm10.push(reading.aqi_pm10);
        timestamps[ts].temp.push(parseFloat(reading.temperature_c));
    });

    const sortedTimes = Object.keys(timestamps).sort();
    const labels = sortedTimes.map(ts => new Date(ts).toLocaleString());
    const pm25Data = sortedTimes.map(ts => average(timestamps[ts].pm25));
    const pm10Data = sortedTimes.map(ts => average(timestamps[ts].pm10));
    const tempData = sortedTimes.map(ts => average(timestamps[ts].temp));

    createOrUpdateChart('pm25Chart', 'PM2.5 AQI (Average)', labels, pm25Data, pm25Data.map(getAQIColor));
    createOrUpdateChart('pm10Chart', 'PM10 AQI (Average)', labels, pm10Data, pm10Data.map(getAQIColor));
    createOrUpdateChart('tempChart', 'Temperature (°C) (Average)', labels, tempData, '#2196F3', false);
}

/**
 * Calculate average of array
 */
function average(arr) {
    const filtered = arr.filter(v => v !== null && v !== undefined && !isNaN(v));
    return filtered.length > 0 ? filtered.reduce((a, b) => a + b, 0) / filtered.length : null;
}

/**
 * Calculate AQI from PM value
 * Simplified version - matches database functions
 */
function calculateAQI(pm, type) {
    if (pm === null || pm === undefined) return null;

    const breakpoints = type === 'pm25' ? [
        [0, 12.0, 0, 50],
        [12.1, 35.4, 51, 100],
        [35.5, 55.4, 101, 150],
        [55.5, 150.4, 151, 200],
        [150.5, 250.4, 201, 300],
        [250.5, 350.4, 301, 400],
        [350.5, 500.4, 401, 500]
    ] : [
        [0, 54, 0, 50],
        [55, 154, 51, 100],
        [155, 254, 101, 150],
        [255, 354, 151, 200],
        [355, 424, 201, 300],
        [425, 504, 301, 400],
        [505, 604, 401, 500]
    ];

    for (const [cLow, cHigh, iLow, iHigh] of breakpoints) {
        if (pm >= cLow && pm <= cHigh) {
            return Math.round(((iHigh - iLow) / (cHigh - cLow)) * (pm - cLow) + iLow);
        }
    }

    return 500; // Max out at 500
}

/**
 * Create or update a chart
 */
function createOrUpdateChart(canvasId, label, labels, data, backgroundColor, isAQI = true) {
    const ctx = document.getElementById(canvasId).getContext('2d');

    // Destroy existing chart if it exists
    if (charts[canvasId]) {
        charts[canvasId].destroy();
    }

    charts[canvasId] = new Chart(ctx, {
        type: 'line',
        data: {
            labels: labels,
            datasets: [{
                label: label,
                data: data,
                borderColor: Array.isArray(backgroundColor) ? '#666' : backgroundColor,
                backgroundColor: Array.isArray(backgroundColor) ? backgroundColor : backgroundColor + '40',
                segment: Array.isArray(backgroundColor) ? {
                    borderColor: (ctx) => backgroundColor[ctx.p0DataIndex],
                    backgroundColor: (ctx) => backgroundColor[ctx.p0DataIndex] + '40'
                } : undefined,
                tension: 0.4,
                fill: false,
                pointRadius: 4,
                pointHoverRadius: 6
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: true,
            plugins: {
                legend: {
                    display: false
                },
                tooltip: {
                    mode: 'index',
                    intersect: false
                }
            },
            scales: {
                y: {
                    beginAtZero: true,
                    ...(isAQI && {
                        max: 500,
                        ticks: {
                            callback: function(value) {
                                return value;
                            }
                        }
                    })
                },
                x: {
                    ticks: {
                        maxRotation: 45,
                        minRotation: 45
                    }
                }
            }
        }
    });
}

/**
 * Show error message
 */
function showError(message) {
    // Simple alert for now - could be improved with a toast notification
    alert('Error: ' + message);
}

/**
 * Show success message
 */
function showSuccess(message) {
    // Simple alert for now - could be improved with a toast notification
    alert('Success: ' + message);
}

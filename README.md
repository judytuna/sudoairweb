# SudoAir Web Dashboard

A real-time air quality monitoring dashboard that visualizes data from 12 Notehub-connected devices. Displays AQI (PM2.5 and PM10) and temperature data with interactive charts.

## Features

- **Real-time Monitoring**: View current air quality readings from all 12 devices
- **Historical Data**: Interactive charts showing hourly data trends
- **AQI Calculations**: Automatic calculation of Air Quality Index based on EPA standards
- **Multiple Views**: View data for individual devices or all devices together
- **Data Sync**: Automatic hourly sync from Notehub, with manual sync option
- **PostgreSQL Storage**: Local database for historical data storage and analysis

## Tech Stack

- **Backend**: Node.js with Express
- **Database**: PostgreSQL
- **Frontend**: Plain HTML/CSS/JavaScript
- **Visualization**: Chart.js
- **API Integration**: Notehub REST API

## Prerequisites

- Node.js (v14 or higher)
- PostgreSQL (v12 or higher)
- Notehub account with API credentials
- 12 air quality monitoring devices connected to Notehub

## Installation

### 1. Clone and Install Dependencies

```bash
cd sudoairweb
npm install
```

### 2. Set Up PostgreSQL Database

First, create the database:

```bash
# Connect to PostgreSQL
psql -U postgres

# Create the database
CREATE DATABASE sudoair;

# Exit psql
\q
```

Then, initialize the schema:

```bash
psql -U postgres -d sudoair -f db/schema.sql
```

Or use the npm script:

```bash
npm run db:init
```

### 3. Configure Environment Variables

Copy the example environment file and update with your credentials:

```bash
cp .env.example .env
```

Edit `.env` and fill in your values:

```env
# Server Configuration
PORT=3000

# PostgreSQL Database Configuration
DB_HOST=localhost
DB_PORT=5432
DB_NAME=sudoair
DB_USER=postgres
DB_PASSWORD=your_password_here

# Notehub API Configuration
NOTEHUB_API_KEY=your_notehub_api_key_here
NOTEHUB_PROJECT_ID=your_notehub_project_id_here
NOTEHUB_BASE_URL=https://api.notefile.net

# Data Collection
DATA_SYNC_INTERVAL_MINUTES=60
```

### 4. Update Device Information (Optional)

If you want to customize device names and locations, edit the INSERT statements in [db/schema.sql](db/schema.sql) before running the schema initialization.

### 5. Customize Notehub Data Parsing

The Notehub event parsing in [src/notehub.js](src/notehub.js) may need to be adjusted based on your specific device data format. Update the `parseAirQualityData` method to match your JSON structure:

```javascript
parseAirQualityData(event) {
    const body = event.body || {};

    return {
        deviceId: event.device,
        timestamp: event.when,
        pm2_5: body.pm2_5,        // Adjust field names to match your data
        pm10: body.pm10,
        temperature_c: body.temperature,
        humidity: body.humidity,
        pressure: body.pressure,
        raw_data: event
    };
}
```

## Running the Application

### Development Mode (with auto-restart)

```bash
npm run dev
```

### Production Mode

```bash
npm start
```

The server will start on the port specified in your `.env` file (default: 3000).

Access the dashboard at: `http://localhost:3000`

## API Endpoints

### GET /api/devices
Get all registered devices.

### GET /api/latest
Get the latest readings for all devices with calculated AQI.

### GET /api/device/:deviceId/readings
Get historical readings for a specific device.

Query parameters:
- `startTime`: ISO 8601 date string
- `endTime`: ISO 8601 date string
- `limit`: Maximum number of results

### GET /api/device/:deviceId/hourly
Get hourly averaged readings for a specific device.

Query parameters:
- `startTime`: ISO 8601 date string
- `endTime`: ISO 8601 date string
- `limit`: Maximum number of hours

### GET /api/readings
Get all readings across all devices.

Query parameters:
- `startTime`: ISO 8601 date string
- `endTime`: ISO 8601 date string
- `limit`: Maximum number of results

### POST /api/sync
Manually trigger data sync from Notehub.

### GET /api/notehub/devices
Get devices directly from Notehub (for debugging).

## Database Schema

The application uses the following main tables:

### devices
Stores device information:
- `device_id` (primary key)
- `device_name`
- `location`
- `created_at`, `updated_at`

### air_quality_readings
Stores air quality measurements:
- `device_id` (foreign key)
- `timestamp`
- `pm2_5` (PM2.5 in µg/m³)
- `pm10` (PM10 in µg/m³)
- `temperature_c`
- `humidity`
- `pressure`
- `raw_data` (JSONB of original event)

### Functions
- `calculate_aqi_pm25(pm25)`: Calculate AQI from PM2.5 value
- `calculate_aqi_pm10(pm10)`: Calculate AQI from PM10 value

### Views
- `latest_readings`: Shows latest reading for each device with calculated AQI

## AQI Calculation

The application uses the EPA AQI calculation standard:

| AQI Range | Description | Color |
|-----------|-------------|-------|
| 0-50 | Good | Green |
| 51-100 | Moderate | Yellow |
| 101-150 | Unhealthy for Sensitive Groups | Orange |
| 151-200 | Unhealthy | Red |
| 201-300 | Very Unhealthy | Purple |
| 301-500 | Hazardous | Maroon |

## Troubleshooting

### Database Connection Issues
- Ensure PostgreSQL is running: `pg_ctl status`
- Check database credentials in `.env`
- Verify database exists: `psql -U postgres -l`

### No Data Showing
- Check Notehub API credentials are correct
- Verify devices are sending data to Notehub
- Manually trigger sync using the "Sync from Notehub" button
- Check server logs for API errors

### Notehub Data Not Parsing
- Check the console logs for parsing errors
- Update the `parseAirQualityData` method in [src/notehub.js](src/notehub.js) to match your device's JSON format
- Use the `/api/notehub/devices` endpoint to inspect raw data from Notehub

### Port Already in Use
- Change the PORT in your `.env` file
- Or kill the process using the port: `lsof -ti:3000 | xargs kill`

## Future Enhancements

Potential improvements:
- Add user authentication
- Export data to CSV/JSON
- Email/SMS alerts for unhealthy AQI levels
- Map view showing device locations
- Comparison charts between devices
- Weather data integration
- Mobile responsive improvements
- Real-time WebSocket updates

## License

MIT

## Support

For issues related to:
- **Notehub API**: Check [Notehub documentation](https://dev.blues.io/api-reference/notehub-api/api-introduction/)
- **Application bugs**: Create an issue in this repository

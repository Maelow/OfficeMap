# OfficeMap - Interactive Workspace Map

OfficeMap is a web-based interactive map editor and viewer designed for managing office spaces, floors, and objects with real-time data integration.

## Features

- **Interactive Map Editor:** Create and edit floor plans with lines, shapes, text, and images.
- **Object Management:** Integrate with Google Sheets or JSON APIs to display dynamic data on map objects.
- **User Roles:** Admin, Editor, and User roles with granular permissions.
- **Map History:** Track changes and rollback to previous versions (up to 50 versions).
- **System Logs:** Comprehensive logging of all user actions and system events.
- **Backup & Restore:** Granular backup and restore of system data.
- **Setup Wizard:** Easy initial configuration for new installations.

## Installation & Setup

### Prerequisites

- Node.js (v20.19.0 or higher, or v22.12.0 or higher)
- npm or yarn
- Docker (optional, for containerized deployment)

### Local Development

1.  Clone the repository.
2.  Install dependencies:
    ```bash
    npm install
    ```
3.  Start the development server:
    ```bash
    npm run dev
    ```
4.  Open `http://localhost:3000` in your browser.
5.  Follow the **Setup Wizard** to configure your installation (Site Title, Admin Password, App URL, etc.).

### Building for Production

To build the application for production:

1.  Run the build command:
    ```bash
    npm run build
    ```
2.  The static files will be generated in the `dist` directory.
3.  Start the production server:
    ```bash
    NODE_ENV=production npm start
    ```

## Docker Deployment

### Using Docker Compose

1.  Create a `docker-compose.yml` file:
    ```yaml
    services:
      officemap:
        build:
          context: .
          dockerfile: Dockerfile
        container_name: officemap
        ports:
          - "3000:3000"
        volumes:
          - ./data:/app/data
          - ./uploads:/app/uploads
        environment:
          - NODE_ENV=production
          - DB_PATH=/app/data/office_map.db
        restart: unless-stopped
    ```
2.  Build and run the container:
    ```bash
    docker-compose up -d --build
    ```
3.  Access the app at `http://localhost:3000` and complete the initial setup.

### Dockerfile Example

```dockerfile
FROM node:22-slim

# Install dependencies for better-sqlite3 (native modules)
RUN apt-get update && apt-get install -y \
    python3 \
    make \
    g++ \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY package*.json ./
RUN npm install

COPY . .
RUN npm run build

# Ensure the uploads and data directories exist
RUN mkdir -p uploads data

EXPOSE 3000

CMD ["npm", "start"]
```

## Security

- All configuration, including passwords and API keys, is stored securely in the local SQLite database (`office_map.db`).
- No environment variables are required for basic operation.
- Ensure the `office_map.db` file and `uploads` directory are backed up regularly.
- Use the IP Whitelist/Blacklist features in Settings for additional security.

## License

MIT

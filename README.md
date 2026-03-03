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

- Node.js (v18 or higher)
- npm or yarn
- Docker (optional, for containerized deployment)

### Local Development

1.  Clone the repository.
2.  Install dependencies:
    ```bash
    npm install
    ```
3.  Set up environment variables:
    - Copy `.env.example` to `.env`.
    - Configure `GOOGLE_OAUTH_CLIENT_ID` and `GOOGLE_OAUTH_CLIENT_SECRET` if using Google login.
4.  Start the development server:
    ```bash
    npm run dev
    ```
5.  Open `http://localhost:3000` in your browser.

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
    version: '3.8'
    services:
      officemap:
        build: .
        ports:
          - "3000:3000"
        volumes:
          - ./office_map.db:/app/office_map.db
          - ./uploads:/app/uploads
        environment:
          - NODE_ENV=production
          - GOOGLE_OAUTH_CLIENT_ID=your_client_id
          - GOOGLE_OAUTH_CLIENT_SECRET=your_client_secret
    ```
2.  Build and run the container:
    ```bash
    docker-compose up -d --build
    ```

### Dockerfile Example

```dockerfile
FROM node:18-slim

WORKDIR /app

COPY package*.json ./
RUN npm install

COPY . .
RUN npm run build

EXPOSE 3000

CMD ["npm", "start"]
```

## Security

- All passwords and sensitive keys are stored securely in the local SQLite database (`office_map.db`).
- Ensure the `office_map.db` file and `uploads` directory are backed up regularly.
- Use the IP Whitelist/Blacklist features in Settings for additional security.

## License

MIT

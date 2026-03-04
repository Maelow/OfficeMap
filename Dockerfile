FROM node:22-slim

# Install dependencies for better-sqlite3 (native modules)
RUN apt-get update && apt-get install -y \
    python3 \
    make \
    g++ \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Copy package files and install dependencies
COPY package*.json ./
RUN npm install

# Copy the rest of the application code
COPY . .

# Build the frontend
RUN npm run build && \
    echo "Frontend build successful."

# Ensure the uploads and data directories exist
RUN mkdir -p uploads data && \
    echo "==================================================================" && \
    echo "Installation completed successfully!" && \
    echo "You can continue configuring the system at:" && \
    echo "http://localhost:3000" && \
    echo "=================================================================="

# Expose the application port
EXPOSE 3000

# Start the application
CMD echo "==================================================================" && \
    echo "Installation completed successfully!" && \
    echo "You can continue configuring the system at:" && \
    echo "http://localhost:3000" && \
    echo "==================================================================" && \
    npm start

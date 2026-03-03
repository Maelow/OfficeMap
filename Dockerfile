FROM node:20-slim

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
RUN npm run build

# Ensure the uploads directory exists
RUN mkdir -p uploads

# Expose the application port
EXPOSE 3000

# Start the application
CMD ["npm", "start"]

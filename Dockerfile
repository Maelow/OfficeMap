FROM node:20-alpine

# Install dependencies for better-sqlite3 (native modules)
RUN apk add --no-cache python3 make g++

WORKDIR /app

# Copy package files and install dependencies
COPY package*.json ./
RUN npm install

# Copy the rest of the application code
COPY . .

# Build the frontend
RUN npm run build

# Ensure the uploads and data directories exist
RUN mkdir -p uploads data

# Expose the application port
EXPOSE 3000

# Start the application
CMD ["npm", "start"]

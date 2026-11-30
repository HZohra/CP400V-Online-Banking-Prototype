# Base image
FROM node:24-alpine

# Working directory
WORKDIR /app

# Copy dependency files
COPY package*.json ./

# Install production dependencies
RUN npm ci --omit=dev

# Copy application source code
COPY --chown=node:node . .

# Run as a non-root user
USER node

# Internal backend port
EXPOSE 3000

# Start application
CMD ["node", "server.js"]
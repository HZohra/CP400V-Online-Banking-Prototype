
# Stage 1: Build the React application
FROM node:24-alpine AS build

WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY . .

ENV VITE_USE_MOCK_API=false
ENV VITE_API_BASE_URL=/api

RUN npm run build

# Stage 2: Serve the React application
FROM nginx:alpine

COPY --from=build /app/dist/ /usr/share/nginx/html/

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]

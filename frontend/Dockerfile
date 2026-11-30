# Base image
FROM nginx:alpine

# Copy frontend testing page
COPY index.html /usr/share/nginx/html/index.html

# Internal frontend port
EXPOSE 80

# Start web server
CMD ["nginx", "-g", "daemon off;"]
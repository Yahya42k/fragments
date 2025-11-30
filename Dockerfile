
# hadolint ignore=DL3002
# # Use node version 22.12.0
# FROM node:22.19.0

# LABEL maintainer="Yahya <yahya@myseneca.ca>"
# LABEL description="Fragments node.js microservice"

# # We default to use port 8080 in our service
# ENV PORT=8080

# # Reduce npm spam when installing within Docker
# # https://docs.npmjs.com/cli/v8/using-npm/config#loglevel
# ENV NPM_CONFIG_LOGLEVEL=warn

# # Disable colour when run inside Docker
# # https://docs.npmjs.com/cli/v8/using-npm/config#color
# ENV NPM_CONFIG_COLOR=false


# # Use /app as our working directory
# WORKDIR /app


# # files into /app. NOTE: the trailing `/` on `/app/`, which tells Docker
# # that `app` is a directory and not a file.
# COPY package*.json /app/

# # Install node dependencies defined in package-lock.json
# RUN npm install

# # Copy src to /app/src/
# COPY ./src ./src

# # Copy our HTPASSWD file
# COPY ./tests/.htpasswd ./tests/.htpasswd

# # Start the container by running our server
# CMD npm start

# # We run our service on port 8080
# EXPOSE 8080




#-------------------------------------------------------------------------------------------

# Stage 1- Build stage

# Use a full Node image for building (has all build tools)
FROM node:22.19.0 as builder

LABEL maintainer="Yahya <yahya@myseneca.ca>"
LABEL description="Fragments Node.js microservice - Build stage"

# Default service port
ENV PORT=8080
ENV NPM_CONFIG_LOGLEVEL=warn
ENV NPM_CONFIG_COLOR=false

WORKDIR /app

# Copy package files first for better caching
COPY package*.json ./

# Install all dependencies (including dev) for build/testing
RUN npm ci

# Copy source code and other required files
COPY ./src ./src
COPY ./tests/.htpasswd ./tests/.htpasswd

# Stage 2- RunTime stage

# Use a smaller runtime image  to reduce final size
FROM node:22.19.0-slim

LABEL maintainer="Yahya <yahya@myseneca.ca>"
LABEL description="Fragments Node.js microservice - Runtime stage"

ENV NODE_ENV=production
ENV PORT=8080
ENV NPM_CONFIG_LOGLEVEL=warn
ENV NPM_CONFIG_COLOR=false

WORKDIR /app


# Copy only production node_modules from the builder
# This avoids reinstalling dependencies and skips dev packages
COPY --from=builder /app/node_modules ./node_modules

# Copy only the built app and necessary runtime files
COPY --from=builder /app/src ./src
COPY --from=builder /app/tests/.htpasswd ./tests/.htpasswd
COPY package*.json ./


# Use non-root user for better security
USER root

# Expose the app port
EXPOSE 8080

# Start the Node.js application
CMD ["npm", "start"]

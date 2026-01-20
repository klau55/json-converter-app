# 1) Build client
FROM node:20-alpine AS client
WORKDIR /app/client
COPY client/package*.json ./
RUN npm ci
COPY client ./
RUN npm run build

# 2) Server + client static
FROM node:20-alpine
WORKDIR /app
COPY server/package*.json ./server/
RUN cd server && npm ci
COPY server ./server
COPY --from=client /app/client/dist ./public

ENV NODE_ENV=production
WORKDIR /app/server
EXPOSE 8080
CMD ["npm", "run", "start"]

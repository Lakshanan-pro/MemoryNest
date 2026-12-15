FROM node:24-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends openssl sqlite3 ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package*.json ./
COPY prisma ./prisma
RUN npm ci && npx prisma generate
COPY . .
RUN npm run build && mkdir /data /app/media && chown node:node /data /app/media
USER node
ENV NODE_ENV=production DATABASE_URL=file:/data/nest.db PORT=3000
EXPOSE 3000
HEALTHCHECK --interval=30s CMD node -e "fetch('http://127.0.0.1:3000/health',{headers:{'X-Forwarded-Proto':'https'}}).then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["sh","-c","touch /data/nest.db && ./node_modules/.bin/prisma migrate deploy && exec node server.js"]

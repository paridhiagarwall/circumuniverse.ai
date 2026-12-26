# syntax=docker/dockerfile:1.19
FROM node:24-bookworm-slim AS ui
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts
COPY postcss.config.* ./
COPY --exclude=.env* --exclude=node_modules --exclude=dist growth/ growth/
RUN npx vite build growth && test -s growth/dist/index.html

FROM node:24-bookworm-slim
WORKDIR /app
COPY backend/growth/package*.json backend/growth/
RUN cd backend/growth && npm ci --omit=dev --ignore-scripts
COPY backend/growth/*.js backend/growth/
COPY --from=ui /app/growth/dist growth/dist
ENV NODE_ENV=development HOST=0.0.0.0
USER node
ENV GROWTH_MAILBOX=/tmp/growth-mailbox
EXPOSE 4317
HEALTHCHECK --interval=5s --timeout=3s --retries=12 CMD node -e "fetch('http://127.0.0.1:4317/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
ENTRYPOINT ["sh","-ec","test \"$NODE_ENV\" = development && test \"$PGDATABASE\" = growth || exit 64; mkdir -m 700 -p /tmp/growth-mailbox; exec \"$@\"","growth"]
CMD ["node","backend/growth/server.js"]

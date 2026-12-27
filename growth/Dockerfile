# syntax=docker/dockerfile:1.19
FROM node:24-alpine3.25@sha256:deb5d6677935319519001805859a80efb24b45a7e9e291f574809f3b938eba6f AS ui
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts
COPY postcss.config.* ./
COPY --exclude=.env* --exclude=node_modules --exclude=dist growth/ growth/
COPY backend/growth/plans.js backend/growth/
RUN npx vite build growth && test -s growth/dist/index.html

FROM node:24-alpine3.25@sha256:deb5d6677935319519001805859a80efb24b45a7e9e291f574809f3b938eba6f
WORKDIR /app
COPY backend/growth/package*.json backend/growth/
RUN apk upgrade --no-cache     && cd backend/growth && npm ci --omit=dev --ignore-scripts     && rm -rf /usr/local/lib/node_modules /opt/yarn-* /root/.npm     && rm -f /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/yarn /usr/local/bin/yarnpkg /usr/local/bin/corepack
COPY backend/growth/*.js backend/growth/*.mjs backend/growth/
COPY --from=ui /app/growth/dist growth/dist
ENV NODE_ENV=development HOST=0.0.0.0
RUN mkdir -p /tmp/growth-mailbox /tmp/growth-factors /tmp/growth-payments && chown node:node /tmp/growth-mailbox /tmp/growth-factors /tmp/growth-payments && chmod 700 /tmp/growth-mailbox /tmp/growth-factors /tmp/growth-payments
USER node
ENV GROWTH_MAILBOX=/tmp/growth-mailbox
EXPOSE 4317
HEALTHCHECK --interval=5s --timeout=3s --retries=12 CMD node -e "fetch('http://127.0.0.1:4317/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
ENTRYPOINT ["sh","-ec","test \"$NODE_ENV\" = development && test \"$PGDATABASE\" = growth || exit 64; mkdir -m 700 -p /tmp/growth-mailbox; exec \"$@\"","growth"]
CMD ["node","backend/growth/server.js"]

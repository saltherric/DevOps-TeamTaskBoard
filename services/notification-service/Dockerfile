FROM node:20-alpine

# Prisma's query engine needs OpenSSL on Alpine.
RUN apk add --no-cache openssl

WORKDIR /app
ENV NODE_ENV=production

# Dependencies first so this layer is cached when only source changes.
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY prisma ./prisma
RUN npx prisma generate

COPY --chmod=755 docker-entrypoint.sh ./
COPY src ./src

# Run as the unprivileged "node" user that ships with the image.
USER node

EXPOSE 3003
HEALTHCHECK --interval=15s --timeout=3s --start-period=20s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3003/health || exit 1

# Applies pending migrations, then execs CMD.
ENTRYPOINT ["./docker-entrypoint.sh"]
CMD ["node", "src/index.js"]

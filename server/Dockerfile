# Build from the repository root: docker build -f server/Dockerfile -t ararena-server .
# There is nothing to install: the server only uses what comes with Node.
FROM node:22-slim
WORKDIR /app
COPY package.json ./
COPY www/js/economy.js www/js/rules.js www/js/import.js www/js/
COPY server/*.mjs server/
RUN mkdir /data && chown node /data
USER node
ENV HOST=0.0.0.0 PORT=8787 DB_FILE=/data/ararena.db
VOLUME /data
EXPOSE 8787
CMD ["node", "--disable-warning=ExperimentalWarning", "server/index.mjs"]

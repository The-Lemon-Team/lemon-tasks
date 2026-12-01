FROM node:20-alpine AS builder
WORKDIR /workspace

COPY packages/tasks-sdk ./packages/tasks-sdk
RUN npm --prefix packages/tasks-sdk install && npm --prefix packages/tasks-sdk run build

COPY server/package.json ./server/package.json
COPY server/.docker-deps ./server/.docker-deps
RUN node -e "const fs=require('fs');const p=JSON.parse(fs.readFileSync('server/package.json','utf8'));for(const [k,v] of Object.entries(p.dependencies||{})){if(typeof v==='string'&&v.startsWith('file:'))delete p.dependencies[k];}fs.writeFileSync('server/package.json',JSON.stringify(p,null,2));" \
  && npm --prefix server install --no-audit --no-fund --no-package-lock

COPY server/tsconfig.json server/nest-cli.json ./server/
COPY server/src ./server/src

RUN mkdir -p /workspace/server/node_modules/@lemon/tasks-sdk \
  /workspace/server/node_modules/@lemon/heroes-sdk \
  /workspace/server/node_modules/@lemon/core-combinator \
  /workspace/server/node_modules/@lemon/core-combinator-sdk \
  /workspace/server/node_modules/@lemon/media-hub-neurons \
  /workspace/server/node_modules/@lemon/seasons-neurons \
  && cp -r /workspace/packages/tasks-sdk/package.json /workspace/packages/tasks-sdk/dist /workspace/server/node_modules/@lemon/tasks-sdk/ \
  && tar -xzf /workspace/server/.docker-deps/lemon-heroes-sdk-*.tgz --strip-components=1 -C /workspace/server/node_modules/@lemon/heroes-sdk \
  && tar -xzf /workspace/server/.docker-deps/lemon-core-combinator-[0-9]*.tgz --strip-components=1 -C /workspace/server/node_modules/@lemon/core-combinator \
  && tar -xzf /workspace/server/.docker-deps/lemon-core-combinator-sdk-*.tgz --strip-components=1 -C /workspace/server/node_modules/@lemon/core-combinator-sdk \
  && tar -xzf /workspace/server/.docker-deps/lemon-media-hub-neurons-*.tgz --strip-components=1 -C /workspace/server/node_modules/@lemon/media-hub-neurons \
  && tar -xzf /workspace/server/.docker-deps/lemon-seasons-neurons-*.tgz --strip-components=1 -C /workspace/server/node_modules/@lemon/seasons-neurons \
  && npm --prefix server run build

FROM node:20-alpine AS runner
WORKDIR /app/server
ENV NODE_ENV=production

COPY --from=builder /workspace/server/package.json ./package.json
COPY --from=builder /workspace/server/node_modules ./node_modules
COPY --from=builder /workspace/server/dist ./dist

EXPOSE 3030
CMD ["node", "dist/main.js"]

FROM node:20-alpine AS builder
WORKDIR /workspace

COPY packages/tasks-sdk ./packages/tasks-sdk
COPY web/package.json ./web/package.json
COPY web/.docker-deps ./web/.docker-deps
RUN node -e "const fs=require('fs');const p=JSON.parse(fs.readFileSync('web/package.json','utf8'));for(const [k,v] of Object.entries(p.dependencies||{})){if(typeof v==='string'&&v.startsWith('file:'))delete p.dependencies[k];}fs.writeFileSync('web/package.json',JSON.stringify(p,null,2));" \
  && npm --prefix web install --no-audit --no-fund --no-package-lock \
  && mkdir -p /workspace/web/node_modules/@lemon/themes \
    /workspace/web/node_modules/@lemon/heroes-sdk \
    /workspace/web/node_modules/@lemon/universe-ui \
  && tar -xzf /workspace/web/.docker-deps/lemon-themes-*.tgz --strip-components=1 -C /workspace/web/node_modules/@lemon/themes \
  && tar -xzf /workspace/web/.docker-deps/lemon-heroes-sdk-*.tgz --strip-components=1 -C /workspace/web/node_modules/@lemon/heroes-sdk \
  && tar -xzf /workspace/web/.docker-deps/lemon-universe-ui-*.tgz --strip-components=1 -C /workspace/web/node_modules/@lemon/universe-ui

COPY web ./web
RUN npm --prefix web run build

FROM nginx:1.27-alpine
COPY docker/web/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /workspace/web/dist/lemon-tasks-web/browser /usr/share/nginx/html
EXPOSE 80

# Next + Nest Monorepo

基于 pnpm workspace 与 Turborepo 的全栈项目骨架。仓库按前端、后端和共享包划分，应用代码位于 `apps`，可复用能力位于 `packages`。

## 全局目录

```text
.
├── apps/
│   ├── api/                # NestJS 后端应用
│   └── web/                # Next.js 前端应用
├── packages/
│   └── database/           # Prisma 数据库客户端与模型
├── .env.example            # 环境变量示例
├── compose.yaml            # 本地 PostgreSQL 服务
├── package.json            # 根脚本与工作区基础信息
├── pnpm-workspace.yaml     # pnpm workspace 范围
└── turbo.json              # Turborepo 任务配置
```

详细目录说明：

- [API 目录说明](./apps/api/README.md)
- [Web 目录说明](./apps/web/README.md)
- [Database 目录说明](./packages/database/README.md)

`packages/database` 由 API 引用，集中维护 Prisma Schema、生成的客户端和数据库连接能力。生成目录和构建缓存不属于手工维护的源码。

## 技术栈

- Web：Next.js、React、Tailwind CSS、GSAP、Framer Motion
- API：NestJS
- Database：PostgreSQL、Prisma ORM
- Workspace：pnpm、Turborepo

## 本地运行

```bash
pnpm install
cp .env.example .env
docker compose up -d postgres
pnpm db:generate
pnpm db:migrate --name init
pnpm dev
```

默认地址：前端 `http://localhost:3000`，API `http://localhost:3001`。

环境变量以根目录 `.env` 为准，可参考 `.env.example`。其中 `DATABASE_URL` 供数据库包和 API 使用，`API_PORT`、`WEB_ORIGIN` 控制后端监听端口与跨域来源，`NEXT_PUBLIC_API_URL` 供前端访问 API。

## 常用命令

```bash
pnpm build
pnpm lint
pnpm typecheck
pnpm format
pnpm db:studio
```

如只操作单个工作区，可使用过滤命令：

```bash
pnpm --filter @repo/web <script>
pnpm --filter @repo/api <script>
pnpm --filter @repo/database <script>
```

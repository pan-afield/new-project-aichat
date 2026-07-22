# Next + Nest Monorepo

基于 pnpm workspace 和 Turborepo 的全栈项目。

## 目录

```text
.
├── apps/
│   ├── api/                # NestJS 后端应用
│   └── web/                # Next.js 前端应用
├── packages/
│   └── database/           # Prisma 数据库客户端与模型
├── .env.example            # 环境变量示例
└── compose.yaml            # 本地 PostgreSQL
```

- [API 目录说明](./apps/api/README.md)
- [Web 目录说明](./apps/web/README.md)
- [Database 目录说明](./packages/database/README.md)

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
pnpm db:migrate --name init
pnpm dev
```

默认地址：前端 `http://localhost:3000`，API `http://localhost:3001`。

环境变量放在根目录 `.env`，可参考 `.env.example`。

## 数据库操作

数据库命令可直接在根目录运行。

| 命令                                 | 作用                                  |
| ------------------------------------ | ------------------------------------- |
| `pnpm db:start`                      | 在后台启动 PostgreSQL                 |
| `docker compose ps`                  | 查看数据库状态                        |
| `docker compose logs -f postgres`    | 查看数据库日志                        |
| `docker compose stop postgres`       | 停止数据库                            |
| `pnpm db:generate`                   | 根据 Prisma Schema 生成 Prisma Client |
| `pnpm db:migrate --name <名称>`      | 生成迁移并更新本地数据库              |
| `pnpm --filter @repo/database build` | 构建数据库包                          |
| `pnpm db:studio`                     | 打开 Prisma Studio                    |

`db:generate` 只生成代码，不会修改数据库。安装依赖时会自动执行它。

修改 `schema.prisma` 后运行：

```bash
pnpm db:migrate --name <名称>
pnpm db:generate
pnpm --filter @repo/database build
```

必须先生成 Prisma Client，再构建数据库包。`pnpm build` 会构建所有工作区。

## 常用命令

```bash
pnpm build
pnpm lint
pnpm typecheck
pnpm format
pnpm db:studio
```

只操作一个工作区：

```bash
pnpm --filter @repo/web <script>
pnpm --filter @repo/api <script>
pnpm --filter @repo/database <script>
```

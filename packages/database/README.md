# Database 目录说明

`packages/database` 是工作区共享的数据库包，负责维护 Prisma Schema、数据库迁移、Prisma Client 生成配置以及 PostgreSQL 客户端封装。后端通过 `@repo/database` 使用该包。

## 目录结构

```text
packages/database/
├── prisma/
│   ├── migrations/            # Prisma 迁移记录，首次迁移后生成
│   └── schema.prisma          # 数据源、生成器和业务模型定义
├── src/
│   ├── generated/prisma/      # Prisma 自动生成的客户端代码
│   └── index.ts               # 包入口与 DatabaseClient 封装
├── eslint.config.mjs          # ESLint 配置
├── package.json               # 数据库依赖、导出声明与脚本
├── prisma.config.ts           # Prisma CLI、Schema、迁移和连接配置
└── tsconfig.json              # TypeScript 编译配置
```

当前尚未创建业务模型和迁移，因此 `prisma/migrations` 会在首次执行迁移后出现。

以下目录由工具自动生成，不应手工维护：

- `src/generated/prisma/`：根据 `schema.prisma` 生成的 Prisma Client，已被 Git 忽略。
- `dist/`：`tsup` 生成的 CommonJS 代码与类型声明。
- `.turbo/`：Turborepo 任务日志和缓存。
- `node_modules/`：依赖安装目录。

## 文件职责

### `prisma/schema.prisma`

数据库结构的唯一声明入口。当前配置 PostgreSQL 数据源，并将 Prisma Client 输出到 `src/generated/prisma`。新增数据表、字段、索引、枚举或关系时，应在这里维护。

### `prisma.config.ts`

Prisma CLI 配置入口，负责指定 Schema 和迁移目录，并从 `DATABASE_URL` 读取连接地址。CLI 未读取到环境变量时，会使用本地 PostgreSQL 的默认开发地址。

### `src/index.ts`

数据库包的公共入口，主要包含：

- 重新导出生成的 `PrismaClient` 及相关类型。
- 提供 `DatabaseClient`，使用 `@prisma/adapter-pg` 建立 PostgreSQL 连接。
- 在创建客户端时校验 `DATABASE_URL`，避免应用在缺少连接配置时继续启动。

业务应用应从包名导入，不应直接引用 `src/generated`：

```ts
import { DatabaseClient } from '@repo/database';
```

## 环境变量

| 变量           | CLI 默认值                                                        | 用途                    |
| -------------- | ----------------------------------------------------------------- | ----------------------- |
| `DATABASE_URL` | `postgresql://postgres:postgres@localhost:5432/app?schema=public` | PostgreSQL 数据库连接串 |

虽然 Prisma CLI 为本地开发提供了默认地址，但 `DatabaseClient` 运行时仍要求显式设置 `DATABASE_URL`。通常在仓库根目录 `.env` 中配置，可参考根目录 `.env.example`。

## Schema 变更流程

修改 `prisma/schema.prisma` 后，在仓库根目录依次执行：

```bash
pnpm db:migrate --name <migration-name>
pnpm db:generate
pnpm --filter @repo/database build
```

- `db:migrate`：创建并应用开发环境迁移。
- `db:generate`：根据最新 Schema 重新生成 Prisma Client。
- `build`：生成供其他工作区引用的 `dist` 产物与类型声明。

迁移目录属于数据库版本历史，应提交到版本控制；自动生成的客户端和 `dist` 不需要提交。

## 常用命令

在仓库根目录执行：

```bash
pnpm db:generate
pnpm db:migrate --name <migration-name>
pnpm db:studio
pnpm --filter @repo/database build
pnpm --filter @repo/database lint
pnpm --filter @repo/database typecheck
```

执行迁移或打开 Prisma Studio 前，需要确保 PostgreSQL 已启动并且连接配置可用。

# API 目录说明

`apps/api` 是基于 NestJS 的后端应用，负责承载接口、业务逻辑以及对共享数据库包的调用。默认监听 `3001` 端口。

## 目录结构

```text
apps/api/
├── src/
│   ├── prisma/
│   │   ├── prisma.module.ts    # 全局 Prisma 模块，对外导出数据库服务
│   │   └── prisma.service.ts   # 数据库客户端的 NestJS 生命周期封装
│   ├── app.module.ts           # 根模块，加载配置和全局基础模块
│   └── main.ts                 # 应用入口，配置端口和 CORS
├── eslint.config.mjs           # ESLint 配置
├── nest-cli.json               # Nest CLI 构建配置
├── package.json                # API 依赖与脚本
└── tsconfig.json               # TypeScript 编译配置
```

以下目录由工具自动生成，不应手工维护：

- `dist/`：NestJS 编译产物。
- `.turbo/`：Turborepo 任务日志和缓存。
- `node_modules/`：依赖安装目录。

## 源码职责

### `src/main.ts`

应用启动入口。通过 `API_PORT` 设置监听端口，通过 `WEB_ORIGIN` 设置允许跨域访问的前端地址。

### `src/app.module.ts`

应用根模块。当前负责全局加载环境变量，并注册 `PrismaModule`。后续业务模块应在这里组合，模块内部细节保留在各自目录中。

### `src/prisma`

数据库接入层。`PrismaService` 继承共享包 `@repo/database` 导出的 `DatabaseClient`，并随 NestJS 模块生命周期建立和关闭数据库连接。

Prisma Schema、迁移和客户端生成逻辑不在本目录维护，统一位于仓库的 `packages/database`。

## 建议的业务模块结构

新增业务时，建议按领域在 `src` 下建立模块，保持控制器、服务和数据结构就近组织：

```text
src/<feature>/
├── dto/                    # 请求与响应数据结构
├── <feature>.controller.ts # 路由与参数接收
├── <feature>.service.ts    # 业务逻辑
└── <feature>.module.ts     # 模块声明与依赖组合
```

跨领域的通用守卫、拦截器、装饰器或工具函数，可在需求出现后集中放入 `src/common`；不建议提前创建空目录。

## 环境变量

API 默认读取仓库根目录 `.env`，同时兼容当前目录下的 `.env`。

| 变量           | 默认值                  | 用途                                        |
| -------------- | ----------------------- | ------------------------------------------- |
| `DATABASE_URL` | 无                      | PostgreSQL 连接地址，创建数据库客户端时必填 |
| `API_PORT`     | `3001`                  | API 监听端口                                |
| `WEB_ORIGIN`   | `http://localhost:3000` | CORS 允许的前端来源                         |

## 常用命令

在仓库根目录执行：

```bash
pnpm --filter @repo/api dev
pnpm --filter @repo/api build
pnpm --filter @repo/api lint
pnpm --filter @repo/api typecheck
```

`dev` 会以监听模式启动 NestJS；运行前需确保 PostgreSQL 可用，并已配置 `DATABASE_URL`。

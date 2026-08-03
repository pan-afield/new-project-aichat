# Web 目录说明

`apps/web` 是基于 Next.js App Router 的前端应用，负责页面渲染、用户交互和 API 调用。默认监听 `3000` 端口。

## 目录结构

```text
apps/web/
├── src/
│   └── app/
│       ├── globals.css       # 全局样式、Tailwind 引入与设计变量
│       ├── layout.tsx        # 根布局、字体和页面元数据
│       └── page.tsx          # 首页路由
├── eslint.config.mjs         # Next.js ESLint 配置
├── next-env.d.ts             # Next.js 自动生成的类型声明
├── next.config.ts            # Next.js 配置
├── package.json              # Web 依赖与脚本
├── postcss.config.mjs        # PostCSS 与 Tailwind CSS 配置
└── tsconfig.json             # TypeScript 配置与路径别名
```

以下目录或文件由工具自动生成，不应手工维护：

- `.next/`：Next.js 开发缓存与构建产物。
- `.turbo/`：Turborepo 任务日志和缓存。
- `node_modules/`：依赖安装目录。
- `tsconfig.tsbuildinfo`：TypeScript 增量编译信息。
- `next-env.d.ts`：Next.js 类型声明，由框架维护。

## 源码职责

### `src/app/layout.tsx`

全站根布局。负责加载字体、设置站点元数据，并引入全局样式。需要覆盖所有页面的 Provider、顶层导航或统计脚本应放在这里或由这里统一组合。

### `src/app/page.tsx`

根路径 `/` 对应的页面。当前为项目初始化展示页。

### `src/app/globals.css`

引入 Tailwind CSS，并定义全局颜色、字体和基础元素样式。可复用的设计变量应优先在这里集中维护。

## App Router 扩展约定

新增页面时按 URL 层级在 `src/app` 下建立目录：

```text
src/app/
├── <route>/
│   ├── page.tsx            # 路由页面
│   ├── layout.tsx          # 可选的路由级布局
│   ├── loading.tsx         # 可选的加载状态
│   └── error.tsx           # 可选的错误边界
└── api/                    # 仅在需要 Next.js Route Handler 时使用
```

随着业务增长，可按实际需要增加以下源码目录：

```text
src/
├── components/             # 跨页面复用组件
├── features/               # 按业务领域组织的组件与逻辑
├── hooks/                  # 通用 React Hooks
├── lib/                    # API 客户端、工具函数与第三方封装
└── types/                  # 跨模块共享的前端类型
```

页面专用组件建议与对应路由就近放置；只有被多个页面或领域复用的代码再提升到公共目录。

## 环境变量

| 变量         | 示例值                  | 用途                               |
| ------------ | ----------------------- | ---------------------------------- |
| `API_ORIGIN` | `http://localhost:3001` | Next.js Rewrite 转发的后端服务地址 |

`API_ORIGIN` 只供 Next.js 配置读取。浏览器请求 `/api/*`，再由 Next.js
Rewrite 转发到该地址，从而让认证 Cookie 保持同站。前端 API 基础路径固定为
`/api`，无需配置公开环境变量。

## 常用命令

在仓库根目录执行：

```bash
pnpm --filter @repo/web dev
pnpm --filter @repo/web build
pnpm --filter @repo/web lint
pnpm --filter @repo/web typecheck
```

TypeScript 路径别名 `@/*` 指向 `src/*`，例如 `@/components/button`。

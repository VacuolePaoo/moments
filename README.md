# Moments

基于 Next.js、Cloudflare Workers、D1 和 CloudFlare ImgBed 文件托管的自部署个人说说项目。

- `apps/web`：Next.js 前端、同源会话代理和 ImgBed 文件上传代理
- `apps/api`：Hono Worker、管理员会话校验、D1 数据库和 OpenAPI

## 准备工作

准备一个可用的 [CloudFlare ImgBed](https://cfbed.sanyue.de/) 站点和 Cloudflare、Vercel、GitHub 账号，将本仓库 Fork 到自己的账号。

## 1. 准备站点密钥

每个环境单独生成一次随机密钥，存入密码管理器。

```powershell
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

将输出配置为 Worker 的 **Secret** `AUTH_SECRET`。只在首次设置管理员密码时将同一密钥粘贴到自己部署的 HTTPS 站点。不要将它配置到 Vercel、提交到 Git 或用作管理员密码。请长期保留，直接更换会让现有密码和会话失效。

## 2. 准备 ImgBed 文件托管

在 ImgBed 管理界面创建 API Token。推荐使用两个 Token：

- Vercel 上传 Token：只授予 `upload` 权限。
- Worker 删除 Token：只授予 `delete` 权限。

也可以使用同时拥有 `upload` 和 `delete` 权限的同一个 Token。`CFBED_BASE_URL` 必须填写自己的 ImgBed 站点源地址，例如 `https://file.example.com`，不要填写文档站地址，也不要带末尾 `/`。

## 3. 部署 Worker 和 D1

在 Cloudflare Dashboard 中创建 Workers Builds 项目并连接 Fork 后的 GitHub 仓库：

| 配置项         | 填写内容            |
| -------------- | ------------------- |
| Root directory | `/`，即仓库根目录 |
| Deploy command | `pnpm deploy:api` |

首次部署会自动创建名为 `moments-db` 的 D1 数据库，并将它绑定为 `DB`，然后执行 `apps/api/migrations` 中的全部迁移；不需要手动填写数据库 ID。后续部署只会执行尚未应用的迁移。

从旧版本升级时，先为 Worker 添加 `AUTH_SECRET`，再用 `pnpm deploy:api` 部署后端。脚本会自动执行包括 `0009_admin_sessions.sql` 在内的待处理迁移，无需手动迁移生产库。随后更新前端并完成密码初始化。既有内容及设置不变，旧登录会话失效。验证成功后可以移除两端旧的 Clerk 环境变量。

首次部署完成后，在 Worker 的 **Settings → Variables and Secrets** 中添加：

| 变量                    | 类型     | 示例或说明                                                            |
| ----------------------- | -------- | --------------------------------------------------------------------- |
| `ALLOWED_ORIGIN`      | Variable | 最终前端源地址，例如`https://moments.example.com`，不要带末尾 `/` |
| `AUTH_SECRET` | Secret | 上一步生成的随机密钥，使用 64 位十六进制字符串 |
| `CFBED_BASE_URL`      | Variable | ImgBed 源地址，例如`https://file.example.com`                       |
| `CFBED_API_TOKEN`     | Secret   | 拥有`delete` 权限的 ImgBed Token                                    |

保存变量后重新部署 Worker，记录其公开地址，例如：

```text
https://moments-api.<subdomain>.workers.dev
```

检查 Worker 和 D1：

```text
GET https://你的-worker-地址/health
GET https://你的-worker-地址/openapi.json
```

`/health` 应返回 `status: "ok"`、`database: "ok"`，以及 Worker 文件托管地址是否配置的 `fileOperationsConfigured`。

站点同时提供标准 RSS 2.0 订阅地址 `https://你的前端域名/rss.xml`，内容范围为最近 20 个亚洲/上海自然日；Worker 也在 `/rss.xml` 提供同一份源数据。

### 使用本地 Wrangler 部署

也可以在仓库根目录执行：

```bash
pnpm install
pnpm --filter @moments/api exec wrangler login
pnpm deploy:api
```

## 4. 部署 Vercel 前端

在 Vercel 导入同一个 GitHub 仓库：

| 配置项           | 填写内容     |
| ---------------- | ------------ |
| Framework Preset | Next.js      |
| Root Directory   | `apps/web` |

添加以下环境变量：

| 变量                                  | 类型         | 示例或说明                                |
| ------------------------------------- | ------------ | ----------------------------------------- |
| `NEXT_PUBLIC_API_BASE_URL`          | 公开         | Worker 公开源地址，不要带末尾`/`        |
| `CFBED_BASE_URL`                    | 服务端       | ImgBed 源地址，不要带末尾`/`            |
| `CFBED_API_TOKEN`                   | Secret       | 拥有`upload` 权限的 ImgBed Token        |
| `CFBED_UPLOAD_FOLDER`               | 服务端、可选 | 推荐填写`moments`                       |

只有以 `NEXT_PUBLIC_` 开头的变量会进入浏览器代码。不要给 站点密钥或 ImgBed Token 添加该前缀。

部署完成后，如果实际前端域名与 Worker 中的 `ALLOWED_ORIGIN` 不同，请更新 `ALLOWED_ORIGIN` 并重新部署 Worker。

## 5. 部署验收

1. 打开前端。首次部署或从旧版升级时，首页会弹出「设置管理员密码」。输入初始化密钥，设置并确认 8 到 128 个字符的密码。以后点击工具栏的登录按钮，只需输入密码。
2. 发布一条文字或图片说说。
3. 删除说说并进入回收站。
4. 测试恢复和永久删除。
5. 发布声音 Moment，确认录音上传到 ImgBed 的 `recording` 目录并可播放。
6. 永久删除带图片或录音的说说后，确认 ImgBed 中的文件也已删除。
7. 编辑说说并移除旧图片，确认文件托管服务删除成功后页面与 D1 中都不再保留该图片。
8. 打开设置页，确认系统状态、功能开关、内容公开、语音发布和每次加载数量均可保存并真实影响前后端。关闭语音发布后，发布框不再出现语音开关，已发布的语音仍可播放。
9. 测试完整备份；清空数据会要求输入固定确认文字，并在托管文件全部删除成功后清空 D1。

浏览器自动管理会话 Cookie，重启后是否保留取决于浏览器的会话恢复设置。服务端为活跃会话自动续期，长期未使用的会话会过期。工具栏的「登录管理」可退出当前设备、退出所有设备或修改密码。改密会撤销所有会话。内容备份与恢复不包含身份凭据。忘记密码时请查看 [后端恢复说明](apps/api/README.md#administrator-recovery)。

## 本地开发

```powershell
pnpm install
Copy-Item apps/web/.env.example apps/web/.env.local
Copy-Item apps/api/.dev.vars.example apps/api/.dev.vars
```

在 `apps/api/.dev.vars` 设置独立的 `AUTH_SECRET` 与 `ALLOWED_ORIGIN="http://localhost:3000"`，在 `apps/web/.env.local` 中填写 `NEXT_PUBLIC_API_BASE_URL=http://localhost:8787`。从 `http://localhost:3000` 访问。分别启动：

```powershell
pnpm dev:api
pnpm --dir apps/web dev
```

本地前端默认为 `http://localhost:3000`，Worker 默认为 `http://localhost:8787`。启动 API 时自动应用本地待执行迁移。本地 D1 数据与远程 D1 相互独立。

## 常用命令

```bash
pnpm check              # Worker 类型、Lint、测试、OpenAPI 和部署预检
pnpm test               # Worker 测试
pnpm openapi:generate   # 重新生成 OpenAPI 文件
```

更详细的后端说明见 [`apps/api/README.md`](apps/api/README.md)。

type JsonObject = { [key: string]: JsonValue };
type JsonValue = string | number | boolean | null | JsonObject | JsonValue[];

const translations: Readonly<Record<string, string>> = {
  "Moments API": "Moments API（中文）",
  "Configurable read and session-protected administration API for a personal Moments site, with D1-backed feature settings and maintenance operations.":
    "Moments 个人内容站点 API：读取权限可配置，管理操作由会话鉴权保护，功能设置与维护能力由 D1 提供。",
  System: "系统",
  Posts: "内容",
  Statistics: "统计",
  Trash: "回收站",
  Authentication: "身份认证",
  Settings: "设置",
  Maintenance: "数据维护",
  "Service metadata and health.": "服务元数据与健康状态。",
  "Public post reads (feed, date mode, random) and administrator mutations.":
    "公开读取内容（信息流、日期模式、随机回顾），以及管理员创建、编辑和删除内容。",
  "Aggregated posting statistics and administrator maintenance.":
    "发布统计聚合数据与管理员维护操作。",
  "Administrator recycle bin management.": "管理员回收站管理。",
  "Session and administrator status.": "会话与管理员状态。",
  "Public runtime settings and administrator updates.":
    "公开运行设置与管理员设置更新。",
  "Administrator backup and destructive data maintenance.":
    "管理员备份与破坏性数据维护操作。",
  "HttpOnly session cookie. All writes require the configured Origin.":
    "HttpOnly 会话 Cookie。所有写操作均需携带已配置的 Origin。",
  "Set the first administrator password": "首次设置管理员密码",
  "Public PBKDF2 salt (UTF-8), or null if AUTH_SECRET is missing.":
    "PBKDF2 的公开盐值，按 UTF-8 编码。未配置 AUTH_SECRET 时为 null。",
  "PBKDF2-HMAC-SHA256 of the UTF-8 password with the UTF-8 kdfSalt from /auth/me, 600000 iterations, 32 bytes as lowercase hex. Treat as a password.":
    "密码和 /auth/me 返回的 kdfSalt 均按 UTF-8 编码，使用 PBKDF2-HMAC-SHA256 迭代 600000 次，取 32 字节的小写十六进制值。须像密码一样保密。",
  "Sign in": "登录",
  "Sign out": "退出登录",
  "Sign out everywhere": "退出所有设备",
  "Change password and revoke all sessions": "修改密码并退出所有设备",
  "Session created.": "已创建会话。",
  "Session ended.": "已退出登录。",
  "Sessions revoked.": "所有会话已撤销。",
  "Origin or setup key rejected.": "请求来源或初始化密钥错误。",
  "Credentials changed.": "密码已变更。",
  "Request too large.": "请求过大。",
  "Invalid credentials format.": "凭据格式错误。",
  "Too many attempts.": "尝试次数过多。",
  "Stable post ID.": "稳定的内容 UUID。",
  "Ordered image URLs attached to this post.": "内容所附的有序图片 URL 列表。",
  "Calendar date in the fixed Asia/Shanghai time zone.":
    "固定亚洲/上海时区的日历日期，格式为 YYYY-MM-DD。",
  "Plain text. Consecutive spaces, tabs and line breaks are normalized before storage.":
    "纯文本。保存前会规范化连续空格、制表符和换行。",
  "Ordered image URLs, at most 18. Text or at least one image is required.":
    "有序图片 URL 列表，最多 18 张。正文和图片至少提供一项。",
  "Exact URL of the hosted image to delete from this post.":
    "要从该内容中删除的托管图片完整 URL。",
  "Start at the end of this Asia/Shanghai date and page toward older posts. Mutually exclusive with cursor and date.":
    "从该亚洲/上海日期的末尾开始向更早内容分页；不能与 cursor 或 date 同时使用。",
  "Return every post of this Asia/Shanghai date plus adjacent-date navigation, ignoring limit. Mutually exclusive with cursor and anchorDate.":
    "返回该亚洲/上海日期下的全部内容及相邻日期导航，忽略 limit；不能与 cursor 或 anchorDate 同时使用。",
  "Check Worker and D1 health": "检查 Worker 与 D1 健康状态",
  "List posts, or return every post of one Asia/Shanghai date":
    "分页获取内容列表，或返回某个亚洲/上海日期下的全部内容",
  "Create a post": "创建内容",
  "Get daily post counts and a rendered administrator narrative":
    "获取每日发布数量与管理员统计文案",
  "Recompute statistics aggregates from the posts table":
    "从 posts 表重新计算统计聚合数据",
  "Pick a random post and return every post from its date":
    "随机选择一篇内容并返回当天的全部内容",
  "Get a post and its adjacent post IDs": "获取单篇内容及相邻内容 ID",
  "Update a post": "更新内容",
  "Soft-delete a post": "将内容移入回收站",
  "Restore a soft-deleted post": "恢复回收站内容",
  "List soft-deleted posts": "分页获取回收站内容",
  "Permanently delete a post and its managed hosted files":
    "永久删除内容及其托管文件",
  "Delete one hosted image and detach it from a post":
    "删除单张托管图片并从内容中移除其 URL",
  "Get an RSS 2.0 feed for the most recent 20 Shanghai calendar days":
    "获取最近 20 个亚洲/上海自然日的 RSS 2.0 订阅源",
  "Get session and initialization status": "获取当前登录状态与初始化状态",
  "Get public site, feature and content settings":
    "获取公开的站点、功能和内容设置",
  "Get administrator settings": "获取管理员设置",
  "Update administrator settings": "更新管理员设置",
  "Export a structured backup of all posts and settings":
    "结构化导出全部内容与设置",
  "Validate a backup and preview post ID conflicts":
    "校验备份并预检内容 ID 冲突",
  "Restore posts and settings from a structured backup":
    "从结构化备份恢复内容与设置",
  "Permanently delete all posts and their managed hosted files":
    "永久删除全部内容及其托管文件",
  "The Worker can query D1.": "Worker 可以正常查询 D1。",
  "D1 is unavailable.": "D1 当前不可用。",
  "A newest-first cursor page, or a full day with navigation in date mode.":
    "按创建时间从新到旧排列的游标分页结果；日期模式下返回当天全部内容及导航。",
  "Invalid pagination cursor.": "分页游标无效。",
  "Invalid query parameters.": "查询参数无效。",
  "Unexpected server error.": "服务器发生意外错误。",
  "Post created.": "内容创建成功。",
  "Authentication required.": "需要登录。",
  "Administrator access required.": "需要管理员权限。",
  "Invalid request body.": "请求体无效。",
  "Authentication is not configured.": "身份认证尚未配置。",
  "Daily counts and a structured administrator narrative computed in Asia/Shanghai.":
    "按亚洲/上海时区计算的每日数量和结构化管理员统计文案。",
  "Fresh statistics after the rebuild.": "重建后的最新统计信息。",
  "The randomly selected Asia/Shanghai date and its posts.":
    "随机选中的亚洲/上海日期及当天内容。",
  "There are no posts to pick.": "当前没有可供随机选择的内容。",
  "The requested date has no posts.": "请求的日期没有内容。",
  "Post detail.": "内容详情。",
  "Post not found.": "内容不存在。",
  "Invalid post ID.": "内容 ID 无效。",
  "Post updated.": "内容更新成功。",
  "Hosted images require the image endpoint, and audio moments cannot be edited.":
    "托管图片必须通过内容图片删除接口移除，声音内容暂不支持编辑。",
  "Invalid request.": "请求无效。",
  "Post moved to the recycle bin.": "内容已移入回收站。",
  "Post restored.": "内容恢复成功。",
  "Post is not deleted.": "内容不在回收站中。",
  "A newest-deleted-first cursor page.":
    "按删除时间从新到旧排列的回收站游标分页结果。",
  "Hosted files and post permanently deleted.": "托管文件和内容已永久删除。",
  "Hosted image deleted and post image list updated.":
    "托管图片已删除，内容图片列表已更新。",
  "Post or attached image not found.": "内容或其所附图片不存在。",
  "Deleting the image would empty the post.":
    "删除该图片后内容将为空，无法执行删除。",
  "An RSS 2.0 XML document containing public posts.":
    "包含公开内容的 RSS 2.0 XML 文档。",
  "Post is not in the trash.": "内容不在回收站中。",
  "Hosted file deletion failed.": "托管文件删除失败。",
  "Authentication or hosted file deletion is not configured.":
    "身份认证或托管文件删除服务尚未配置。",
  "Authentication or hosted image deletion is not configured.":
    "身份认证或托管图片删除服务尚未配置。",
  "Authentication status.": "当前用户的身份认证与管理员状态。",
  "Current non-sensitive application settings.": "当前非敏感应用设置。",
  "Current application settings.": "当前应用设置。",
  "Updated application settings.": "更新后的应用设置。",
  "Complete structured backup.": "完整的结构化备份。",
  "Validated backup and current post ID conflicts.":
    "备份校验结果与当前内容 ID 冲突列表。",
  "Backup restored atomically, including derived data.":
    "备份已原子恢复，并已重建派生数据。",
  "The backup payload is too large.": "备份请求体过大。",
  "The backup is invalid or unsupported.": "备份无效或版本不受支持。",
  "Existing post IDs conflict and overwrite was not confirmed.":
    "存在相同内容 ID，且尚未确认覆盖。",
  "All hosted files and posts were permanently deleted.":
    "全部托管文件与内容均已永久删除。",
  "Content is not public.": "内容当前未公开。",
  "The feature is disabled.": "该功能已关闭。",
  "Settings are not initialized.": "设置尚未初始化。",
  "Invalid settings.": "设置内容无效。",
  "The confirmation phrase is invalid.": "确认文字无效。",
  "Administrator access and the configured origin are required.":
    "需要管理员权限，且请求必须来自已配置源站。",
  "Settings or authentication are not configured.": "设置或身份认证尚未配置。",
  "Display language used for weekday names.": "日期标题中星期名称的显示语言。",
};

const schemaPropertyDescriptions: Readonly<
  Record<string, Readonly<Record<string, string>>>
> = {
  Health: {
    status: "Worker 健康状态。",
    database: "D1 数据库健康状态。",
    fileOperationsConfigured: "Worker 是否配置了文件托管服务地址。",
    timestamp: "服务器生成响应时的 ISO 8601 时间。",
  },
  Error: {
    error: "错误信息。",
    requestId: "用于日志追踪的请求 UUID。",
  },
  PostList: {
    items: "当前页内容列表。",
    nextCursor: "下一页游标；没有更多内容时为 null。日期模式下恒为 null。",
    date: "仅在日期模式（?date=）下返回：请求的亚洲/上海日期。",
    navigation: "仅在日期模式（?date=）下返回：相邻有内容日期的导航信息。",
  },
  Post: {
    id: "稳定的内容 UUID。",
    kind: "内容形式：文章或声音。",
    content: "规范化后的正文。图片文章或声音内容允许为空字符串。",
    images: "内容所附的有序图片 URL 列表。",
    audio: "声音内容的托管文件信息；文章内容为 null。",
    createdAt: "创建时间，ISO 8601 格式。",
    updatedAt: "最后更新时间，ISO 8601 格式。",
    edited: "内容是否在创建后编辑过。",
  },
  MomentStatistics: {
    days: "按亚洲/上海日期统计的每日发布数量。",
    administratorNarrative: "后端生成的结构化管理员统计文案。",
  },
  DailyMomentCount: {
    date: "亚洲/上海日历日期。",
    count: "当天发布且未删除的内容数量。",
  },
  NarrativeParagraph: { segments: "该段落包含的文本片段。" },
  NarrativeSegment: {
    text: "文本内容。",
    bold: "前端是否应以粗体渲染该片段。",
  },
  PostDetail: {
    post: "内容正文与元数据。",
    navigation: "相邻公开内容的 ID。",
  },
  WritePost: {
    content: "正文；保存前会规范化连续空格、制表符和换行。",
    images: "有序图片 URL 列表，最多 18 张；正文和图片至少提供一项。",
  },
  CreateArticlePost: {
    kind: "固定为 article。",
    content: "正文；保存前会规范化连续空格、制表符和换行。",
    images: "有序图片 URL 列表，最多 18 张。",
  },
  CreateAudioPost: {
    kind: "固定为 audio。",
    content: "声音内容固定为空字符串。",
    images: "声音内容固定不包含图片。",
    audio: "录音托管文件及播放元数据。",
  },
  AudioMetadata: {
    url: "录音文件的托管 URL。",
    durationMs: "录音时长，单位为毫秒。",
    mimeType: "录音文件 MIME 类型。",
    sizeBytes: "录音文件字节数。",
  },
  DeletePostImage: {
    imageUrl: "要删除的托管图片完整 URL。",
  },
  DeletedPostList: {
    items: "当前页回收站内容列表。",
    nextCursor: "下一页游标；没有更多内容时为 null。",
  },
  DeletedPost: {
    id: "稳定的内容 UUID。",
    kind: "内容形式：文章或声音。",
    content: "规范化后的正文。",
    images: "内容所附的有序图片 URL 列表。",
    audio: "声音内容的托管文件信息；文章内容为 null。",
    createdAt: "创建时间，ISO 8601 格式。",
    updatedAt: "最后更新时间，ISO 8601 格式。",
    edited: "内容是否在创建后编辑过。",
    deletedAt: "移入回收站的时间，ISO 8601 格式。",
  },
  Setup: {
    setupProof:
      "将 moments:setup:v1: 和 AUTH_SECRET 依次拼接，取 UTF-8 的 SHA-256 小写十六进制摘要。",
    remember: "勾选后在此设备保持登录 30 天。",
  },
  Login: { remember: "勾选后在此设备保持登录 30 天。" },
  AuthStatus: {
    authenticated: "会话是否有效。",
    needsSetup: "是否需要首次设置管理员密码。",
    isAdmin: "是否拥有管理员权限。",
  },
  SiteSettings: {
    showName: "首页是否显示站点名称。",
    name: "站点名称。",
    description: "站点简介。",
  },
  FeatureSettings: {
    statistics: "统计功能是否启用。",
    random: "随机一天功能是否启用。",
    rss: "RSS 订阅功能是否启用。",
  },
  ContentSettings: {
    public: "未登录访问者是否可以读取内容。",
    voice: "语音发布是否启用；旧备份缺省时按启用恢复。",
    pageSize: "信息流每次加载数量。",
    shareToolbar: "分享页面是否显示底部工具栏；旧备份缺省时按显示恢复。",
  },
  FormatSettings: { weekdayLanguage: "日期标题中星期名称的显示语言。" },
  AppSettings: {
    site: "站点信息设置。",
    features: "功能开关。",
    content: "内容读取与分页设置。",
    format: "日期格式设置。",
    updatedAt: "设置最后更新时间。",
  },
  CompleteBackup: {
    version: "备份格式版本。",
    exportedAt: "备份生成时间。",
    settings: "导出时的应用设置。",
    posts: "全部公开及回收站内容。",
  },
  BackupPost: {
    id: "稳定的内容 UUID。",
    kind: "内容形式；旧备份缺省时按文章恢复。",
    content: "备份中的正文。",
    images: "备份中的有序图片 URL 列表。",
    audio: "备份中的录音托管文件信息。",
    createdAt: "原始创建时间，ISO 8601 格式。",
    updatedAt: "原始更新时间，ISO 8601 格式。",
    edited: "内容是否在创建后编辑过。",
    deletedAt: "移入回收站的时间；未删除时为 null。",
  },
  RestoreBackupPreviewRequest: {
    backup: "待校验的完整结构化备份。",
  },
  RestoreBackupPreview: {
    totalPosts: "备份中的内容总数。",
    conflictCount: "与当前数据库 ID 相同的内容数量。",
    conflictIds: "与当前数据库冲突的内容 UUID。",
    settingsWillBeRestored: "是否会同时恢复备份中的应用设置。",
  },
  RestoreBackupRequest: {
    backup: "待恢复的完整结构化备份。",
    overwriteConflicts: "是否明确授权覆盖相同 ID 的现有内容。",
  },
  RestoreBackupResult: {
    restoredPosts: "本次处理的备份内容总数。",
    insertedPosts: "新插入的内容数量。",
    overwrittenPosts: "覆盖的现有内容数量。",
    settings: "已恢复的应用设置。",
  },
  ClearPosts: {
    confirmation: "固定的数据清空确认文字。",
  },
  ClearPostsResult: {
    deletedPosts: "已删除的内容数量。",
    deletedFiles: "已删除的托管图片与录音文件数量。",
  },
};

function isJsonObject(value: JsonValue | undefined): value is JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function translate(value: JsonValue): JsonValue {
  if (typeof value === "string") return translations[value] ?? value;
  if (Array.isArray(value)) return value.map(translate);
  if (!isJsonObject(value)) return value;
  return Object.fromEntries(
    Object.entries(value).map(([key, child]) => [key, translate(child)]),
  );
}

function addSchemaPropertyDescriptions(document: JsonObject): void {
  const components = document.components;
  if (!isJsonObject(components)) return;
  const schemas = components.schemas;
  if (!isJsonObject(schemas)) return;

  for (const [schemaName, descriptions] of Object.entries(
    schemaPropertyDescriptions,
  )) {
    const schema = schemas[schemaName];
    if (!isJsonObject(schema)) continue;
    const properties = schema.properties;
    if (!isJsonObject(properties)) continue;
    for (const [propertyName, description] of Object.entries(descriptions)) {
      const property = properties[propertyName];
      if (isJsonObject(property)) property.description = description;
    }
  }
}

export function localizeOpenApiDocument(document: unknown): JsonObject {
  const cloned = JSON.parse(JSON.stringify(document)) as JsonValue;
  if (!isJsonObject(cloned))
    throw new Error("OpenAPI document is not an object.");
  const localized = translate(cloned);
  if (!isJsonObject(localized)) {
    throw new Error("Localized OpenAPI document is not an object.");
  }

  localized.servers = [
    {
      url: "http://localhost:8787",
      description: "本地 Wrangler 开发服务器；导入后可改为线上 API 地址。",
    },
  ];
  localized.tags = [
    { name: "系统", description: "服务元数据与健康状态。" },
    {
      name: "内容",
      description: "公开读取内容，以及管理员创建、编辑和删除内容。",
    },
    { name: "日期", description: "按亚洲/上海日期读取内容并导航。" },
    { name: "统计", description: "每日发布统计与管理员统计文案。" },
    { name: "回收站", description: "管理员查看、恢复和永久删除内容。" },
    { name: "身份认证", description: "会话与管理员状态。" },
    { name: "设置", description: "公开运行设置与管理员设置更新。" },
    { name: "数据维护", description: "管理员备份与破坏性数据维护操作。" },
  ];
  addSchemaPropertyDescriptions(localized);
  return localized;
}

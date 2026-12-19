import { workerApiBaseUrl } from "@/lib/worker-api";

export interface MomentPost {
  id: string;
  kind: "article" | "audio";
  content: string;
  images: string[];
  audio: AudioMetadata | null;
  createdAt: string;
  updatedAt: string;
  edited: boolean;
}

interface DateNavigation {
  newerDate: string | null;
  olderDate: string | null;
}

export interface PostList {
  items: MomentPost[];
  nextCursor: string | null;
  date?: string;
  navigation?: DateNavigation;
}

export interface DeletedMomentPost extends MomentPost {
  deletedAt: string;
}

export interface DeletedPostList {
  items: DeletedMomentPost[];
  nextCursor: string | null;
}

export interface DateDetail {
  date: string;
  items: MomentPost[];
  navigation: {
    newerDate: string | null;
    olderDate: string | null;
  };
}

export interface PostDetail {
  post: MomentPost;
  navigation: {
    newerId: string | null;
    olderId: string | null;
  };
}

export interface MomentStatistics {
  days: Array<{ date: string; count: number }>;
  administratorNarrative: Array<{
    segments: Array<{ text: string; bold: boolean }>;
  }>;
}

export interface AudioMetadata {
  url: string;
  durationMs: number;
  mimeType: string;
  sizeBytes: number;
}

export type WeekdayLanguage = "zh" | "en" | "ja";

export interface AppSettings {
  site: {
    showName: boolean;
    name: string;
    description: string;
  };
  features: {
    statistics: boolean;
    random: boolean;
    rss: boolean;
  };
  content: {
    public: boolean;
    voice: boolean;
    pageSize: number;
    shareToolbar: boolean;
  };
  format: {
    weekdayLanguage: WeekdayLanguage;
  };
  updatedAt: string;
}

export interface UpdateSettings {
  site?: Partial<AppSettings["site"]>;
  features?: Partial<AppSettings["features"]>;
  content?: Partial<AppSettings["content"]>;
  format?: Partial<AppSettings["format"]>;
}

export interface HealthStatus {
  status: "ok";
  database: "ok";
  fileOperationsConfigured: boolean;
  timestamp: string;
}

export interface CompleteBackup {
  version: 1;
  exportedAt: string;
  settings: AppSettings;
  posts: Array<MomentPost & { deletedAt: string | null }>;
}

export interface RestoreBackupPreview {
  totalPosts: number;
  conflictCount: number;
  conflictIds: string[];
  settingsWillBeRestored: true;
}

export interface RestoreBackupResult {
  restoredPosts: number;
  insertedPosts: number;
  overwrittenPosts: number;
  settings: AppSettings;
}

export interface ClearPostsResult {
  deletedPosts: number;
  deletedFiles: number;
}

export const MAX_IMAGES_PER_POST = 18;

export interface AuthStatus {
  authenticated: boolean;
  needsSetup: boolean;
  kdfSalt: string | null;
  isAdmin: boolean;
}

interface ApiErrorBody {
  error?: {
    code?: string;
    message?: string;
  };
  requestId?: string;
}

const API_BASE_URL = workerApiBaseUrl();

export class MomentsApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly requestId?: string,
  ) {
    super(message);
    this.name = "MomentsApiError";
  }
}

interface RequestOptions {
  method?: "GET" | "POST" | "PATCH" | "DELETE";
  body?: unknown;
  signal?: AbortSignal;
}

async function request<T>(
  path: string,
  options: RequestOptions = {},
): Promise<T> {
  const headers = new Headers();
  if (options.body) headers.set("Content-Type", "application/json");

  const response = await fetch(path, {
    method: options.method ?? "GET",
    headers,
    body: options.body ? JSON.stringify(options.body) : undefined,
    signal: options.signal,
  });

  if (response.status === 401 && !path.startsWith("/api/v1/auth/"))
    window.dispatchEvent(new Event("moments:expired"));
  if (!response.ok) {
    let body: ApiErrorBody = {};
    try {
      body = (await response.json()) as ApiErrorBody;
    } catch {
      // The status code still provides a stable fallback for non-JSON failures.
    }
    throw new MomentsApiError(
      response.status,
      body.error?.code ?? "REQUEST_FAILED",
      body.error?.message ?? "请求失败。",
      body.requestId,
    );
  }

  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

function isRetryableReadError(error: unknown): boolean {
  return (
    error instanceof TypeError ||
    (error instanceof MomentsApiError &&
      (error.status === 408 || error.status === 429 || error.status >= 500))
  );
}

export async function retryRead<T>(
  task: () => Promise<T>,
  attempts = 3,
): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      return await task();
    } catch (error) {
      lastError = error;
      if (!isRetryableReadError(error) || attempt === attempts - 1) throw error;
      await new Promise((resolve) =>
        window.setTimeout(resolve, 250 * (attempt + 1)),
      );
    }
  }
  throw lastError;
}

export function listPosts(
  options: {
    limit?: number;
    cursor?: string;
    anchorDate?: string;
    date?: string;
    signal?: AbortSignal;
  } = {},
): Promise<PostList> {
  const query = new URLSearchParams();
  if (options.limit !== undefined) query.set("limit", String(options.limit));
  if (options.cursor) query.set("cursor", options.cursor);
  if (options.anchorDate) query.set("anchorDate", options.anchorDate);
  if (options.date) query.set("date", options.date);
  return request<PostList>(`/api/v1/posts?${query.toString()}`, {
    signal: options.signal,
  });
}

function dateDetailFromPage(page: PostList): DateDetail {
  if (page.date === undefined || page.navigation === undefined) {
    throw new MomentsApiError(
      500,
      "INVALID_RESPONSE",
      "返回的日期数据不完整。",
    );
  }
  return { date: page.date, items: page.items, navigation: page.navigation };
}

export async function getDateDetail(
  date: string,
  signal?: AbortSignal,
): Promise<DateDetail> {
  const page = await listPosts({ date, signal });
  return dateDetailFromPage(page);
}

export function getPost(id: string, signal?: AbortSignal): Promise<PostDetail> {
  return request<PostDetail>(`/api/v1/posts/${encodeURIComponent(id)}`, {
    signal,
  });
}

export function getMomentStatistics(
  signal?: AbortSignal,
): Promise<MomentStatistics> {
  return request<MomentStatistics>("/api/v1/statistics", { signal });
}

export function rebuildStatistics(): Promise<MomentStatistics> {
  return request<MomentStatistics>("/api/v1/statistics/rebuild", {
    method: "POST",
  });
}

export async function getRandomMomentDate(
  signal?: AbortSignal,
): Promise<DateDetail> {
  const page = await request<PostList>("/api/v1/random", { signal });
  return dateDetailFromPage(page);
}

export function getAuthStatus(signal?: AbortSignal): Promise<AuthStatus> {
  return request<AuthStatus>("/api/v1/auth/me", { signal });
}

export function authenticate(
  action: "login" | "setup",
  body: { credential: string; remember: boolean; setupProof?: string },
) {
  return request<AuthStatus>("/api/v1/auth/" + action, {
    method: "POST",
    body,
  });
}
export function endSession(
  action: "logout" | "logout-all" | "password",
  body?: { currentCredential: string; credential: string },
) {
  return request<void>("/api/v1/auth/" + action, { method: "POST", body });
}

export function getPublicSettings(signal?: AbortSignal): Promise<AppSettings> {
  return request<AppSettings>("/api/v1/settings/public", { signal });
}

export function getSettings(signal?: AbortSignal): Promise<AppSettings> {
  return request<AppSettings>("/api/v1/settings", { signal });
}

export function updateSettings(update: UpdateSettings): Promise<AppSettings> {
  return request<AppSettings>("/api/v1/settings", {
    method: "PATCH",
    body: update,
  });
}

export function getHealth(signal?: AbortSignal): Promise<HealthStatus> {
  return request<HealthStatus>("/api/v1/health", { signal });
}

export function createCompleteBackup(): Promise<CompleteBackup> {
  return request<CompleteBackup>("/api/v1/maintenance/backup");
}

export function previewBackupRestore(
  backup: CompleteBackup,
): Promise<RestoreBackupPreview> {
  return request<RestoreBackupPreview>("/api/v1/maintenance/restore/preview", {
    method: "POST",
    body: { backup },
  });
}

export function restoreCompleteBackup(
  backup: CompleteBackup,
  overwriteConflicts: boolean,
): Promise<RestoreBackupResult> {
  return request<RestoreBackupResult>("/api/v1/maintenance/restore", {
    method: "POST",
    body: { backup, overwriteConflicts },
  });
}

export function clearAllPosts(confirmation: string): Promise<ClearPostsResult> {
  return request<ClearPostsResult>("/api/v1/maintenance/clear-posts", {
    method: "POST",
    body: { confirmation },
  });
}

export function apiDocumentationUrl(): string {
  return `${API_BASE_URL}/openapi.json`;
}

export function createPost(
  content: string,
  images: string[],
): Promise<MomentPost> {
  return request<MomentPost>("/api/v1/posts", {
    method: "POST",
    body: { kind: "article", content, images },
  });
}

export function createAudioPost(
  audio: AudioMetadata,
  images: string[],
): Promise<MomentPost> {
  return request<MomentPost>("/api/v1/posts", {
    method: "POST",
    body: { kind: "audio", audio, images },
  });
}

export function updatePost(
  id: string,
  content: string,
  images: string[],
): Promise<MomentPost> {
  return request<MomentPost>(`/api/v1/posts/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: { content, images },
  });
}

export function deletePostImage(
  id: string,
  imageUrl: string,
): Promise<MomentPost> {
  return request<MomentPost>(`/api/v1/posts/${encodeURIComponent(id)}/images`, {
    method: "DELETE",
    body: { imageUrl },
  });
}

export function deletePost(id: string): Promise<void> {
  return request<void>(`/api/v1/posts/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

export function restorePost(id: string): Promise<MomentPost> {
  return request<MomentPost>(
    `/api/v1/posts/${encodeURIComponent(id)}/restore`,
    {
      method: "POST",
    },
  );
}

export function listDeletedPosts(
  options: { limit?: number; cursor?: string; signal?: AbortSignal } = {},
): Promise<DeletedPostList> {
  const query = new URLSearchParams({ limit: String(options.limit ?? 20) });
  if (options.cursor) query.set("cursor", options.cursor);
  return request<DeletedPostList>(`/api/v1/trash?${query.toString()}`, {
    signal: options.signal,
  });
}

export function permanentlyDeletePost(id: string): Promise<void> {
  return request<void>(`/api/v1/trash/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

export async function uploadImage(file: File): Promise<string> {
  return (await uploadFile(file, "image")).url;
}

async function uploadFile(
  file: File,
  kind: "image" | "recording",
): Promise<{ url: string; mimeType: string; sizeBytes: number }> {
  const form = new FormData();
  form.set("file", file, file.name);
  form.set("kind", kind);
  const response = await fetch("/api/uploads", {
    method: "POST",
    body: form,
  });
  if (response.status === 401)
    window.dispatchEvent(new Event("moments:expired"));
  const body = (await response.json().catch(() => ({}))) as {
    url?: unknown;
    mimeType?: unknown;
    sizeBytes?: unknown;
    error?: { message?: unknown };
  };
  if (
    !response.ok ||
    typeof body.url !== "string" ||
    typeof body.mimeType !== "string" ||
    typeof body.sizeBytes !== "number"
  ) {
    throw new Error(
      typeof body.error?.message === "string"
        ? body.error.message
        : "图片上传失败。",
    );
  }
  return {
    url: body.url,
    mimeType: body.mimeType,
    sizeBytes: body.sizeBytes,
  };
}

export async function uploadRecording(
  file: File,
): Promise<Pick<AudioMetadata, "url" | "mimeType" | "sizeBytes">> {
  return uploadFile(file, "recording");
}

"use client";

import {
  createContext,
  useContext,
  useEffect,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import {
  ArrowRightIcon,
  EyeIcon,
  EyeOffIcon,
  KeyRoundIcon,
  LogInIcon,
  LogOutIcon,
  MonitorSmartphoneIcon,
  ShieldCheckIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Spinner } from "@/components/ui/spinner";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  authenticate,
  endSession,
  getAuthStatus,
  MomentsApiError,
  type AuthStatus,
} from "./api";

type AdminAccess = {
  kdfSalt: string | null;
  isAdmin: boolean;
  isCheckingAdmin: boolean;
  needsSetup: boolean;
  available: boolean;
};
const AdminAccessContext = createContext<AdminAccess | null>(null);

export function AdminAccessProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus | null | undefined>(
    undefined,
  );
  useEffect(() => {
    let active = true;
    let pending: AbortController | undefined;
    const check = () => {
      pending?.abort();
      const controller = new AbortController();
      pending = controller;
      void getAuthStatus(controller.signal)
        .then((result) => {
          if (!controller.signal.aborted && active) {
            if (
              status &&
              (status.isAdmin !== result.isAdmin ||
                status.needsSetup !== result.needsSetup)
            )
              window.location.reload();
            else setStatus(result);
          }
        })
        .catch(() => {
          if (!controller.signal.aborted && active)
            setStatus((previous) => previous ?? null);
        });
    };
    const expired = () => {
      if (status?.isAdmin) window.location.reload();
    };
    const onVisible = () => {
      if (!document.hidden) check();
    };
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) check();
    };
    const channel =
      typeof BroadcastChannel !== "undefined"
        ? new BroadcastChannel("moments-session")
        : null;
    if (channel) channel.onmessage = check;
    if (status === undefined) check();
    const timer = window.setInterval(() => {
      if (!document.hidden && status?.isAdmin) check();
    }, 60000);
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("pageshow", onPageShow);
    window.addEventListener("moments:expired", expired);
    return () => {
      active = false;
      pending?.abort();
      channel?.close();
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("pageshow", onPageShow);
      window.removeEventListener("moments:expired", expired);
    };
  }, [status]);
  return (
    <AdminAccessContext.Provider
      value={{
        kdfSalt: status?.kdfSalt ?? null,
        isAdmin: status?.isAdmin ?? false,
        isCheckingAdmin: status === undefined,
        needsSetup: status?.needsSetup ?? false,
        available: Boolean(status),
      }}
    >
      {children}
    </AdminAccessContext.Provider>
  );
}

export function useAdminAccess() {
  const access = useContext(AdminAccessContext);
  if (!access)
    throw new Error("useAdminAccess 必须在 AdminAccessProvider 中使用。");
  return access;
}

function SecretField({
  name,
  label,
  placeholder,
  autoComplete,
}: {
  name: string;
  label: string;
  placeholder: string;
  autoComplete: string;
}) {
  const [visible, setVisible] = useState(false);
  const action = (visible ? "隐藏" : "显示") + label;
  return (
    <div className="grid gap-2">
      <Label htmlFor={name}>{label}</Label>
      <InputGroup className="h-10">
        <InputGroupInput
          id={name}
          name={name}
          type={visible ? "text" : "password"}
          required
          autoComplete={autoComplete}
          placeholder={placeholder}
          minLength={name === "setupKey" ? 32 : 12}
          maxLength={name === "setupKey" ? 256 : 128}
        />
        <InputGroupAddon align="inline-end">
          <Tooltip>
            <TooltipTrigger
              render={
                <InputGroupButton
                  size="icon-sm"
                  aria-label={action}
                  onClick={() => setVisible(!visible)}
                />
              }
            >
              {visible ? <EyeOffIcon /> : <EyeIcon />}
            </TooltipTrigger>
            <TooltipContent>{action}</TooltipContent>
          </Tooltip>
        </InputGroupAddon>
      </InputGroup>
    </div>
  );
}

function hex(buffer: ArrayBuffer) {
  return Array.from(new Uint8Array(buffer), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}

// The derived value is a reusable credential. Never log or persist it.
async function deriveCredential(password: string, salt: string) {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  return hex(
    await crypto.subtle.deriveBits(
      {
        name: "PBKDF2",
        salt: encoder.encode(salt),
        iterations: 600000,
        hash: "SHA-256",
      },
      key,
      256,
    ),
  );
}

const titles = {
  setup: "设置管理员密码",
  login: "管理员登录",
  account: "登录管理",
  password: "修改密码",
};
const descriptions = {
  setup: "首次使用，请输入部署时配置的 AUTH_SECRET，验证站点所有权。",
  login: "输入密码，继续发布和管理你的说说。",
  account: "当前设备已登录，可管理本站的内容与设置。",
  password: "修改后所有设备都会退出，请使用新密码重新登录。",
};
export function AuthControls({ compact = false }: { compact?: boolean }) {
  const { needsSetup, isAdmin, available, kdfSalt } = useAdminAccess();
  const [open, setOpen] = useState(needsSetup);
  const [changing, setChanging] = useState(false);
  const [remember, setRemember] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const mode = isAdmin
    ? changing
      ? "password"
      : "account"
    : needsSetup
      ? "setup"
      : "login";
  const Icon = isAdmin
    ? ShieldCheckIcon
    : needsSetup
      ? KeyRoundIcon
      : LogInIcon;
  const label = available ? titles[mode] : "连接失败，点击重试";
  const creating = mode === "setup" || mode === "password";

  async function run(task: () => Promise<unknown>) {
    setBusy(true);
    setError("");
    try {
      await task();
      if (!isAdmin && !(await getAuthStatus()).isAdmin) {
        setError("未能保存登录状态，请使用 HTTPS 或 localhost 并允许 Cookie。");
        return;
      }
      if (typeof BroadcastChannel !== "undefined") {
        const channel = new BroadcastChannel("moments-session");
        channel.postMessage("refresh");
        channel.close();
      }
      // Drop all in-memory feed, settings and private detail caches on identity changes.
      window.location.reload();
    } catch (reason) {
      if (
        reason instanceof MomentsApiError &&
        (reason.code === "AUTH_CHANGED" ||
          reason.code === "AUTHENTICATION_REQUIRED")
      ) {
        window.location.reload();
        return;
      }
      setError(
        reason instanceof MomentsApiError
          ? reason.code === "ORIGIN_NOT_ALLOWED"
            ? "请检查 Worker 中的 ALLOWED_ORIGIN 是否与当前站点一致。"
            : reason.code === "VALIDATION_ERROR"
              ? "请检查密码长度和初始化密钥。"
              : /[\u4e00-\u9fff]/u.test(reason.message)
                ? reason.message
                : "无法完成操作，请稍后重试。"
          : "无法连接站点，请稍后重试。",
      );
    } finally {
      setBusy(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const data = new FormData(event.currentTarget);
    const password = String(data.get("password"));
    if (!password.trim()) {
      setError("密码不能只包含空格。");
      return;
    }
    if (creating && password !== data.get("confirm")) {
      setError("两次输入的密码不一致。");
      return;
    }
    if (!crypto.subtle) {
      setError("请通过 HTTPS 或 localhost 打开本站。");
      return;
    }
    if (!kdfSalt) {
      setError("请在 Worker 中配置 AUTH_SECRET 后刷新页面。");
      return;
    }
    if (mode === "setup" && password === data.get("setupKey")) {
      setError("密码不能与初始化密钥相同。");
      return;
    }
    void run(async () => {
      if (mode === "password") {
        const [credential, currentCredential] = await Promise.all([
          deriveCredential(password, kdfSalt),
          deriveCredential(String(data.get("currentPassword")), kdfSalt),
        ]);
        return endSession("password", { currentCredential, credential });
      }
      const credential = await deriveCredential(password, kdfSalt);
      if (mode === "setup") {
        const key = new TextEncoder().encode(
          "moments:setup:v1:" + String(data.get("setupKey")),
        );
        const setupProof = hex(await crypto.subtle.digest("SHA-256", key));
        return authenticate("setup", { credential, remember, setupProof });
      }
      return authenticate("login", { credential, remember });
    });
  }

  return (
    <>
      <Tooltip>
        <TooltipTrigger
          render={
            <Button
              type="button"
              variant="ghost"
              size={compact ? "icon-lg" : "default"}
              className={compact ? "size-11 rounded-full!" : undefined}
              aria-label={label}
              onClick={() =>
                available ? setOpen(true) : window.location.reload()
              }
            />
          }
        >
          <Icon />
          {!compact && label}
        </TooltipTrigger>
        <TooltipContent>{label}</TooltipContent>
      </Tooltip>
      <Dialog
        open={open}
        onOpenChange={(next) => {
          if (!busy) {
            setOpen(next);
            setChanging(false);
            setError("");
          }
        }}
      >
        <DialogContent className="max-h-[calc(100dvh-2rem)] gap-6 overflow-y-auto rounded-2xl p-6 shadow-xl sm:max-w-[25rem]">
          <div className="grid gap-2">
            <div className="mb-2 flex size-11 items-center justify-center rounded-xl border bg-muted/60">
              <Icon className="size-5" aria-hidden />
            </div>
            <DialogTitle className="text-xl font-semibold tracking-tight">
              {titles[mode]}
            </DialogTitle>
            <DialogDescription className="leading-relaxed">
              {descriptions[mode]}
            </DialogDescription>
          </div>
          {!kdfSalt ? (
            <div className="grid gap-4">
              <p className="rounded-lg bg-muted p-3 leading-relaxed">
                请先在 Cloudflare Worker 的机密变量中添加 AUTH_SECRET，使用至少
                32 个字符的随机密钥。保存后刷新此页。
              </p>
              <Button onClick={() => window.location.reload()}>刷新页面</Button>
            </div>
          ) : mode === "account" ? (
            <div className="grid gap-2">
              <Button
                variant="outline"
                className="h-10 justify-start"
                disabled={busy}
                onClick={() => {
                  setChanging(true);
                  setError("");
                }}
              >
                <KeyRoundIcon />
                修改密码
              </Button>
              <Button
                variant="outline"
                className="h-10 justify-start"
                disabled={busy}
                onClick={() => void run(() => endSession("logout-all"))}
              >
                <MonitorSmartphoneIcon />
                退出所有设备
              </Button>
              <Button
                className="mt-2 h-10"
                disabled={busy}
                onClick={() => void run(() => endSession("logout"))}
              >
                <LogOutIcon />
                退出当前设备
              </Button>
            </div>
          ) : (
            <form key={mode} className="grid gap-5" onSubmit={submit}>
              {needsSetup && (
                <SecretField
                  name="setupKey"
                  label="初始化密钥"
                  placeholder="粘贴 Worker 中的密钥"
                  autoComplete="off"
                />
              )}
              {changing && (
                <SecretField
                  name="currentPassword"
                  label="当前密码"
                  placeholder="输入当前密码"
                  autoComplete="current-password"
                />
              )}
              <SecretField
                name="password"
                label={creating ? "新密码" : "管理员密码"}
                placeholder={
                  creating ? "请输入 12 到 128 个字符" : "输入管理员密码"
                }
                autoComplete={creating ? "new-password" : "current-password"}
              />
              {creating && (
                <SecretField
                  name="confirm"
                  label="确认密码"
                  placeholder="再次输入新密码"
                  autoComplete="new-password"
                />
              )}
              {!isAdmin && (
                <div className="flex items-center justify-between">
                  <Label
                    htmlFor="remember"
                    className="font-normal text-muted-foreground"
                  >
                    在此设备保持登录 30 天
                  </Label>
                  <Switch
                    id="remember"
                    checked={remember}
                    onCheckedChange={setRemember}
                  />
                </div>
              )}
              <Button type="submit" className="h-10 w-full" disabled={busy}>
                {busy ? <Spinner /> : null}
                {changing
                  ? "保存并退出"
                  : needsSetup
                    ? "完成设置并登录"
                    : "登录"}
                {!busy && <ArrowRightIcon />}
              </Button>
            </form>
          )}
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

export type ImgBedBindings = Partial<
  Pick<Env, "CFBED_BASE_URL" | "CFBED_API_TOKEN">
>;

export type AppEnv = {
  Bindings: Env & { AUTH_SECRET?: string };
  Variables: {
    requestId: string;
  };
};

interface VerifiedSession {
  userId: string;
}

export type TokenVerifier = (
  token: string,
  env: AppEnv["Bindings"],
) => Promise<VerifiedSession>;

export type ImageDeleter = (
  images: string[],
  env: ImgBedBindings,
) => Promise<void>;

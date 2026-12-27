import { AuthForm } from "@/features/auth/form";
import { returnPath } from "@/domain/config";
import { showcase } from "@/server/wag-config.mjs";
export const metadata = { title: "Sign in" };
export default async function Page({ searchParams }: PageProps<"/login">) {
  const { next, token_hash, type } = await searchParams;
  return (
    <AuthForm
      mode="login"
      demo={showcase()}
      next={returnPath(next)}
      hash={typeof token_hash === "string" ? token_hash : undefined}
      type={typeof type === "string" ? type : undefined}
    />
  );
}

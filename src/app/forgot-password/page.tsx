import { AuthForm } from "@/features/auth/form";
import { returnPath } from "@/domain/config";
export const metadata = { title: "Forgot password" };
export default async function Page({ searchParams }: PageProps<"/forgot-password">) {
  const { next, token_hash, type } = await searchParams;
  return (
    <AuthForm
      mode="forgot"
      next={returnPath(next)}
      hash={typeof token_hash === "string" ? token_hash : undefined}
      type={typeof type === "string" ? type : undefined}
    />
  );
}

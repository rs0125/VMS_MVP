import { Accept } from "@/features/auth/accept";
export const metadata = { title: "Join a property" };
export default async function Page({ params }: PageProps<"/join/[token]">) {
  return <Accept token={(await params).token} />;
}

import { redirect } from "next/navigation";

export default async function GoalRedirectPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  redirect(`/pot/${id}`);
}

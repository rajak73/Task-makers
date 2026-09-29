import { requirePageUser } from "@/lib/auth/session";
import { WorkspaceTabs } from "@/components/workspace/WorkspaceTabs";

export default async function WorkspaceLayout({ children }: LayoutProps<"/workspace">) {
  await requirePageUser("/workspace");
  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 py-6">
      <WorkspaceTabs />
      {children}
    </div>
  );
}

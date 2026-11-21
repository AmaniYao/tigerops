import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { meQueryOptions } from "@/lib/session";
import { AppShell, PendingAccess } from "@/components/app/app-shell";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async ({ context }) => {
    const { data } = await supabase.auth.getUser();
    if (!data.user) throw redirect({ to: "/auth" });
    const me = await context.queryClient.fetchQuery(meQueryOptions);
    if (!me) throw redirect({ to: "/auth" });
    return { me, roles: me.isActive ? me.roles : [] };
  },
  component: AuthedLayout,
});

function AuthedLayout() {
  const { me, roles } = Route.useRouteContext();
  if (roles.length === 0) return <PendingAccess me={me} />;
  return (
    <AppShell me={me} roles={roles}>
      <Outlet />
    </AppShell>
  );
}

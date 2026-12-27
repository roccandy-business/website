import Link from "next/link";

export function AccountTabs({ active, canManageUsers }: {
  active: "users" | "login";
  canManageUsers: boolean;
}) {
  if (!canManageUsers) return null;

  const tabs = [
    { id: "users", label: "Users", href: "/admin/settings/users" },
    { id: "login", label: "My login", href: "/admin/settings/password" },
  ] as const;

  return (
    <nav aria-label="Users and login" className="flex gap-6 border-b border-zinc-200">
      {tabs.map(tab => (
        <Link key={tab.id} href={tab.href} aria-current={tab.id === active ? "page" : undefined}
          className={`border-b-2 px-0.5 pb-3 pt-2 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 ${tab.id === active ? "border-emerald-800 text-emerald-900" : "border-transparent text-zinc-600 hover:text-zinc-950"}`}>
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}

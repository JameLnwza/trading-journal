import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { BottomNav, TopNav } from '@/components/Nav';

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect('/login');

  return (
    <div className="min-h-dvh">
      <TopNav email={user.email ?? null} />
      <main className="mx-auto max-w-6xl px-4 pb-28 pt-5 md:pb-12">{children}</main>
      <BottomNav />
    </div>
  );
}

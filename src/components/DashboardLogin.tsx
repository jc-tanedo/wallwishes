'use client';

import { useState, type FormEvent } from 'react';
import { LoadingIndicator } from 'm3-expressive-react';
import { ArrowRight, Eye, EyeOff, HelpCircle, PenLine } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAppTheme } from './AppThemeProvider';
import { ThemeToggle } from './ThemeToggle';
import { withBasePath } from '@/lib/url';

export function DashboardLogin({ configured }: { configured: boolean }) {
  const router = useRouter();
  const { mode } = useAppTheme();
  const [password, setPassword] = useState('');
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pending || !configured) return;
    setError('');
    setPending(true);

    try {
      const response = await fetch(withBasePath('/api/dashboard/auth'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      if (response.ok) {
        setPassword('');
        router.refresh();
        return;
      }

      const result = await response.json().catch(() => null);
      setError(result?.error || 'Could not sign in. Please try again.');
    } catch {
      setError('Could not reach WallWishes. Please try again.');
    }
    setPending(false);
  };

  return (
    <main
      data-mode={mode}
      className="group relative grid min-h-[100svh] place-items-center overflow-hidden bg-[#fafafa] px-5 py-20 text-[#121216] data-[mode=dark]:bg-[#101115] data-[mode=dark]:text-[#f7f7f8]"
    >
      <div className="absolute right-5 top-5 flex items-center gap-2 sm:right-8">
        <Link
          href="/help"
          className="inline-flex h-10 items-center gap-1.5 rounded-full border border-[#dedee3] bg-white px-3.5 text-xs font-semibold text-[#121216] transition-colors hover:bg-[#f2f2f5] group-data-[mode=dark]:border-[#3c3d46] group-data-[mode=dark]:bg-[#22232a] group-data-[mode=dark]:text-[#f7f7f8] group-data-[mode=dark]:hover:bg-[#2c2d36]"
        >
          <HelpCircle aria-hidden="true" className="h-4 w-4" />
          <span>Help &amp; Guide</span>
        </Link>
        <ThemeToggle variant="outlined" />
      </div>

      <section
        aria-labelledby="dashboard-sign-in-title"
        className="w-full max-w-[420px] rounded-[26px] border border-[#e6e6e9] bg-white px-7 py-9 shadow-[0_8px_32px_-20px_#00000026] group-data-[mode=dark]:border-[#303137] group-data-[mode=dark]:bg-[#191a1f] sm:px-10 sm:py-11"
      >
        <div className="mb-9 flex items-center gap-3">
          <div className="grid h-11 w-11 shrink-0 place-items-center rounded-[14px] bg-[linear-gradient(145deg,#6944dc_5%,#bf3198_50%,#ec713d_100%)] text-white">
            <PenLine aria-hidden="true" className="h-5 w-5" />
          </div>
          <span className="font-brand text-[21px] font-extrabold tracking-tight">WallWishes</span>
        </div>

        <h1 id="dashboard-sign-in-title" className="font-brand text-[32px] leading-tight font-extrabold tracking-tight">Sign in</h1>
        {configured ? (
          <>
            <p className="mt-2 text-sm text-[#62636b] group-data-[mode=dark]:text-[#a9a9b5]">
              Enter your dashboard password to continue.
            </p>
            <form method="post" onSubmit={handleSubmit} className="mt-7 flex flex-col gap-5">
              <div>
                <label htmlFor="dashboard-password" className="text-sm font-semibold">Password</label>
                <div className="mt-2 flex items-center rounded-xl border border-[#dedee3] bg-[#f7f7f9] focus-within:border-[#9b3bb4] focus-within:ring-2 focus-within:ring-[#9b3bb4]/20 group-data-[mode=dark]:border-[#3c3d46] group-data-[mode=dark]:bg-[#22232a]">
                  <input
                    id="dashboard-password"
                    name="password"
                    type={visible ? 'text' : 'password'}
                    autoComplete="current-password"
                    maxLength={1024}
                    required
                    value={password}
                    aria-invalid={Boolean(error)}
                    aria-describedby={error ? 'dashboard-password-error' : undefined}
                    onChange={(event) => {
                      setPassword(event.target.value);
                      if (error) setError('');
                    }}
                    className="h-12 min-w-0 flex-1 bg-transparent px-3.5 text-base outline-none"
                  />
                  <button
                    type="button"
                    aria-label="Show password"
                    aria-pressed={visible}
                    onClick={() => setVisible((previous) => !previous)}
                    className="mr-1.5 grid h-10 w-10 place-items-center rounded-lg text-[#62636b] hover:bg-black/5 focus-visible:outline-2 focus-visible:outline-[#9b3bb4] group-data-[mode=dark]:text-[#b9b9c3] group-data-[mode=dark]:hover:bg-white/10"
                  >
                    {visible ? <EyeOff aria-hidden="true" className="h-4 w-4" /> : <Eye aria-hidden="true" className="h-4 w-4" />}
                  </button>
                </div>
                {error && (
                  <p id="dashboard-password-error" role="alert" className="mt-2 text-sm text-[#b42344] group-data-[mode=dark]:text-[#ff9fb2]">
                    {error}
                  </p>
                )}
              </div>

              <button
                type="submit"
                disabled={pending}
                className="flex h-12 items-center justify-center gap-2 rounded-full bg-[#18181c] px-5 text-sm font-bold text-white transition-colors hover:bg-[#36363e] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#9b3bb4] disabled:opacity-65 group-data-[mode=dark]:bg-[#f6f6f8] group-data-[mode=dark]:text-[#18181c] group-data-[mode=dark]:hover:bg-white"
              >
                {pending ? 'Signing in…' : 'Sign in'}
                {pending ? <LoadingIndicator size={16} color="currentColor" /> : <ArrowRight aria-hidden="true" className="h-4 w-4" />}
              </button>
            </form>
          </>
        ) : (
          <p className="mt-4 text-sm leading-relaxed text-[#62636b] group-data-[mode=dark]:text-[#a9a9b5]">
            Dashboard access hasn’t been set up. Ask the person who runs this instance to configure a dashboard password.
          </p>
        )}
      </section>
    </main>
  );
}

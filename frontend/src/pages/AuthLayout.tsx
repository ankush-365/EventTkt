import type { ReactNode } from 'react';

/** Two-column layout shared by the login and register pages. */
export function AuthLayout({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return (
    <div className="mx-auto grid min-h-[calc(100vh-64px)] max-w-6xl items-center gap-10 px-4 py-10 lg:grid-cols-2">
      <div className="hidden lg:block">
        <p className="font-display text-6xl leading-[0.95] font-extrabold tracking-tight">
          Your seat
          <br />
          is <span className="text-accent">waiting.</span>
        </p>
        <p className="mt-5 max-w-md text-lg text-stone-600">Concerts, conferences, sports and theatre. Find it, book it, done.</p>
      </div>
      <div className="mx-auto w-full max-w-md rounded-3xl bg-white p-8 shadow-xl ring-1 ring-black/5">
        <h1 className="font-display text-3xl font-bold">{title}</h1>
        <p className="mt-1 mb-6 text-sm text-stone-500">{subtitle}</p>
        {children}
      </div>
    </div>
  );
}

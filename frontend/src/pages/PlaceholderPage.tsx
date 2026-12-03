import { Layers } from 'lucide-react';
import { ROLE_LABELS, useAuth } from '../context/AuthContext';

interface PlaceholderPageProps {
  title: string;
  description: string;
  phaseLabel?: string;
}

export function PlaceholderPage({
  title,
  description,
  phaseLabel = 'Scheduled for upcoming phase',
}: PlaceholderPageProps) {
  const { user } = useAuth();

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            {title}
          </h1>
          <p className="mt-1 text-sm text-slate-600">{description}</p>
        </div>
        <span className="inline-flex w-fit items-center gap-1.5 rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">
          <Layers className="h-3.5 w-3.5" />
          {phaseLabel}
        </span>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="max-w-2xl space-y-3">
          <h2 className="text-base font-semibold text-slate-900">
            Session &amp; Route Guard Active
          </h2>
          <p className="text-sm leading-relaxed text-slate-600">
            Signed in as{' '}
            <span className="font-semibold text-slate-900">
              {user?.full_name}
            </span>{' '}
            ({user ? ROLE_LABELS[user.role] : 'Unknown'}). Your HTTP-only{' '}
            <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-slate-800">
              finora_token
            </code>{' '}
            cookie and role-based route protection are verified and active for
            this workspace.
          </p>
        </div>
      </div>
    </div>
  );
}

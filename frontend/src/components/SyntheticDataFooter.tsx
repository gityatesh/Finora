import { ShieldAlert } from 'lucide-react';

export const SYNTHETIC_DATA_NOTICE =
  'Finora is an academic decision-support prototype. All data is synthetic. Nothing here is a real or legally binding lending decision.';

interface SyntheticDataFooterProps {
  compact?: boolean;
}

export function SyntheticDataFooter({ compact = false }: SyntheticDataFooterProps) {
  return (
    <footer
      className={`border-t border-amber-200/80 bg-amber-50/90 text-amber-950 ${
        compact ? 'px-4 py-2.5' : 'px-4 py-3 sm:px-6'
      }`}
    >
      <div className="mx-auto flex max-w-7xl items-center justify-center gap-2 text-center text-xs font-medium">
        <ShieldAlert className="h-4 w-4 shrink-0 text-amber-600" />
        <span>{SYNTHETIC_DATA_NOTICE}</span>
      </div>
    </footer>
  );
}

import { Check, Circle } from 'lucide-react';

export function validatePasswordStrength(password: string): string | null {
  if (password.length < 8) {
    return 'Password must be at least 8 characters long.';
  }
  if (!/[a-zA-Z]/.test(password) || !/\d/.test(password)) {
    return 'Password must contain at least one letter and one number.';
  }
  return null;
}

export function PasswordRequirements({ password }: { password: string }) {
  const rules = [
    { label: 'At least 8 characters', met: password.length >= 8 },
    { label: 'At least one letter (A–Z, a–z)', met: /[a-zA-Z]/.test(password) },
    { label: 'At least one number (0–9)', met: /\d/.test(password) },
  ];

  return (
    <ul className="mt-2 space-y-1 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600 ring-1 ring-slate-200/70">
      {rules.map((rule) => (
        <li
          key={rule.label}
          className={`flex items-center gap-2 ${
            rule.met ? 'font-medium text-emerald-700' : 'text-slate-500'
          }`}
        >
          {rule.met ? (
            <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
          ) : (
            <Circle className="h-3 w-3 shrink-0 text-slate-400" />
          )}
          <span>{rule.label}</span>
        </li>
      ))}
    </ul>
  );
}

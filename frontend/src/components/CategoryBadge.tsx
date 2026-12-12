import type { Category } from '../types';
import { categoryLabel } from '../utils/format';

export const categoryStyles: Record<Category, { badge: string; band: string; icon: string }> = {
  CONCERT: { badge: 'bg-fuchsia-100 text-fuchsia-800', band: 'from-fuchsia-500 to-orange-400', icon: '♫' },
  CONFERENCE: { badge: 'bg-sky-100 text-sky-800', band: 'from-sky-500 to-indigo-500', icon: '◆' },
  SPORTS: { badge: 'bg-emerald-100 text-emerald-800', band: 'from-emerald-500 to-lime-400', icon: '●' },
  THEATRE: { badge: 'bg-amber-100 text-amber-800', band: 'from-amber-500 to-rose-500', icon: '◐' },
};

export function CategoryBadge({ category }: { category: Category }) {
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${categoryStyles[category].badge}`}>
      <span aria-hidden>{categoryStyles[category].icon}</span>
      {categoryLabel(category)}
    </span>
  );
}

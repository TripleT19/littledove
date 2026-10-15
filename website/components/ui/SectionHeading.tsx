import { cn } from '@/lib/utils';

interface Props {
  eyebrow?: string;
  title: string;
  description?: string;
  align?: 'left' | 'center';
  className?: string;
}

export function SectionHeading({ eyebrow, title, description, align = 'center', className }: Props) {
  return (
    <div className={cn(
      'max-w-2xl',
      align === 'center' ? 'mx-auto text-center' : '',
      className,
    )}>
      {eyebrow && (
        <div className="inline-flex items-center gap-2 rounded-full bg-sky-50 ring-1 ring-sky-100 px-3 py-1 text-[11px] font-bold uppercase tracking-widest text-sky-700 mb-3">
          {eyebrow}
        </div>
      )}
      <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight leading-tight">
        {title}
      </h2>
      {description && (
        <p className="mt-3 text-[15px] sm:text-base text-slate-600 leading-relaxed">
          {description}
        </p>
      )}
    </div>
  );
}
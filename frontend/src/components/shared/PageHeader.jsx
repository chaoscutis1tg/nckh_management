import { Badge } from '../ui/Badge.jsx';

export function PageHeader({ code, title, description, actions }) {
  const showTag = Boolean(code) && !/^(M\d|UC\d|F\d|DASH|KIT)/i.test(String(code).trim());
  return (
    <div className="flex flex-col md:flex-row md:items-center justify-between gap-2 sm:gap-3 shrink-0 min-w-0">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
          {showTag && (
            <Badge variant="indigo" className="font-semibold shrink-0">
              {code}
            </Badge>
          )}
          <h1 className="text-base sm:text-lg xl:text-[19.5px] 2xl:text-[21px] font-bold text-heading tracking-tight leading-snug line-clamp-2 sm:truncate">
            {title}
          </h1>
        </div>
        {description && (
          <p
            title={typeof description === 'string' ? description : undefined}
            className="text-xs sm:text-[12.5px] text-muted-foreground mt-0.5 line-clamp-1 2xl:line-clamp-2"
          >
            {description}
          </p>
        )}
      </div>
      {actions && (
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 shrink-0">{actions}</div>
      )}
    </div>
  );
}

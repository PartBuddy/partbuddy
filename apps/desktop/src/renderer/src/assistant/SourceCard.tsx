import { IconExternalLink, IconSearch, IconWorld } from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';

import type { ResearchSource } from '../../../shared/contract';
import { workBox, workRow } from './Fold';
import { linkClass } from '../ui/Button';
import { TextTip } from '../ui/Tooltip';

function host(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

/** A link that opens in the browser, marked as such the same way everywhere (AS-155). */
function SourceLink({ url, title }: { url: string; title: string }) {
  return (
    <TextTip label={url}>
      <a href={url} target="_blank" rel="noreferrer" className={`inline-flex min-w-0 items-center gap-1 ${linkClass}`}>
        <span className="truncate">{title}</span>
        <IconExternalLink className="size-icon-sm shrink-0" aria-hidden />
      </a>
    </TextTip>
  );
}

/**
 * A source of the assistant's research (B7), as a block of the work log (UI 2027 A15): a web search with the pages it
 * found, or a page it read. The links open in the browser; the text of the pages never shows here.
 */
export function SourceCard({ source }: { source: ResearchSource }) {
  const { t } = useTranslation();
  if (source.kind === 'search') {
    return (
      <div className={workBox} data-testid="source-card" data-kind="search">
        <p className={workRow}>
          <IconSearch className="size-icon-sm shrink-0 text-text-subtle" aria-hidden />
          <span className="min-w-0 truncate text-text-muted">{t('assistant.source.search', { query: source.query ?? '' })}</span>
        </p>
        {source.links && source.links.length > 0 ? (
          <ul className="flex flex-col gap-1 border-t border-border px-3 py-2 pl-7">
            {source.links.map((link) => (
              <li key={link.url} className="flex min-w-0 items-baseline gap-2">
                <SourceLink url={link.url} title={link.title} />
                <span className="shrink-0 text-xs text-text-muted">{host(link.url)}</span>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    );
  }
  if (!source.url) return null;
  return (
    <div className={workBox} data-testid="source-card" data-kind="page">
      <p className={workRow}>
        <IconWorld className="size-icon-sm shrink-0 text-text-subtle" aria-hidden />
        <span className="shrink-0 text-text-muted">{t('assistant.source.page')}</span>
        <SourceLink url={source.url} title={source.title ?? host(source.url)} />
      </p>
    </div>
  );
}

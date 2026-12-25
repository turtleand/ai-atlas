import { useEffect, useLayoutEffect, useRef } from 'react';
import { headlines, articleUrl, type HeadlineState } from './thunderclap/headlines';
import { layout } from './thunderclap/lettering';
import './LightningHeadlines.css';

interface Props {
  index: HeadlineState;
  reduced: boolean;
  onReading: (reading: boolean) => void;
}

function Article({ onReading }: Pick<Props, 'onReading'>) {
  const link = useRef<HTMLAnchorElement>(null);
  const hover = useRef(false);
  const focus = useRef(false);
  const index = headlines.length - 1;
  const title = headlines[index];

  useLayoutEffect(() => {
    const anchor = link.current;
    const scene = anchor?.parentElement;
    if (!anchor || !scene) return;
    const size = () => {
      const { width, height } = scene.getBoundingClientRect();
      if (!width || !height) return;
      const box = layout(width, height, index);
      const icon = Math.max(22, Math.min(39, 0.046 * width));
      const left = (width - box.mainWidth) / 2 - width * 0.016;
      // Keep the target around both the strike and the lifted resting line.
      const lift = Math.min(0.05 * height, 0.05 * width);
      const h = Math.max(46, box.height * 1.15);
      anchor.style.left = left + 'px';
      anchor.style.top = box.center - lift - h / 2 + 'px';
      anchor.style.width = width - 2 * left + icon + 9 + 'px';
      anchor.style.height = h + lift + 'px';
      anchor.style.setProperty('--symbol', icon + 'px');
    };
    size();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(size);
    observer.observe(scene);
    return () => observer.disconnect();
  }, [index]);

  useEffect(() => () => onReading(false), [onReading]);

  return (
    <a
      ref={link}
      className="lightning-headline-link"
      href={articleUrl}
      target="_blank"
      rel="noopener noreferrer"
      onFocus={() => {
        focus.current = true;
        onReading(true);
      }}
      onBlur={() => {
        focus.current = false;
        onReading(hover.current);
      }}
      onPointerEnter={(e) => {
        if (e.pointerType === 'mouse') {
          hover.current = true;
          onReading(true);
        }
      }}
      onPointerLeave={() => {
        hover.current = false;
        onReading(focus.current);
      }}
    >
      <span className="lightning-transcript">
        {title.lead} {title.end}
      </span>
      <span className="lightning-arrow" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none" width="75%" height="75%">
          <path d="M5 19 18.5 5.5M6 5h13v13" stroke="currentColor" strokeWidth="2.3" strokeLinejoin="round" />
        </svg>
      </span>
    </a>
  );
}

export function LightningHeadlines({ index, reduced, onReading }: Props) {
  if (reduced || index === 'transcript') {
    return (
      <details className="lightning-reader">
        <summary>
          Read headlines <span>({headlines.length})</span>
        </summary>
        {headlines.map(({ lead, end }, i) => (
          <p key={lead}>
            {i === headlines.length - 1 ? (
              <a href={articleUrl} target="_blank" rel="noopener noreferrer">
                {lead} {end}
              </a>
            ) : (
              lead + ' ' + end
            )}
          </p>
        ))}
      </details>
    );
  }
  const headline = headlines[index];
  if (!headline) return null;
  return (
    <div className="lightning-headline">
      {index === headlines.length - 1 ? (
        <Article onReading={onReading} />
      ) : (
        <span className="lightning-transcript">
          {headline.lead} {headline.end}
        </span>
      )}
    </div>
  );
}

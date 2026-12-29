import type { CSSProperties } from 'react';

// Deterministic placement keeps server rendering stable; CSS handles the slow fall.
export function SnowBackground() {
  return <div className="snowfall" aria-hidden="true">
    {Array.from({ length: 36 }, (_, index) => <span key={index} style={{
      left: `${(index * 47 + 13) % 100}%`,
      '--snow-start': `${(index * 31 + 7) % 100}%`,
      '--snow-size': `${2 + index % 3}px`,
      '--snow-duration': `${28 + index % 7 * 3}s`,
      '--snow-delay': `-${index * 7 + 3}s`,
    } as CSSProperties} />)}
  </div>;
}

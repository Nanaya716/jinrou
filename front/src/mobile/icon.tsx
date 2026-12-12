import * as React from 'react';

// Same Lucide sprite as the Jade navigation, without a second icon runtime.
export function MobileIcon({
  name,
  size = 20,
}: {
  name: string;
  size?: number;
}) {
  return (
    <svg className="mobile-icon" width={size} height={size} aria-hidden="true">
      <use xlinkHref={`/mobile/icons.svg#${name}`} />
    </svg>
  );
}

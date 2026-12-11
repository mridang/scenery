import { SiteShell } from '@/domain/views/site';
import type { ReactElement, ReactNode } from 'react';

/** Every public and signed-in page shares the same header and footer. */
export default function SiteLayout({
  children,
}: Readonly<{ children: ReactNode }>): ReactElement {
  return <SiteShell>{children}</SiteShell>;
}

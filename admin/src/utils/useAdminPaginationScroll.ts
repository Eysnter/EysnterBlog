import { useLayoutEffect, useRef } from 'react';

/** Both admin shells scroll their main content independently of the window. */
export function useAdminPaginationScroll(page: number) {
  const previous = useRef(page);
  useLayoutEffect(() => {
    if (previous.current === page) return;
    previous.current = page;
    const main = document.querySelector<HTMLElement>('main.paper-main, main.cozy-main');
    if (main) main.scrollTop = 0;
    else if (document.scrollingElement) document.scrollingElement.scrollTop = 0;
  }, [page]);
}

import { ReactNode, useEffect, useState } from 'react';

/**
 * Draws its content one frame after the rest of the page. A big form then costs two short steps
 * instead of one long freeze. Use it around content at the end of a page, so nothing moves.
 */
const AfterFirstPaint = ({ children }: { children: ReactNode }) => {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const frame = requestAnimationFrame(() => setReady(true));
    return () => cancelAnimationFrame(frame);
  }, []);

  return ready ? <>{children}</> : null;
};

export default AfterFirstPaint;

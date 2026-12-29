import React, { memo, useLayoutEffect, useRef } from 'react';

/**
 * Wraps a component so a parent can pass inline handlers without redrawing it each time the parent
 * redraws. The component sees one fixed function per handler, and that function calls the newest one.
 * Only for props that are called on an event. Do not use it for functions that return what to draw.
 */
export function withStableHandlers<P extends object>(Component: React.ComponentType<P>) {
  const Memo: any = memo(Component);

  return function WithStableHandlers(props: P) {
    const latest = useRef<any>(props);
    const handlers = useRef<Record<string, (...args: any[]) => any>>({});
    useLayoutEffect(() => {
      latest.current = props;
    });

    const stable: any = { ...props };
    for (const key in stable) {
      if (typeof stable[key] === 'function') {
        stable[key] = handlers.current[key] ??= (...args) => latest.current[key]?.(...args);
      }
    }
    return <Memo {...stable} />;
  };
}

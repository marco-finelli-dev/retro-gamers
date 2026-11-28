/** Presentation only: editor commands and Portable Text values remain engine-owned. */
export function getToolbarStyle(activeStyle: string | undefined, selectedBlockCount: number) {
  return activeStyle ?? (selectedBlockCount > 1 ? 'mixed' : 'normal');
}

export function getDecoratorPressed(
  active: boolean,
  hasTextSelection: boolean,
  spans: Array<{ node: { marks?: string[] } }>,
  decorator: string,
): boolean | 'mixed' {
  if (active) return true;
  return hasTextSelection && spans.some(({ node }) => node.marks?.includes(decorator)) ? 'mixed' : false;
}

export function getMenuFocusIndex(key: string, index: number, count: number) {
  if (!count) return -1;
  if (key === 'Home') return 0;
  if (key === 'End') return count - 1;
  if (key === 'ArrowDown') return (index + 1) % count;
  if (key === 'ArrowUp') return (index - 1 + count) % count;
  return -1;
}

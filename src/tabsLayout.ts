export const MIN_TAB_WIDTH = 14;
export const MAX_TAB_WIDTH = 31;
export const NEW_TAB_BUTTON_WIDTH = 3;
export const TAB_STRIP_PADDING = 1;
export const TABS_BOTTOM_MARGIN = 1;

export function getResponsiveTabWidth(
  tuiWidth: number,
  tabCount: number,
): number {
  if (tabCount === 0) return MAX_TAB_WIDTH;

  const availableWidth = Math.max(
    0,
    Math.floor(tuiWidth) - 2 * TAB_STRIP_PADDING,
  );
  const maximumWidth = Math.min(availableWidth, MAX_TAB_WIDTH);

  const minimumRows = countRows(availableWidth, tabCount, MIN_TAB_WIDTH);

  for (let tabWidth = maximumWidth; tabWidth >= MIN_TAB_WIDTH; tabWidth--) {
    if (countRows(availableWidth, tabCount, tabWidth) === minimumRows) {
      return tabWidth;
    }
  }

  return MIN_TAB_WIDTH;
}

function countRows(
  availableWidth: number,
  tabCount: number,
  tabWidth: number,
): number {
  const tabsPerRow = Math.max(1, Math.floor(availableWidth / tabWidth));
  const tabRows = Math.ceil(tabCount / tabsPerRow);
  const tabsOnLastRow = tabCount - (tabRows - 1) * tabsPerRow;
  const newTabButtonFits =
    tabsOnLastRow * tabWidth + NEW_TAB_BUTTON_WIDTH <= availableWidth;

  return tabRows + (newTabButtonFits ? 0 : 1);
}

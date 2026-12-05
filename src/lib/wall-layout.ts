import { SESSION_NUMBER_SETTINGS } from './session-config';

export function computeWallGridGeometry(
  pledgeCount: number,
  settings?: { grid_columns: number; grid_rows: number } | null,
  fixed?: { fixedRows?: number; fixedCols?: number }
) {
  const columns = SESSION_NUMBER_SETTINGS.grid_columns;
  const rowSettings = SESSION_NUMBER_SETTINGS.grid_rows;
  const maxCols = Math.min(columns.max, Math.max(columns.min, settings?.grid_columns || columns.default));
  const configuredRows = Math.min(rowSettings.max, Math.max(rowSettings.min, settings?.grid_rows || rowSettings.default));
  const cols = fixed?.fixedCols
    ? Math.max(columns.min, Math.min(columns.max, fixed.fixedCols))
    : Math.min(maxCols, Math.max(columns.min, Math.ceil(pledgeCount / configuredRows)));
  const rows = Math.max(1, fixed?.fixedRows ?? configuredRows);
  const perPage = cols * rows;
  return { cols, rows, perPage, pledgeCount, totalPages: Math.max(1, Math.ceil(pledgeCount / perPage)) };
}

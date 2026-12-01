/** Flat table form of any widget, used for CSV export and the charts' "View as table". */
export interface TableData {
  headers: string[];
  rows: (string | number | null)[][];
}

export interface ShareRow {
  key: string;
  label: string;
  orders: number;
  /** Paise. */
  revenue: number;
}

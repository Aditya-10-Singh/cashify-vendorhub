"use client";

import React, { useId } from "react";

export interface TableColumn<T> {
  key: string;
  label: string;
  isRowHeader?: boolean;
  render: (row: T) => React.ReactNode;
}

interface ResponsiveTableProps<T> {
  caption: string;
  columns: Array<TableColumn<T>>;
  rows: T[];
  rowKey: (row: T) => string;
  emptyTitle?: string;
  emptyDescription?: string;
}

export function ResponsiveTable<T>({
  caption,
  columns,
  rows,
  rowKey,
  emptyTitle = "No records found",
  emptyDescription = "Adjust filters or create a new record to see data here.",
}: ResponsiveTableProps<T>) {
  const captionId = useId();

  if (rows.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-gray-300 bg-white p-10 text-center">
        <p className="text-base font-semibold text-gray-900">{emptyTitle}</p>
        <p className="mt-1 text-sm text-gray-500">{emptyDescription}</p>
      </div>
    );
  }

  return (
    <div
      tabIndex={0}
      role="region"
      aria-labelledby={captionId}
      className="table-wrapper shadow-xs"
    >
      <table className="vh-table">
        <caption id={captionId} className="visually-hidden">
          {caption}
        </caption>
        <thead>
          <tr>
            {columns.map((col) => (
              <th key={col.key} scope="col">
                {col.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={rowKey(row)}>
              {columns.map((col, idx) =>
                col.isRowHeader || idx === 0 ? (
                  <th key={col.key} scope="row">
                    {col.render(row)}
                  </th>
                ) : (
                  <td key={col.key} data-label={col.label}>
                    {col.render(row)}
                  </td>
                )
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

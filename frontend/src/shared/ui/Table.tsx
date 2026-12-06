import type { ReactNode } from "react";
import { cn } from "@/shared/lib/cn";

export interface Column<T> {
  key: string;
  header: ReactNode;
  cell: (row: T) => ReactNode;
  className?: string;
  /** Не показывать подпись столбца в мобильной карточке (например, для превью и кнопок). */
  hideLabelOnMobile?: boolean;
}

interface TableProps<T> {
  columns: Column<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  caption?: string;
  className?: string;
}

/**
 * Таблица: заголовок на surface-muted, текст 13, разделители border.
 * На мобильном (< md) строки превращаются в карточки «подпись: значение» (DESIGN.md, адаптив).
 */
export function Table<T>({ columns, rows, rowKey, caption, className }: TableProps<T>) {
  return (
    <div className={className}>
      <div className="hidden overflow-hidden rounded-card border border-border bg-surface md:block">
        <table className="w-full border-collapse text-left text-sm">
          {caption && <caption className="sr-only">{caption}</caption>}
          <thead className="bg-surface-muted">
            <tr>
              {columns.map((c) => (
                <th key={c.key} scope="col" className={cn("px-4 py-3 font-semibold text-text-muted", c.className)}>
                  {c.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={rowKey(row)} className="border-t border-border">
                {columns.map((c) => (
                  <td key={c.key} className={cn("px-4 py-3 align-middle text-text", c.className)}>
                    {c.cell(row)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ul className="flex flex-col gap-3 md:hidden" aria-label={caption}>
        {rows.map((row) => (
          <li key={rowKey(row)} className="flex flex-col gap-2 rounded-card border border-border bg-surface p-4 text-sm">
            {columns.map((c) =>
              c.hideLabelOnMobile ? (
                <div key={c.key}>{c.cell(row)}</div>
              ) : (
                <div key={c.key} className="flex justify-between gap-4">
                  <span className="text-text-muted">{c.header}</span>
                  <span className="text-right text-text">{c.cell(row)}</span>
                </div>
              ),
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

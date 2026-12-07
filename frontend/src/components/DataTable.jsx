import { EmptyState } from "./Ui.jsx";

export default function DataTable({
  columns,
  rows,
  rowKey,
  emptyTitle,
  emptyMessage,
  searchTerm = "",
}) {
  const normalizedSearch = searchTerm.trim().toLocaleLowerCase();
  const visibleRows = normalizedSearch
    ? rows.filter((row) =>
        Object.values(row).some(
          (value) =>
            (typeof value === "string" || typeof value === "number") &&
            String(value).toLocaleLowerCase().includes(normalizedSearch),
        ),
      )
    : rows;

  if (!visibleRows.length) {
    return (
      <EmptyState
        title={normalizedSearch ? "No matching records" : emptyTitle}
      >
        {normalizedSearch ? "Try a different search term." : emptyMessage}
      </EmptyState>
    );
  }

  return (
    <div className="table-scroll">
      <table className="data-table">
        <thead>
          <tr>
            {columns.map((column) => (
              <th key={column.key}>{column.label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {visibleRows.map((row, index) => (
            <tr key={rowKey ? rowKey(row) : index}>
              {columns.map((column) => (
                <td key={column.key}>
                  {column.render
                    ? column.render(row)
                    : (row[column.key] ?? "—")}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

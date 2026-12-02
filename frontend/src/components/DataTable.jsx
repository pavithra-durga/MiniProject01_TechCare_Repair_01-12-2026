import { EmptyState } from "./Ui.jsx";

export default function DataTable({
  columns,
  rows,
  rowKey,
  emptyTitle,
  emptyMessage,
}) {
  if (!rows.length) {
    return <EmptyState title={emptyTitle}>{emptyMessage}</EmptyState>;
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
          {rows.map((row, index) => (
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

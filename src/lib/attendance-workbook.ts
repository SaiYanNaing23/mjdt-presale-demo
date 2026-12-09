export async function exportAttendanceWorkbook(
  filename: string,
  rows: readonly (readonly (string | number)[])[],
  sheet = 'Attendance records',
) {
  const { default: writeWorkbook } = await import('write-excel-file/browser');
  const columnWidths: number[] = [];
  const cells = rows.map((row, index) => row.map((value, column) => {
    const width = Math.min(36, String(value).length + 3);
    columnWidths[column] = Math.max(columnWidths[column] ?? 12, width);
    return index === 0 ? { value, fontWeight: 'bold' as const } : value;
  }));

  await writeWorkbook(cells, {
    sheet,
    stickyRowsCount: 1,
    columns: columnWidths.map(width => ({ width })),
  }).toFile(filename);
}

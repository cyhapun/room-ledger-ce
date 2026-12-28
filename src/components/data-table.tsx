import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";

const ALIGN = {
  left: "",
  center: "lg:text-center lg:[&>*]:mx-auto lg:[&>*]:justify-center",
  right: "lg:text-right",
};

export type Column<Row> = {
  header: string;
  align?: keyof typeof ALIGN;
  /** Nothing is shown on a phone when this gives null or false. */
  cell: (row: Row) => React.ReactNode;
};

/**
 * A table on a computer and one card per row on a phone. The first column is
 * the title of the card.
 */
export function DataTable<Row extends { id: string }>({
  rows,
  columns,
  actions,
  empty,
}: {
  rows: Row[];
  columns: Column<Row>[];
  actions?: (row: Row) => React.ReactNode;
  /** Shown when there are no rows. */
  empty: string;
}) {
  if (rows.length === 0) {
    return (
      <p className="rounded-2xl bg-card px-4 py-12 text-center font-medium text-muted-foreground shadow-panel">
        {empty}
      </p>
    );
  }
  return (
    <div className="lg:overflow-hidden lg:rounded-2xl lg:bg-card lg:shadow-panel">
      <Table className="max-lg:block">
        <TableHeader className="max-lg:hidden">
          <TableRow className="bg-muted hover:bg-muted">
            {columns.map(({ header, align = "left" }) => (
              <TableHead key={header} className={ALIGN[align]}>
                {header}
              </TableHead>
            ))}
            {actions && <TableHead className="text-center">Thao tác</TableHead>}
          </TableRow>
        </TableHeader>
        <TableBody className="max-lg:grid max-lg:gap-3 max-lg:sm:grid-cols-2">
          {rows.map((row) => (
            <TableRow
              key={row.id}
              className="border-slate-100 max-lg:flex max-lg:flex-col max-lg:rounded-2xl max-lg:border max-lg:bg-card max-lg:p-4 max-lg:shadow-panel max-lg:last:border max-lg:hover:bg-card"
            >
              {columns.map(({ header, align = "left", cell }, position) => {
                const content = cell(row);
                return (
                  <TableCell
                    key={header}
                    className={cn(
                      "max-lg:px-1 max-lg:py-1.5",
                      position === 0
                        ? "max-lg:mb-2 max-lg:border-b max-lg:border-dashed max-lg:pb-3"
                        : "max-lg:flex max-lg:items-center max-lg:justify-between max-lg:gap-4 max-lg:text-right",
                      (content === null || content === false) &&
                        "max-lg:hidden",
                      ALIGN[align],
                    )}
                  >
                    {position > 0 && (
                      <span className="font-medium text-muted-foreground lg:hidden">
                        {header}
                      </span>
                    )}
                    {content}
                  </TableCell>
                );
              })}
              {actions && (
                <TableCell className="max-lg:mt-auto max-lg:px-1 max-lg:pt-2 max-lg:pb-0">
                  <div className="flex justify-center gap-1.5 max-lg:border-t max-lg:border-dashed max-lg:pt-3">
                    {actions(row)}
                  </div>
                </TableCell>
              )}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

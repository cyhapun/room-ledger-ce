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
  center: "xl:text-center xl:[&>*]:mx-auto xl:[&>*]:justify-center",
  right: "xl:text-right",
};

/** Where a column goes in the card that a row becomes on a phone. */
const IN_CARD = {
  /** A label above the value, two beside each other. */
  half: "",
  /** The same, over the whole width. */
  full: "max-xl:col-span-2",
  /** Top right, across from the title. */
  corner: "max-xl:hidden",
  hidden: "max-xl:hidden",
};

export type Column<Row> = {
  header: string;
  align?: keyof typeof ALIGN;
  inCard?: keyof typeof IN_CARD;
  /** Left out of the card when this gives null or false. */
  cell: (row: Row) => React.ReactNode;
};

/**
 * A table on a computer and one card per row on smaller screens. The first
 * column is the title of the card.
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
  const corner = columns.find(({ inCard }) => inCard === "corner");
  return (
    <div className="xl:overflow-hidden xl:rounded-2xl xl:bg-card xl:shadow-panel max-xl:*:data-[slot=table-container]:overflow-visible">
      <Table className="max-xl:block">
        <TableHeader className="max-xl:hidden">
          <TableRow className="bg-muted hover:bg-muted">
            {columns.map(({ header, align = "left" }) => (
              <TableHead key={header} className={ALIGN[align]}>
                {header}
              </TableHead>
            ))}
            {actions && <TableHead className="text-center">Thao tác</TableHead>}
          </TableRow>
        </TableHeader>
        <TableBody className="max-xl:grid max-xl:gap-3 max-xl:sm:grid-cols-2 max-xl:lg:grid-cols-3 max-xl:[&_tr:last-child]:border">
          {rows.map((row) => (
            <TableRow
              key={row.id}
              className="border-slate-100 max-xl:grid max-xl:grid-cols-2 max-xl:gap-x-3 max-xl:gap-y-2.5 max-xl:rounded-2xl max-xl:border max-xl:bg-card max-xl:p-3.5 max-xl:shadow-panel max-xl:hover:bg-card"
            >
              {columns.map(
                (
                  { header, align = "left", inCard = "half", cell },
                  position,
                ) => {
                  const content = cell(row);
                  if (position === 0) {
                    return (
                      <TableCell
                        key={header}
                        className="max-xl:col-span-2 max-xl:flex max-xl:items-center max-xl:justify-between max-xl:gap-3 max-xl:border-b max-xl:border-dashed max-xl:p-0 max-xl:pb-3"
                      >
                        {content}
                        {corner && (
                          <div className="max-w-1/2 shrink-0 whitespace-normal xl:hidden [&>*]:justify-end">
                            {corner.cell(row)}
                          </div>
                        )}
                      </TableCell>
                    );
                  }
                  return (
                    <TableCell
                      key={header}
                      className={cn(
                        "max-xl:min-w-0 max-xl:p-0",
                        IN_CARD[inCard],
                        (content === null || content === false) &&
                          "max-xl:hidden",
                        ALIGN[align],
                      )}
                    >
                      <span className="mb-0.5 block font-medium text-muted-foreground text-xs xl:hidden">
                        {header}
                      </span>
                      {content}
                    </TableCell>
                  );
                },
              )}
              {actions && (
                <TableCell className="max-xl:col-span-2 max-xl:self-end max-xl:p-0 max-xl:pt-0.5">
                  <div className="flex justify-center gap-1.5 max-xl:has-[>:nth-child(4)]:*:flex-col max-xl:has-[>:nth-child(4)]:*:gap-0.5 max-xl:has-[>:nth-child(4)]:*:py-1.5">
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

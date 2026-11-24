import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ConfirmDelete, Empty, Pager } from "./ui-kit";

export type Entry = Tables<"expenses_and_stock">;
export type EntryType = Entry["entry_type"];

export interface Column {
  label: string;
  className?: string;
  render: (e: Entry) => ReactNode;
}

/** Paged list of expenses/stock/float/advance entries of one type within a date range. */
export function EntryTable({
  type,
  start,
  end,
  columns,
  canDelete,
  actions,
  pageSize = 50,
}: {
  type: EntryType;
  start?: string;
  end?: string;
  columns: Column[];
  canDelete: boolean;
  actions?: (e: Entry) => ReactNode;
  pageSize?: number;
}) {
  const qc = useQueryClient();
  const [page, setPage] = useState(0);
  const { data } = useQuery({
    queryKey: ["entries", type, start, end, page],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      let q = supabase
        .from("expenses_and_stock")
        .select("*", { count: "exact" })
        .eq("entry_type", type)
        .order("entry_date", { ascending: false })
        .order("created_at", { ascending: false })
        .range(page * pageSize, page * pageSize + pageSize - 1);
      if (start) q = q.gte("entry_date", start);
      if (end) q = q.lte("entry_date", end);
      const { data, error, count } = await q;
      if (error) throw error;
      return { rows: data, count: count ?? 0 };
    },
  });
  async function remove(id: string) {
    const { error } = await supabase.from("expenses_and_stock").delete().eq("id", id);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Entry deleted");
    qc.invalidateQueries({ queryKey: ["entries"] });
    qc.invalidateQueries({ queryKey: ["report"] });
  }
  return (
    <>
      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow className="text-xs">
              {columns.map((c) => (
                <TableHead key={c.label} className={c.className}>
                  {c.label}
                </TableHead>
              ))}
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {data?.rows.map((e) => (
              <TableRow key={e.id} className="text-sm">
                {columns.map((c) => (
                  <TableCell key={c.label} className={c.className}>
                    {c.render(e)}
                  </TableCell>
                ))}
                <TableCell className="whitespace-nowrap text-right">
                  {actions?.(e)}
                  {canDelete && <ConfirmDelete what="this entry" onConfirm={() => remove(e.id)} />}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        {data && data.rows.length === 0 && <Empty>No entries for this period.</Empty>}
      </div>
      <div className="px-4 pb-3">
        <Pager page={page} pageSize={pageSize} total={data?.count ?? 0} onPage={setPage} />
      </div>
    </>
  );
}

export async function insertEntry(
  row: Partial<Entry> & { entry_type: EntryType; item_or_desc: string },
) {
  const { error } = await supabase.from("expenses_and_stock").insert(row);
  if (error) {
    toast.error(error.message);
    return false;
  }
  return true;
}

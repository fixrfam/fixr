import { useTranslation } from "@fixr/i18n/react";
import { permissions } from "@fixr/permissions";
import { type ColumnDef, createColumnHelper } from "@tanstack/react-table";
import { useMemo } from "react";
import { DataTableColumnHeader } from "@/components/ui/data-table-column-header";
import { StockHistoryDialog } from "../../inventory/stock-history-dialog";
import { AdjustStockDialog } from "../forms/adjust-stock-dialog";
import { useCatalogAbility } from "../store";
import {
	EditCell,
	NameCell,
	PriceCell,
	QuantityCell,
	SkuCell,
	StockCell,
	SupplierCell,
	TextCell,
} from "./cells";
import type { PartTableRow } from "./data";

const partColumnHelper = createColumnHelper<PartTableRow>();

/**
 * `catalog` is the parts page (prices, edit). `stock` is the inventory page:
 * quantities only, with the stock history instead of editing.
 */
export type PartsTableVariant = "catalog" | "stock";

/** Columns the inventory page leaves out: it's about quantities, not prices. */
const PRICE_COLUMNS = new Set(["costPrice", "salePrice"]);

export function usePartColumns(
	subdomain: string,
	variant: PartsTableVariant = "catalog"
): ColumnDef<PartTableRow>[] {
	const { t } = useTranslation();
	const ability = useCatalogAbility();
	const stockView = variant === "stock";
	const canEdit = !stockView && ability.can(permissions.parts.update);
	const canAdjust = ability.can(permissions.inventory.adjust);
	const canReadHistory = stockView && ability.can(permissions.inventory.read);

	return useMemo(() => {
		const columns = [
			partColumnHelper.accessor("sku", {
				header: ({ column }) => (
					<DataTableColumnHeader
						column={column}
						label={t("parts.table.headers.sku")}
					/>
				),
				cell: ({ getValue }) => <SkuCell sku={getValue()} />,
				meta: { label: t("parts.table.headers.sku") },
			}),
			partColumnHelper.accessor("name", {
				header: ({ column }) => (
					<DataTableColumnHeader
						column={column}
						label={t("parts.table.headers.name")}
					/>
				),
				cell: ({ getValue }) => <NameCell name={getValue()} />,
				meta: { label: t("parts.table.headers.name") },
			}),
			partColumnHelper.accessor("category", {
				header: ({ column }) => (
					<DataTableColumnHeader
						column={column}
						label={t("parts.table.headers.category")}
					/>
				),
				cell: ({ getValue }) => <TextCell value={getValue()} />,
				meta: { label: t("parts.table.headers.category") },
			}),
			partColumnHelper.accessor("costPrice", {
				header: ({ column }) => (
					<DataTableColumnHeader
						column={column}
						label={t("parts.table.headers.costPrice")}
					/>
				),
				cell: ({ getValue }) => <PriceCell value={getValue()} />,
				meta: { label: t("parts.table.headers.costPrice") },
			}),
			partColumnHelper.accessor("salePrice", {
				header: ({ column }) => (
					<DataTableColumnHeader
						column={column}
						label={t("parts.table.headers.salePrice")}
					/>
				),
				cell: ({ getValue }) => <PriceCell value={getValue()} />,
				meta: { label: t("parts.table.headers.salePrice") },
			}),
			partColumnHelper.accessor("stock", {
				header: ({ column }) => (
					<DataTableColumnHeader
						column={column}
						label={t("parts.table.headers.stock")}
					/>
				),
				cell: ({ row }) => (
					<StockCell
						status={row.original.stockStatus}
						stock={row.original.stock}
					/>
				),
				meta: { label: t("parts.table.headers.stock") },
			}),
			partColumnHelper.accessor("minStock", {
				header: ({ column }) => (
					<DataTableColumnHeader
						column={column}
						label={t("parts.table.headers.minStock")}
					/>
				),
				cell: ({ getValue }) => <QuantityCell value={getValue()} />,
				meta: { label: t("parts.table.headers.minStock") },
			}),
			partColumnHelper.accessor("supplierId", {
				id: "supplier",
				header: ({ column }) => (
					<DataTableColumnHeader
						column={column}
						label={t("parts.table.headers.supplier")}
					/>
				),
				// The API embeds the supplier's name, readable even without `suppliers:read`.
				cell: ({ row }) => <SupplierCell name={row.original.supplier?.name} />,
				meta: { label: t("parts.table.headers.supplier") },
			}),
			// Shown only to roles with at least one of the row actions.
			...(canEdit || canAdjust || canReadHistory
				? [
						partColumnHelper.display({
							id: "actions",
							header: ({ column }) => (
								<DataTableColumnHeader
									className="px-0.5"
									column={column}
									label={t("parts.table.headers.actions")}
								/>
							),
							cell: ({ row }) => (
								<div className="flex items-center gap-2">
									{canAdjust && <AdjustStockDialog part={row.original} />}
									{canReadHistory && <StockHistoryDialog part={row.original} />}
									{canEdit && (
										<EditCell
											href={`/parts/${row.original.id}/edit`}
											label={t("parts.table.editLabel", {
												name: row.original.name,
											})}
											subdomain={subdomain}
										/>
									)}
								</div>
							),
							enableSorting: false,
							enableHiding: false,
						}),
					]
				: []),
		] as ColumnDef<PartTableRow>[];

		return stockView
			? columns.filter(
					(column) =>
						!PRICE_COLUMNS.has(
							(column as { accessorKey?: string }).accessorKey ?? ""
						)
				)
			: columns;
	}, [subdomain, t, canEdit, canAdjust, canReadHistory, stockView]);
}

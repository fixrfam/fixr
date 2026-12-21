"use client";

import { i18nMessage } from "@fixr/i18n";
import { useTranslation } from "@fixr/i18n/react";
import {
	createPurchaseOrderSchema,
	purchaseOrderItemSchema,
} from "@fixr/schemas/purchase-orders";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "@pheralb/toast";
import { Check, ChevronsUpDown, Loader2, Save, X } from "lucide-react";
import { useState } from "react";
import { useFieldArray, useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { useApiErrorToast } from "@/components/dashboard/parts/forms/api-feedback";
import { numberInputProps } from "@/components/dashboard/parts/forms/number-input";
import {
	PICKER_PAGE_SIZE,
	usePartSearch,
	useSuppliersPage,
} from "@/components/dashboard/parts/store";
import { Button } from "@/components/ui/button";
import {
	Command,
	CommandEmpty,
	CommandGroup,
	CommandInput,
	CommandItem,
	CommandList,
} from "@/components/ui/command";
import {
	Form,
	FormControl,
	FormField,
	FormItem,
	FormLabel,
	FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import {
	Popover,
	PopoverContent,
	PopoverTrigger,
} from "@/components/ui/popover";
import { Textarea } from "@/components/ui/textarea";
import { useDebouncedCallback } from "@/hooks/use-debounced-callback";
import {
	type PurchaseOrderDetail,
	purchaseOrdersApi,
} from "@/lib/services/purchase-orders";
import { cn } from "@/lib/utils";
import { usePurchaseOrderMutation } from "./store";

/** The API's schema, accepting the `null` an emptied number input holds. */
const formSchema = createPurchaseOrderSchema.extend({
	supplierId: z
		.string()
		.min(1, i18nMessage("validation.purchaseOrder.supplierRequired")),
	items: z
		.array(
			purchaseOrderItemSchema.extend({
				unitCost: purchaseOrderItemSchema.shape.unitCost.nullable(),
			})
		)
		.min(1, i18nMessage("validation.purchaseOrder.itemsRequired")),
});
type Values = z.infer<typeof formSchema>;

interface Option {
	id: string;
	name: string;
	hint?: string;
}

/** A searchable list in a popover; the API does the searching. */
function Picker({
	label,
	options,
	selected,
	loading,
	onSearch,
	onSelect,
	closeOnSelect = false,
}: {
	label: string;
	options: Option[];
	selected: string[];
	loading: boolean;
	onSearch: (search: string) => void;
	onSelect: (id: string) => void;
	closeOnSelect?: boolean;
}) {
	const { t } = useTranslation();
	const [open, setOpen] = useState(false);

	return (
		<Popover onOpenChange={setOpen} open={open}>
			<PopoverTrigger asChild>
				<Button
					className="w-full justify-between font-normal"
					role="combobox"
					type="button"
					variant="outline"
				>
					{label}
					<ChevronsUpDown className="size-4 opacity-50" />
				</Button>
			</PopoverTrigger>
			<PopoverContent
				align="start"
				className="w-(--radix-popover-trigger-width) p-0"
			>
				<Command shouldFilter={false}>
					<CommandInput
						onValueChange={onSearch}
						placeholder={t("purchaseOrders.form.search")}
					/>
					<CommandList>
						<CommandEmpty>
							{loading
								? t("dataTable.filters.loading")
								: t("purchaseOrders.form.noResults")}
						</CommandEmpty>
						<CommandGroup>
							{options.map((option) => (
								<CommandItem
									key={option.id}
									onSelect={() => {
										onSelect(option.id);
										if (closeOnSelect) {
											setOpen(false);
										}
									}}
									value={option.id}
								>
									<Check
										className={cn(
											"size-4",
											selected.includes(option.id) ? "opacity-100" : "opacity-0"
										)}
									/>
									<span className="flex-1 truncate">{option.name}</span>
									{option.hint && (
										<span className="truncate text-muted-foreground text-xs">
											{option.hint}
										</span>
									)}
								</CommandItem>
							))}
						</CommandGroup>
					</CommandList>
				</Command>
			</PopoverContent>
		</Popover>
	);
}

/** Creates a draft, or edits the lines and notes of one. */
export function PurchaseOrderForm({
	order,
	onSuccess,
}: {
	/** The draft being edited. Its supplier can't change. */
	order?: PurchaseOrderDetail;
	onSuccess: (id: string) => void;
}) {
	const { t, format } = useTranslation();
	const toastError = useApiErrorToast();
	// Lines of deleted parts can't be saved again, so they are left out.
	const editable = order?.items.filter((item) => item.partId !== null) ?? [];
	const [names, setNames] = useState<Record<string, string>>(() =>
		Object.fromEntries(editable.map((item) => [item.partId, item.name]))
	);
	const [supplierName, setSupplierName] = useState(order?.supplier.name);

	const [supplierSearch, setSupplierSearch] = useState("");
	const onSupplierSearch = useDebouncedCallback(setSupplierSearch, 250);
	const suppliers = useSuppliersPage(
		{
			page: 1,
			perPage: PICKER_PAGE_SIZE,
			query: supplierSearch,
			sort: "name",
		},
		{ enabled: !order }
	);
	const [partSearch, setPartSearch] = useState("");
	const onPartSearch = useDebouncedCallback(setPartSearch, 250);
	const partPicker = usePartSearch(partSearch);

	const form = useForm<Values>({
		resolver: zodResolver(formSchema),
		defaultValues: {
			supplierId: order?.supplier.id ?? "",
			notes: order?.notes ?? "",
			items: editable.map((item) => ({
				partId: item.partId as string,
				quantity: item.quantity,
				unitCost: item.unitCost,
			})),
		},
	});
	const lines = useFieldArray({ control: form.control, name: "items" });
	const values = useWatch({ control: form.control, name: "items" });
	const total = values.reduce(
		(sum, line) => sum + (line.quantity || 0) * (line.unitCost || 0),
		0
	);

	const save = usePurchaseOrderMutation(
		async (subdomain, { supplierId, notes, items }: Values) => {
			const body = {
				notes,
				items: items.map(({ unitCost, ...item }) => ({
					...item,
					unitCost: unitCost ?? undefined,
				})),
			};
			if (order) {
				await purchaseOrdersApi.update(subdomain, order.id, body);
				return order.id;
			}
			const created = await purchaseOrdersApi.create(subdomain, {
				supplierId,
				...body,
			});
			return created.id;
		}
	);

	async function onSubmit(submitted: Values) {
		try {
			const id = await save.mutateAsync(submitted);
			toast.success({
				text: order
					? t("purchaseOrders.form.updated")
					: t("purchaseOrders.form.created"),
			});
			onSuccess(id);
		} catch (error) {
			toastError(error);
		}
	}

	function togglePart(partId: string) {
		const index = values.findIndex((line) => line.partId === partId);
		if (index >= 0) {
			lines.remove(index);
			return;
		}
		const part = partPicker.parts.find((one) => one.id === partId);
		if (part) {
			setNames((current) => ({ ...current, [part.id]: part.name }));
			lines.append({ partId, quantity: 1, unitCost: part.costPrice });
		}
	}

	return (
		<Form {...form}>
			<form
				className="max-w-2xl space-y-4"
				onSubmit={form.handleSubmit(onSubmit)}
			>
				<FormField
					control={form.control}
					name="supplierId"
					render={({ field }) => (
						<FormItem>
							<FormLabel>{t("purchaseOrders.form.supplierLabel")}</FormLabel>
							{order ? (
								<p className="text-sm">{supplierName}</p>
							) : (
								<Picker
									closeOnSelect
									label={
										supplierName ?? t("purchaseOrders.form.supplierPlaceholder")
									}
									loading={suppliers.isFetching}
									onSearch={onSupplierSearch}
									onSelect={(id) => {
										field.onChange(id);
										setSupplierName(
											suppliers.data?.records.find((one) => one.id === id)?.name
										);
									}}
									options={suppliers.data?.records ?? []}
									selected={[field.value]}
								/>
							)}
							<FormMessage />
						</FormItem>
					)}
				/>
				<FormField
					control={form.control}
					name="items"
					render={() => (
						<FormItem>
							<FormLabel>{t("purchaseOrders.form.partsLabel")}</FormLabel>
							<Picker
								label={t("purchaseOrders.form.addPart")}
								loading={partPicker.loading}
								onSearch={onPartSearch}
								onSelect={togglePart}
								options={partPicker.parts.map((part) => ({
									id: part.id,
									name: part.name,
									hint: [part.sku, part.supplier?.name]
										.filter(Boolean)
										.join(" · "),
								}))}
								selected={values.map((line) => line.partId)}
							/>
							<FormMessage />
						</FormItem>
					)}
				/>
				{lines.fields.length > 0 && (
					<ul className="space-y-2">
						{lines.fields.map((line, index) => {
							const name = names[line.partId] ?? line.partId;
							return (
								<li
									className="grid grid-cols-[minmax(0,1fr)_5.5rem_7.5rem_auto] items-start gap-2 rounded-md border p-2"
									key={line.id}
								>
									<p className="wrap-break-words self-center text-sm">{name}</p>
									<FormField
										control={form.control}
										name={`items.${index}.quantity`}
										render={({ field }) => (
											<FormItem>
												<FormControl>
													<Input
														aria-label={t("purchaseOrders.form.quantityOf", {
															name,
														})}
														min={1}
														step="1"
														{...numberInputProps(field)}
													/>
												</FormControl>
												<FormMessage />
											</FormItem>
										)}
									/>
									<FormField
										control={form.control}
										name={`items.${index}.unitCost`}
										render={({ field }) => (
											<FormItem>
												<FormControl>
													<Input
														aria-label={t("purchaseOrders.form.unitCostOf", {
															name,
														})}
														min={0}
														step="0.01"
														{...numberInputProps(field)}
													/>
												</FormControl>
												<FormMessage />
											</FormItem>
										)}
									/>
									<Button
										aria-label={t("purchaseOrders.form.removePart", { name })}
										onClick={() => lines.remove(index)}
										size="icon"
										type="button"
										variant="ghost"
									>
										<X className="size-4" />
									</Button>
								</li>
							);
						})}
					</ul>
				)}
				<p className="text-right font-semibold text-sm tabular-nums">
					{t("purchaseOrders.form.total", { total: format.currency(total) })}
				</p>
				<FormField
					control={form.control}
					name="notes"
					render={({ field }) => (
						<FormItem>
							<FormLabel>{t("purchaseOrders.form.notesLabel")}</FormLabel>
							<FormControl>
								<Textarea
									placeholder={t("purchaseOrders.form.notesPlaceholder")}
									{...field}
									value={field.value ?? ""}
								/>
							</FormControl>
							<FormMessage />
						</FormItem>
					)}
				/>
				<Button className="w-full" disabled={save.isPending} type="submit">
					{t("purchaseOrders.form.save")}{" "}
					{save.isPending ? <Loader2 className="animate-spin" /> : <Save />}
				</Button>
			</form>
		</Form>
	);
}

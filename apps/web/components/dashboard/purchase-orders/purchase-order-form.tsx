"use client";

import { useTranslation } from "@fixr/i18n/react";
import { createPurchaseOrderSchema } from "@fixr/schemas/purchase-orders";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "@pheralb/toast";
import { Check, ChevronsUpDown, Loader2, Save, X } from "lucide-react";
import { useId, useState } from "react";
import { useFieldArray, useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { useApiErrorToast } from "@/components/dashboard/parts/forms/api-feedback";
import { numberInputProps } from "@/components/dashboard/parts/forms/number-input";
import {
	usePartSearch,
	usePartsByIds,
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
import type { PartRow } from "@/lib/services/inventory";
import {
	type PurchaseOrderDetail,
	purchaseOrdersApi,
} from "@/lib/services/purchase-orders";
import { cn } from "@/lib/utils";
import { usePurchaseOrderMutation } from "./store";

/** The supplier comes from the chosen parts, so it has no field of its own. */
const formSchema = createPurchaseOrderSchema.extend({ supplierId: z.string() });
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
}: {
	label: string;
	options: Option[];
	selected: string[];
	loading: boolean;
	onSearch: (search: string) => void;
	onSelect: (id: string) => void;
}) {
	const { t } = useTranslation();
	return (
		<Popover>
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
									onSelect={() => onSelect(option.id)}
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
	initialPart,
	onSuccess,
	className,
}: {
	/** Starts a new order with this part already on it. */
	initialPart?: PartRow;
	/** The draft being edited. Its supplier can't change. */
	order?: PurchaseOrderDetail;
	onSuccess: (id: string) => void;
	className?: string;
}) {
	const { t, format } = useTranslation();
	const toastError = useApiErrorToast();
	const fieldId = useId();
	// Lines of deleted parts can't be saved again, so they are left out.
	const editable = order?.items.filter((item) => item.partId !== null) ?? [];
	const [names, setNames] = useState<Record<string, string>>(() =>
		Object.fromEntries([
			...editable.map((item) => [item.partId, item.name]),
			...(initialPart ? [[initialPart.id, initialPart.name]] : []),
		])
	);
	const [supplier, setSupplier] = useState(
		order?.supplier.name ?? initialPart?.supplier?.name
	);

	const form = useForm<Values>({
		resolver: zodResolver(formSchema),
		defaultValues: {
			supplierId: order?.supplier.id ?? initialPart?.supplierId ?? "",
			notes: order?.notes ?? "",
			items: initialPart
				? [{ partId: initialPart.id, quantity: 1 }]
				: editable.map((item) => ({
						partId: item.partId as string,
						quantity: item.quantity,
					})),
		},
	});
	const lines = useFieldArray({ control: form.control, name: "items" });
	const values = useWatch({ control: form.control, name: "items" });
	const supplierId = useWatch({ control: form.control, name: "supplierId" });

	const [search, setSearch] = useState("");
	const onSearch = useDebouncedCallback(setSearch, 250);
	// Once a part is chosen, only its supplier's parts can join the order.
	const partPicker = usePartSearch(search, supplierId || undefined);
	// Costs come from the parts: the API copies the current one into the order.
	const { parts: chosen } = usePartsByIds(values.map((line) => line.partId));
	const costs = new Map(chosen.map((part) => [part.id, part.costPrice]));
	const total = values.reduce(
		(sum, line) => sum + (line.quantity || 0) * (costs.get(line.partId) ?? 0),
		0
	);

	const save = usePurchaseOrderMutation(
		async (subdomain, { supplierId: id, notes, items }: Values) => {
			if (order) {
				await purchaseOrdersApi.update(subdomain, order.id, { notes, items });
				return order.id;
			}
			const created = await purchaseOrdersApi.create(subdomain, {
				supplierId: id,
				notes,
				items,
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

	function removeLine(index: number) {
		lines.remove(index);
		// A new order with no parts has no supplier yet.
		if (!order && lines.fields.length === 1) {
			form.setValue("supplierId", "");
			setSupplier(undefined);
		}
	}

	function togglePart(partId: string) {
		const index = values.findIndex((line) => line.partId === partId);
		if (index >= 0) {
			removeLine(index);
			return;
		}
		const part = partPicker.parts.find((one) => one.id === partId);
		if (part) {
			partPicker.remember(part);
			setNames((current) => ({ ...current, [part.id]: part.name }));
			if (!supplierId) {
				form.setValue("supplierId", part.supplierId);
				setSupplier(part.supplier?.name);
			}
			lines.append({ partId, quantity: 1 });
		}
	}

	return (
		<Form {...form}>
			<form
				className={cn("space-y-4", className)}
				onSubmit={form.handleSubmit(onSubmit)}
			>
				<FormField
					control={form.control}
					name="items"
					render={() => (
						<FormItem>
							<FormLabel>{t("purchaseOrders.form.partsLabel")}</FormLabel>
							<Picker
								label={t("purchaseOrders.form.addPart")}
								loading={partPicker.loading}
								onSearch={onSearch}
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
							<p className="text-2xs text-muted-foreground">
								{supplier
									? t("purchaseOrders.form.supplier", { name: supplier })
									: t("purchaseOrders.form.supplierHint")}
							</p>
							<FormMessage />
						</FormItem>
					)}
				/>
				{lines.fields.length > 0 && (
					<ul className="space-y-2">
						{lines.fields.map((line, index) => {
							const name = names[line.partId] ?? line.partId;
							const cost = costs.get(line.partId);
							const quantity = values[index]?.quantity || 0;
							const quantityId = `${fieldId}-${line.partId}`;
							return (
								<li className="space-y-2 rounded-md border p-3" key={line.id}>
									<div className="flex items-start justify-between gap-2">
										<p className="wrap-break-words min-w-0 font-medium text-sm">
											{name}
										</p>
										<Button
											aria-label={t("purchaseOrders.form.removePart", { name })}
											className="size-6"
											onClick={() => removeLine(index)}
											size="icon"
											type="button"
											variant="ghost"
										>
											<X className="size-4" />
										</Button>
									</div>
									<div className="grid grid-cols-3 gap-3 text-2xs">
										<FormField
											control={form.control}
											name={`items.${index}.quantity`}
											render={({ field }) => (
												<FormItem>
													<label
														className="text-muted-foreground"
														htmlFor={quantityId}
													>
														{t("purchaseOrders.form.quantity")}
													</label>
													<Input
														id={quantityId}
														min={1}
														step="1"
														{...numberInputProps(field)}
													/>
													<FormMessage />
												</FormItem>
											)}
										/>
										<dl>
											<dt className="text-muted-foreground">
												{t("purchaseOrders.form.unitCost")}
											</dt>
											<dd className="py-2 tabular-nums">
												{cost === undefined ? "—" : format.currency(cost)}
											</dd>
										</dl>
										<dl className="text-right">
											<dt className="text-muted-foreground">
												{t("purchaseOrders.form.subtotal")}
											</dt>
											<dd className="py-2 tabular-nums">
												{cost === undefined
													? "—"
													: format.currency(quantity * cost)}
											</dd>
										</dl>
									</div>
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

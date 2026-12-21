export const purchaseOrders = {
	pdf: {
		title: "Purchase order",
		number: "Order number",
		issuedAt: "Issue date",
		buyer: "Buyer",
		supplier: "Supplier",
		headers: {
			sku: "SKU",
			item: "Part",
			quantity: "Qty",
			unitCost: "Unit cost",
			total: "Total",
		},
		notes: "Notes",
		total: "Total",
		cnpj: "CNPJ {{cnpj}}",
		fileName: "purchase-order-{{number}}.pdf",
	},
} as const;

import type { Translated } from "../../types";
import type { purchaseOrders as source } from "../en/purchase-orders";

export const purchaseOrders: Translated<typeof source> = {
	pdf: {
		title: "Pedido de compra",
		number: "Número do pedido",
		issuedAt: "Data de emissão",
		buyer: "Comprador",
		supplier: "Fornecedor",
		headers: {
			sku: "SKU",
			item: "Peça",
			quantity: "Qtd",
			unitCost: "Custo unit.",
			total: "Total",
		},
		notes: "Observações",
		total: "Total",
		cnpj: "CNPJ {{cnpj}}",
		fileName: "pedido-de-compra-{{number}}.pdf",
	},
};

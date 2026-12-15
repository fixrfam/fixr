import type { Translated } from "../../types";
import type { inventory as en } from "../en/inventory";

export const inventory: Translated<typeof en> = {
	page: {
		title: "Estoque",
		description: "Quantas unidades de cada peça você tem, e cada mudança nelas",
	},
	summary: {
		label: "Resumo do estoque",
		totalValue: "Valor em estoque",
		lowStock: "Abaixo do mínimo",
		outOfStock: "Zeradas",
		movements: "Unidades movimentadas",
		comparedTo: "vs 30 dias atrás",
		noChange: "Sem mudança em 30 dias",
		valueEstimate:
			"Estimado pelos preços de custo de hoje: custos antigos não são registrados.",
		mostUrgent: "Mais urgente: {{name}} ({{stock}}/{{min}})",
		ordersWaiting_one: "{{count}} OS aguardando peça",
		ordersWaiting_other: "{{count}} OS aguardando peça",
		entries_one: "{{count}} entrada",
		entries_other: "{{count}} entradas",
		exits_one: "{{count}} saída",
		exits_other: "{{count}} saídas",
	},
	history: {
		trigger: "Histórico",
		triggerLabel: "Histórico de estoque de {{name}}",
		title: "Histórico de estoque",
		description:
			"Cada mudança no estoque de {{name}}, das mais recentes para as mais antigas.",
		empty:
			"Nenhuma movimentação ainda. As mudanças no estoque desta peça aparecem aqui.",
		loadMore: "Carregar mais",
		balance: "Estoque: {{count}}",
		system: "Automático",
		serviceOrder: "OS #{{number}}",
		purchaseOrder: "Pedido de compra #{{number}}",
	},
	movementTypes: {
		manual_entry: "Entrada",
		manual_exit: "Saída",
		correction: "Correção de contagem",
		service_order: "Usada em OS",
		purchase_order: "Recebida do fornecedor",
	},
};

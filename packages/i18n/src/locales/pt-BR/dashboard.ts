import type { Translated } from "../../types";
import type { dashboard as source } from "../en/dashboard";

export const dashboard: Translated<typeof source> = {
	metadata: {
		title: "Fixr - Painel",
	},
	sidebar: {
		myCompany: "Minha empresa",
		quickAccess: "Acesso rápido",
		sections: {
			system: "Sistema",
			modules: "Módulos",
			company: "Empresa",
		},
	},
	nav: {
		home: "Início",
		notifications: "Notificações",
		logs: "Registros",
		settings: "Configurações",
		profile: "Perfil",
		company: "Empresa",
		security: "Segurança",
		apiKeys: "Chaves de API",
		roles: "Cargos e permissões",
		serviceOrders: "Ordens de Serviço",
		estimates: "Orçamentos",
		suppliers: "Fornecedores",
		parts: "Peças",
		services: "Serviços",
		inventory: "Estoque",
		stock: "Visão geral",
		purchaseOrders: "Pedidos de compra",
		support: "Suporte",
		customers: "Clientes",
		devices: "Aparelhos",
		models: "Modelos",
		customerDevices: "Aparelhos de clientes",
		employees: "Funcionários",
		allServiceOrders: "Todas",
		myDepartment: "Meus setores",
		myServiceOrders: "Minhas",
		departments: "Setores",
	},
	account: {
		manage: "Gerenciar",
		title: "Perfil",
		description: "Gerencie as configurações da sua conta.",
	},
	home: {
		title: "Início",
		description: "Bem vindo ao seu painel de controle!",
	},
	notFound: {
		title: "Em breve por aqui!",
		description: "Essa funcionalidade ainda está em construção.",
		hint: "Estamos trabalhando para lançar novidades o quanto antes. Obrigado pela paciência!",
	},
} as const;

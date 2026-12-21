import type { Translated } from "../../types";
import type { messages as source } from "../en/messages";

export const messages: Translated<typeof source> = {
	fallback: {
		success: {
			title: "Sucesso!",
			description: "Sua solicitação foi concluída com sucesso.",
		},
		error: {
			title: "Ops! Algo deu errado.",
			description:
				"Não foi possível processar sua solicitação. Verifique os dados e tente novamente.",
		},
	},
	codes: {
		send_purchase_order_success: {
			title: "Pedido de compra enviado",
			description: "O fornecedor recebeu um email.",
		},
		create_purchase_order_success: {
			title: "Pedido de compra criado",
			description: "Ele foi salvo como rascunho.",
		},
		patch_purchase_order_success: {
			title: "Pedido de compra atualizado",
			description: "O rascunho foi salvo.",
		},
		cancel_purchase_order_success: {
			title: "Pedido de compra cancelado",
			description: "Ele não será recebido.",
		},
		receive_purchase_order_success: {
			title: "Peças recebidas",
			description: "O estoque foi atualizado.",
		},
		purchase_order_item_not_found: {
			title: "Item não encontrado",
			description: "Este item não faz parte do pedido.",
		},
		purchase_order_receipt_exceeds_ordered: {
			title: "Unidades demais",
			description: "É mais do que ainda falta chegar.",
		},
		purchase_order_item_part_deleted: {
			title: "Peça apagada",
			description:
				"A peça deste item foi apagada, então não pode entrar no estoque.",
		},
		purchase_order_not_found: {
			title: "Pedido de compra não encontrado",
			description: "Este pedido não existe ou foi removido.",
		},
		purchase_order_part_other_supplier: {
			title: "Peça de outro fornecedor",
			description: "Um pedido só pode ter peças do próprio fornecedor.",
		},
		purchase_order_not_draft: {
			title: "O pedido não pode ser editado",
			description: "Só um rascunho pode ser alterado.",
		},
		purchase_order_invalid_transition: {
			title: "Não é possível agora",
			description: "A situação atual do pedido não permite isso.",
		},
		create_estimate_success: {
			title: "Orçamento gerado",
			description: "Ele foi salvo como rascunho. Abra o PDF para conferir.",
		},
		update_estimate_status_success: {
			title: "Orçamento atualizado",
			description: "O status foi alterado.",
		},
		delete_estimate_success: {
			title: "Orçamento excluído",
			description: "O rascunho foi removido.",
		},
		estimate_service_order_empty: {
			title: "Nada para orçar",
			description: "Adicione peças ou serviços à ordem de serviço primeiro.",
		},
		estimate_service_order_not_found: {
			title: "Ordem de serviço não encontrada",
			description: "Esta ordem de serviço não existe na sua empresa.",
		},
		estimate_not_editable: {
			title: "Orçamento bloqueado",
			description: "Só rascunhos podem ser alterados ou excluídos.",
		},
		estimate_invalid_transition: {
			title: "Status não permitido",
			description: "O orçamento não pode ir para este status agora.",
		},
		send_estimate_success: {
			title: "Orçamento enviado",
			description:
				"O cliente vai receber um email com o PDF e o link de aprovação.",
		},
		estimate_no_recipient: {
			title: "Sem email para envio",
			description:
				"O cliente não tem email. Informe um para enviar o orçamento.",
		},
		estimate_expired: {
			title: "Orçamento vencido",
			description:
				"A validade já passou. Volte para rascunho e atualize a data.",
		},
		estimate_link_invalid: {
			title: "Link indisponível",
			description:
				"Este link de orçamento é inválido ou foi substituído por um mais novo.",
		},
		estimate_already_answered: {
			title: "Orçamento já respondido",
			description: "Este orçamento já foi aprovado ou recusado.",
		},
		approve_estimate_success: {
			title: "Orçamento aprovado",
			description: "Obrigado! A assistência foi avisada.",
		},
		reject_estimate_success: {
			title: "Orçamento recusado",
			description: "Obrigado pela resposta. A assistência foi avisada.",
		},
		portal_link_invalid: {
			title: "Link indisponível",
			description: "Este link é inválido ou foi substituído. Peça um novo.",
		},
		portal_unauthorized: {
			title: "Sessão encerrada",
			description: "Abra de novo o link do seu email.",
		},
		portal_access_requested: {
			title: "Confira seu email",
			description: "Se o email estiver cadastrado, um link está a caminho.",
		},
		send_portal_access_success: {
			title: "Acesso enviado",
			description: "O cliente vai receber um email com o link do portal.",
		},
		portal_customer_no_email: {
			title: "Sem email",
			description:
				"Cadastre o email do cliente antes de enviar o acesso ao portal.",
		},
		estimate_not_found: {
			title: "Orçamento não encontrado",
			description: "Este orçamento não existe ou foi removido.",
		},
		customer_not_found: {
			title: "Cliente não encontrado",
			description: "Este cliente não existe ou foi removido.",
		},
		customer_cpf_conflict: {
			title: "CPF já cadastrado",
			description: "Outro cliente da loja já tem este CPF.",
		},
		customer_phone_invalid: {
			title: "Telefone inválido",
			description: "O telefone deve ter 10 ou 11 dígitos.",
		},
		device_not_found: {
			title: "Aparelho não encontrado",
			description: "Este aparelho não existe ou foi removido.",
		},
		device_customer_not_found: {
			title: "Cliente não encontrado",
			description: "Escolha um dos clientes da loja.",
		},
		device_model_not_found: {
			title: "Modelo não encontrado",
			description: "Escolha um modelo do catálogo.",
		},
		service_order_device_not_found: {
			title: "Aparelho não encontrado",
			description: "Escolha um dos aparelhos do cliente.",
		},
		service_order_catalog_item_not_found: {
			title: "Item não encontrado",
			description: "Esta peça ou serviço não está mais no catálogo.",
		},
		service_order_item_not_found: {
			title: "Item não encontrado",
			description: "Este item já foi removido da ordem.",
		},
		service_order_not_found: {
			title: "Ordem de serviço não encontrada",
			description: "Esta ordem de serviço não existe ou foi removida.",
		},
		part_stock_insufficient: {
			title: "Estoque insuficiente",
			description: "O ajuste deixaria o estoque abaixo de zero.",
		},
		part_has_stock_movements: {
			title: "Peça com histórico de estoque",
			description:
				"Esta peça já tem movimentações de estoque e não pode ser apagada.",
		},
		stock_correction_unchanged: {
			title: "Nada para corrigir",
			description: "O estoque contado é igual ao estoque atual.",
		},
		service_order_not_approved: {
			title: "OS ainda não aprovada",
			description:
				"As peças de uma OS só saem do estoque depois que ela é aprovada.",
		},
		part_sku_conflict: {
			title: "SKU já cadastrado",
			description: "Outra peça da sua empresa já usa este SKU.",
		},
		part_supplier_not_found: {
			title: "Fornecedor não encontrado",
			description: "Escolha um fornecedor cadastrado na sua empresa.",
		},
		part_sale_price_below_cost: {
			title: "Preço de venda abaixo do custo",
			description: "O preço de venda deve ser pelo menos o preço de custo.",
		},
		part_not_found: {
			title: "Peça não encontrada",
			description: "Esta peça não existe ou foi removida.",
		},
		service_part_not_found: {
			title: "Peça não encontrada",
			description: "Uma das peças selecionadas não existe mais.",
		},
		service_not_found: {
			title: "Serviço não encontrado",
			description: "Este serviço não existe ou foi removido.",
		},
		supplier_cnpj_conflict: {
			title: "CNPJ já cadastrado",
			description: "Sua empresa já tem um fornecedor com este CNPJ.",
		},
		supplier_in_use: {
			title: "Fornecedor em uso",
			description: "Ele ainda tem peças ou pedidos de compra ligados.",
		},
		service_order_department_not_found: {
			title: "Setor não encontrado",
			description: "Escolha um dos setores da empresa.",
		},
		service_order_assignee_not_found: {
			title: "Funcionário não encontrado",
			description: "Escolha um dos funcionários da empresa.",
		},
		department_not_found: {
			title: "Setor não encontrado",
			description: "Este setor não existe ou foi removido.",
		},
		department_name_conflict: {
			title: "Setor já existe",
			description: "Sua empresa já tem um setor com esse nome.",
		},
		department_employee_not_found: {
			title: "Funcionário não encontrado",
			description: "Este funcionário não faz parte da sua empresa.",
		},
		department_stage_owner_invalid: {
			title: "Responsável inválido",
			description:
				"Uma etapa aponta para um setor que não existe mais, ou para um funcionário que não está nele.",
		},
		department_leader_not_member: {
			title: "Fora do setor",
			description: "O líder precisa ser um dos funcionários do setor.",
		},
		service_order_assignee_not_in_department: {
			title: "Fora do setor",
			description:
				"Este funcionário não está no setor. Escolha um dos setores dele.",
		},
		supplier_not_found: {
			title: "Fornecedor não encontrado",
			description: "Este fornecedor não existe ou foi removido.",
		},
		update_company_profile_success: {
			title: "Empresa atualizada",
			description: "Seus documentos vão usar os novos dados.",
		},
		company_logo_url_invalid: {
			title: "Logo inválido",
			description: "Envie o logo novamente e salve.",
		},
		create_api_key_success: {
			title: "Chave criada",
			description: "Copie o segredo agora, ele não será exibido novamente.",
		},
		revoke_api_key_success: {
			title: "Chave revogada",
			description:
				"As requisições que usavam esta chave passam a ser recusadas.",
		},
		api_key_name_conflict: {
			title: "Nome já utilizado",
			description: "Você já tem uma chave ativa com este nome.",
		},
		api_key_invalid_scopes: {
			title: "Permissões inválidas",
			description: "Uma chave não pode ter mais permissões do que você.",
		},
		api_key_not_found: {
			title: "Chave não encontrada",
			description: "Esta chave não existe ou não pertence a você.",
		},
		api_key_already_revoked: {
			title: "Chave já revogada",
			description: "Esta chave foi revogada anteriormente.",
		},
		api_key_expiration_too_far: {
			title: "Validade muito longa",
			description: "A data de expiração excede o limite permitido.",
		},
		rate_limit_exceeded: {
			title: "Muitas requisições",
			description: "Aguarde alguns instantes antes de tentar novamente.",
		},
		schema_mismatch: {
			title: "Schema inválido",
			description: "A requisição enviada não pode ser processada.",
		},
		cpf_conflict: {
			title: "CPF já cadastrado",
			description: "Um funcionário com este CPF já existe.",
		},
		cnpj_conflict: {
			title: "CNPJ já cadastrado",
			description: "Uma empresa com este CNPJ já existe.",
		},
		email_already_exists: {
			title: "Email já cadastrado",
			description: "Um usuário com este email já existe.",
		},
		email_already_used: {
			title: "Email já cadastrado",
			description: "Já existe uma conta utilizando este email.",
		},
		subdomain_taken: {
			title: "Subdomínio em uso",
			description: "Esse domínio já foi selecionado por outra empresa.",
		},
		company_create_success: {
			title: "Sucesso!",
			description: "Empresa criada com sucesso.",
		},
		company_not_found: {
			title: "Empresa não encontrada",
			description: "Não há empresas atreladas à sua conta.",
		},
		not_allowed: {
			title: "Acesso negado",
			description: "Você não tem permissão para executar essa ação.",
		},
		violates_role_hierarchy: {
			title: "Ação negada",
			description: "Você só pode cadastrar funcionários subordinados.",
		},
		create_employee_success: {
			title: "Sucesso!",
			description: "Funcionário cadastrado com sucesso.",
		},
		verification_email_failed: {
			title: "Falha ao enviar email de verificação",
			description:
				"Houve um problema do nosso lado. Tente novamente mais tarde.",
		},
		user_registered_success: {
			title: "Conta criada.",
			description: "Verifique seu email para ativá-la.",
		},
		invalid_password: {
			title: "Senha incorreta",
			description: "Verifique a digitação e tente novamente.",
		},
		email_not_verified: {
			title: "Email não verificado",
			description: "Clique no link enviado para seu email e tente novamente.",
		},
		user_not_found: {
			title: "Usuário não encontrado",
			description: "Não encontramos nenhum usuário com essas credenciais.",
		},
		login_success: {
			title: "Login realizado!",
			description: "Você será redirecionado em instantes...",
		},
		update_account_success: {
			title: "Conta atualizada!",
			description: "Recarregue a página para ver as mudanças.",
		},
		password_update_success: {
			title: "Senha atualizada!",
			description: "Use sua nova senha no próximo login.",
		},
		equal_passwords: {
			title: "Senhas iguais",
			description: "Sua nova senha não pode ser igual à atual.",
		},
		password_reset_request_accepted: {
			title: "Solicitação de redefinição enviada",
			description: "Verifique seu email para as instruções.",
		},
		existing_password_reset_request: {
			title: "Solicitação pendente",
			description:
				"Você já possui uma solicitação ativa. Conclua-a ou aguarde 30 minutos para expirar.",
		},
		token_expired: {
			title: "Ops... Seu tempo expirou.",
			description: "Recomece o processo, pois já se passaram 30 minutos.",
		},
		deletion_request_accepted: {
			title: "Solicitação de exclusão enviada",
			description: "Verifique seu email para confirmar.",
		},
		existing_deletion_request: {
			title: "Solicitação pendente",
			description:
				"Você já possui uma solicitação de exclusão. Conclua-a ou aguarde 30 minutos para expirar.",
		},
		gacc_missing_email: {
			title: "E-mail não fornecido",
			description:
				"Não foi possível recuperar seu endereço de e-mail do Google. Por favor, tente novamente.",
		},
		gacc_user_not_found: {
			title: "Não foi possível acessar sua conta",
			description:
				"O seu e-mail vinculado ao Google não está registrado como funcionário ou cliente de nenhuma empresa.",
		},
		gacc_email_not_verified: {
			title: "E-mail não verificado",
			description:
				"O seu endereço de e-mail do Google ainda não foi verificado. Verifique seu e-mail e tente novamente.",
		},
		gacc_state_mismatch: {
			title: "Login expirado",
			description:
				"Este login com o Google não foi iniciado neste navegador ou demorou demais. Tente novamente.",
		},
	},
} as const;

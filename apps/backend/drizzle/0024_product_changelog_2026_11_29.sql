INSERT INTO "changelog" ("id", "title", "content", "created_at", "updated_at")
VALUES (
  'propeller-update-2026-11-29',
  'Mais clareza e controle para organizar seu trabalho',
  'Projetos: navegue pelas abas Ativos, Arquivados e Todos; pesquise, ordene e selecione vários projetos para arquivar, restaurar ou excluir. Exclusões podem ser desfeitas por 10 segundos, e a lista mostra seis projetos por página.

Quadros e tarefas: personalize as etapas dos projetos, acompanhe tarefas concluídas e conclua todas as tarefas abertas de uma vez, com confirmação e opção de desfazer por 10 segundos.

Conta: mostre ou oculte a senha ao entrar ou criar uma conta, recupere ou altere a senha por email e atualize seu perfil e sua foto.

Painel: acompanhe até três projetos por vez e navegue entre eles. Projetos com atividade mais recente aparecem primeiro.

Agenda e aparência: confirme antes de excluir compromissos e escolha o novo tema cinza.

Planos e navegação: confira os limites dos planos Free e Premium, encontre as seções atualizadas na página inicial e acompanhe as novidades do Propeller.',
  TIMESTAMP '2026-11-29 14:30:00',
  TIMESTAMP '2026-11-29 14:30:00'
)
ON CONFLICT ("id") DO NOTHING;
---
name: propeller-changelog
description: Cria publicações de changelog para o blog do Propeller com base nas alterações reais do projeto. Use quando o usuário pedir um changelog, release notes, novidades da versão ou um resumo publicável das mudanças do Propeller.
---

# Propeller Changelog

## Objetivo

Transformar alterações reais do Propeller em uma publicação de novidades pronta para revisão e publicação manual no blog.

Esta skill **apenas produz o conteúdo**. Nunca publica, envia, faz deploy ou altera arquivos do blog por conta própria.

## Princípios

- Escreva em português brasileiro.
- Use um tom profissional, claro, próximo e natural.
- Escreva para pessoas que usam ou têm interesse no Propeller, não apenas para desenvolvedores.
- Explique o que mudou e, principalmente, como isso melhora a experiência ou resolve um problema.
- Seja objetivo. Não transforme mudanças pequenas em grandes anúncios.
- Não invente funcionalidades, benefícios, métricas, datas, planos, disponibilidade ou detalhes técnicos.
- Não apresente algo incompleto, experimental ou apenas planejado como funcionalidade lançada.
- Não exponha detalhes internos, nomes de branches, mensagens de commit ou jargões técnicos sem necessidade.
- Evite frases genéricas, exageros de marketing e linguagem que pareça artificial.
- Não inclua seções vazias. Omita categorias sem mudanças relevantes.

## Fontes e análise das mudanças

Antes de escrever:

1. Identifique o escopo da atualização. Se o usuário não especificar uma versão ou período, considere as alterações disponíveis no contexto atual do Git e no projeto.
2. Consulte o estado do repositório: `git status`, diferenças staged e unstaged e, quando necessário, commits recentes.
3. Leia os arquivos relevantes para entender o comportamento antes e depois das mudanças. Não conclua o impacto apenas pelo nome do arquivo ou pela mensagem do commit.
4. Procure no projeto as publicações anteriores do blog, seus componentes, schemas ou documentação editorial. Use-as como referência para manter a organização existente.
5. Se não houver contexto suficiente para confirmar o que uma mudança faz, não suponha. Omita o item ou pergunte ao usuário.
6. Diferencie mudanças concluídas de alterações locais, experimentais, incompletas ou ainda não integradas.

Não execute comandos destrutivos nem altere o código para produzir o changelog.

## Classificação do conteúdo

Agrupe as mudanças confirmadas nas categorias abaixo, usando apenas as que fizerem sentido:

- **Novidades:** funcionalidades ou capacidades novas disponíveis.
- **Melhorias:** aprimoramentos em recursos existentes, usabilidade, acessibilidade ou desempenho, quando comprovados.
- **Correções:** problemas corrigidos que afetavam o uso do produto.

Não classifique refatorações internas como novidades para o usuário. Só mencione mudanças técnicas quando forem relevantes para quem utiliza o Propeller ou quando o usuário pedir um changelog técnico.

## Formato e consistência editorial

A publicação deve seguir primeiro o padrão já existente no blog do Propeller.

- Verifique artigos anteriores para identificar estrutura, tamanho, tom, idioma, convenções de título, categorias, tags e metadados.
- Preserve o formato de frontmatter, nomes de campos, formato de data, convenção de slug e organização de arquivos que o projeto já utiliza.
- Não crie novas categorias, campos ou convenções se já existir um padrão.
- Se não encontrar publicações anteriores ou documentação suficiente, use a estrutura padrão abaixo e informe que ela é uma proposta baseada nas informações disponíveis.

### Estrutura padrão sugerida

1. Título claro que comunique o principal destaque da atualização.
2. Introdução curta contextualizando a atualização.
3. Seções de novidades, melhorias e/ou correções, somente quando houver conteúdo.
4. Encerramento breve, sem chamada promocional exagerada.

Cada item deve ter um título curto e uma explicação concisa do que mudou e do benefício para o usuário. Combine mudanças relacionadas em vez de criar uma lista fragmentada.

## Saída

Entregue a publicação completa em Markdown, pronta para revisão e publicação manual.

Quando o blog tiver um formato estabelecido, inclua todos os metadados exigidos pelo projeto (por exemplo, título, slug, data, resumo, categoria e tags), respeitando exatamente o schema existente. Não invente valores que dependam de uma decisão do usuário; sinalize-os como pendentes.

Apresente a resposta nesta ordem:

1. **Resumo da atualização:** uma ou duas frases com os principais destaques.
2. **Publicação:** conteúdo integral em Markdown, incluindo frontmatter quando aplicável.
3. **Pontos para confirmar:** somente informações realmente ausentes ou incertas que impeçam a publicação.

Não inclua comentários internos, instruções para o Copilot ou explicações sobre como a skill funciona dentro do artigo.

## Limites e aprovação

- Não publique o artigo nem acione CMS, API, banco de dados, deploy ou automações de publicação.
- Não crie nem edite arquivos do blog, a menos que o usuário peça explicitamente em outra solicitação.
- Não faça commit nem push.
- Entregue o texto para o usuário revisar e publicar manualmente.
- Se o usuário pedir apenas o changelog, não execute outras tarefas de manutenção do projeto.

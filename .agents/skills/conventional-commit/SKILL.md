---
name: conventional-commit
description: Use when preparing, reviewing, or creating Git commit messages; classify staged changes and write commit messages following Conventional Commits 1.0.0.
---

# Conventional Commit Skill

## Objetivo

Criar mensagens de commit claras, curtas e consistentes, seguindo a especificação [Conventional Commits 1.0.0](https://www.conventionalcommits.org/pt-br/v1.0.0/).

## Formato obrigatório

```text
<tipo>[escopo opcional][!]: <descrição>

[corpo opcional]

[rodapé(s) opcional(is)]
```

Exemplos:
- `feat(auth): adiciona login com Google`
- `fix(tasks): corrige ordenação do kanban`
- `docs(readme): atualiza instruções de instalação`
- `feat(api)!: altera formato da resposta de tarefas`

## Tipos de commit

Escolha o tipo que melhor representa a intenção principal:

- `feat`: adiciona funcionalidade nova.
- `fix`: corrige bug.
- `docs`: altera documentação.
- `style`: alterações de formatação que não mudam comportamento (espaços, ponto e vírgula etc.).
- `refactor`: reorganiza ou melhora código sem corrigir bug nem adicionar funcionalidade.
- `perf`: melhora desempenho.
- `test`: adiciona ou ajusta testes.
- `build`: altera ferramentas de build ou dependências relacionadas ao build.
- `ci`: altera pipelines ou configuração de integração contínua.
- `chore`: manutenção geral que não se encaixa melhor em outro tipo.
- `revert`: reverte um commit anterior.

Use tipos adicionais somente quando forem realmente necessários. Não escolha `chore` como tipo genérico se outro tipo descreve melhor a mudança.

## Escopo

- Use um escopo curto e específico quando ajudar a identificar a área alterada: `auth`, `api`, `ui`, `dashboard`, `tasks`, `database`.
- O escopo é opcional.
- Não use nome de arquivo como escopo por padrão; prefira a funcionalidade ou módulo afetado.
- Mantenha o escopo em minúsculas.

## Descrição

- Escreva em português brasileiro, salvo se o projeto ou o usuário estiver usando inglês.
- Use verbo no presente e de forma direta: `adiciona`, `corrige`, `remove`, `atualiza`, `simplifica`.
- Comece a descrição com letra minúscula.
- Não termine com ponto final.
- Seja específico sobre o resultado da mudança; evite mensagens vagas como `update`, `changes`, `fix stuff`, `ajustes` ou `melhorias`.
- Não inclua detalhes que não estejam comprovados pelas alterações.

## Corpo e rodapé

- O corpo é opcional. Use-o quando a descrição curta não explicar o motivo, contexto ou impacto.
- Separe o corpo do título com uma linha em branco.
- Use rodapés para referências, como `Refs: #123`, ou informações reconhecidas pelo fluxo do projeto.
- Para mudanças incompatíveis, indique `!` no cabeçalho e explique a mudança. Também é válido usar o rodapé:
  `BREAKING CHANGE: <descrição da incompatibilidade>`
- A expressão `BREAKING CHANGE` deve estar em maiúsculas.

## Procedimento ao preparar um commit

1. Inspecione as alterações relevantes antes de sugerir uma mensagem. Use `git status` e, quando possível, `git diff --staged` e `git diff`.
2. Determine a intenção principal da mudança; não escolha o tipo apenas pelo nome dos arquivos.
3. Se houver alterações independentes, recomende separá-las em commits distintos quando isso for viável.
4. Gere uma mensagem que respeite o formato e as regras acima.
5. Se o usuário pedir para executar o commit, confirme quais alterações serão incluídas e não inclua arquivos não relacionados.
6. Nunca invente issue, escopo, comportamento, teste executado ou breaking change.
7. Não faça `git commit`, `git push`, `reset`, `rebase` ou outras operações que alterem o histórico sem pedido explícito do usuário.

## Resposta padrão

Quando o usuário pedir uma mensagem de commit, entregue primeiro a mensagem pronta em um bloco de código. Se houver dúvida relevante sobre o tipo ou o escopo, explique brevemente a escolha ou pergunte apenas o necessário.

Quando o usuário pedir para revisar uma mensagem, verifique formato, tipo, escopo, clareza e se a mensagem corresponde às alterações observadas.

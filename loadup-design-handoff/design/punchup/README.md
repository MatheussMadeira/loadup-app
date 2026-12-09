# PunchUp: pacote de handoff do módulo de boxe

Este pacote complementa o handoff do redesign do Loadup (`design/`). Descompacte na raiz do repositório: os arquivos caem em `design/punchup/`.

Para começar, abra uma sessão do Claude Code com:

> Leia `design/SPEC.md` e `design/punchup/SPEC-PUNCHUP.md`. Proponha o plano do módulo PunchUp (dados, motor do round, telas e ferramentas MCP) e pare para eu revisar antes de implementar.

## Conteúdo

- `design/punchup/SPEC-PUNCHUP.md`: princípios, marca, cores, cada tela com seus estados, componentes novos, motor do round, modelo de dados sugerido, ferramentas MCP e o que ainda não foi desenhado.
- `design/punchup/tokens-punchup.css`: tokens `--lu-box-*` nos dois temas, cores das fases do round e a troca do destaque com `data-module="punchup"`. Importe depois de `design/tokens.css`.
- `design/punchup/brand/`: os três caminhos de sublogo (luva, escada até a luva e punho) em SVG e PNG, e o wordmark com a luva. O recomendado é a luva.
- `design/punchup/screens/`: código das 29 pranchetas do canvas, para referência de medidas e cores. Não é código para rodar.

O wordmark em SVG usa a fonte Barlow Condensed. Para usá-lo fora do app, converta o texto em curvas.

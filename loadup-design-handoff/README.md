# Loadup: pacote de handoff do redesign

Coloque esta pasta na raiz do repositório e abra uma sessão do Claude Code com:

> Leia `BRIEF-ADDENDUM.md` e `design/SPEC.md` e comece pela Fase 2b.

## Conteúdo

- `BRIEF-ADDENDUM.md`: as fases novas (2b e R), os ajustes na Fase 3 e a ordem atualizada.
- `design/SPEC.md`: princípios, navegação, componentes e cada tela com dados, estados e regras.
- `design/tokens.css`: variáveis de cor, tipo, espaço, raio, vidro e movimento, para o tema escuro (padrão) e o claro.
- `design/tailwind-v4.css` ou `design/tailwind.preset.js`: mapeamento dos tokens para o Tailwind (use o da sua versão).
- `design/brand/`: logo (símbolo e wordmark) em SVG, favicon e ícones do PWA.
- `design/screens/`: código de cada tela do canvas (390×844), para referência de medidas e cores. Não é código para rodar: o front deve ser escrito com os componentes do projeto.

O wordmark em SVG usa a fonte Barlow Condensed. Para usá-lo fora do app, converta o texto em curvas num editor vetorial.

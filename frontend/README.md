# CultHub — Frontend

Interface do CultHub, desenvolvida com React 19, TypeScript, Vite, Tailwind CSS 4, shadcn/ui e React Router.

## Como rodar

O projeto usa Node 22 (a versão exata está no `mise.toml` da raiz).

```bash
npm install
npm run dev           # servidor local em http://localhost:5173
npm run build         # verifica os tipos e gera o build
npm run preview       # serve o build gerado, para conferir o resultado
npm run lint
npm test              # executa os testes uma vez
npm run test:watch    # executa os testes a cada alteração salva
npm run format        # formata o código, incluindo classes Tailwind e imports
npm run format:check  # apenas verifica a formatação, sem alterar arquivos
```

As telas dependem da API: sem o backend em `http://localhost:8000`, elas abrem com mensagem de erro no lugar dos dados. O jeito mais simples de subir os dois é `docker compose up --build` na raiz do projeto (frontend em `http://localhost:5173`, backend em `http://localhost:8000`); o [README da raiz](../README.md) explica a configuração do backend.

Recomenda-se rodar `npm run format` antes de cada commit ou, de preferência, ativar a formatação automática ao salvar no editor.

As imagens dos eventos vêm da API. Quando o evento não tem imagem, a tela usa `public/assets/event-placeholder.svg`.

## Estrutura

```
src/
├── components/
│   ├── ui/          componentes base, criados a partir do shadcn/ui (Button, Badge, Select, Carousel...)
│   ├── common/      componentes próprios usados em várias telas (Surface, SectionHeading, Field, DemoNote, NotFound...)
│   ├── layout/      Layout, Header, Footer, NotificationsMenu
│   ├── events/      EventCard, FeaturedCarousel, EventFilters, CommentsSection, AttendeesList, RoutePreview...
│   ├── map/         mapas com Leaflet (EventsMap, OriginMap, RouteMap) e a busca de endereço (AddressSearch)
│   ├── weather/     WeatherCard, WeatherStrip, WeatherStats
│   └── account/     seções da Minha conta (AgendaSection, AttendanceSection, LocalityFields...)
├── contexts/        sessão da pessoa logada (AuthContext); o acesso é pelo hook useAuth
├── pages/           uma página por rota
├── data/            eventos e usuário de exemplo; nenhuma tela usa mais, só os testes
├── types/           tipos compartilhados (CultEvent, User, CategoryId...)
├── hooks/           leitura de dados da API (useCatalog, useUserEvents, useComments, useWeather, useEventRoutes...)
│                    e utilitários (useActiveSection, useDocumentTitle, useDebouncedValue)
├── lib/             rotas (paths), origem e rota (origin, route), Leaflet, localidade, cn() e outras funções auxiliares
└── services/        clientes da API: catalog.ts (eventos e categorias), api.ts (sessão, conta, agenda,
                     comentários, notificações e localidades), climate.ts (previsão do tempo), rotas.ts (busca de
                     endereço e rota até o evento); comments.ts e users.ts convertem as respostas para os tipos do front

tests/               testes, organizados nas mesmas pastas do src/ (além de setup.ts, fixtures/ e dos helpers
                     render.tsx, auth.tsx e geolocation.ts)
```

Os imports usam o alias `@/` para `src/` e `@tests/` para `tests/`; o caminho relativo `./` fica reservado para arquivos da mesma pasta. A ordem dos imports é definida automaticamente pelo Prettier.

## Componentes

Os componentes de `components/ui/` foram criados a partir do [shadcn/ui](https://ui.shadcn.com/docs). Ao contrário de uma biblioteca comum, o shadcn/ui copia o código de cada componente para dentro do projeto, que pode então alterá-lo como precisar. Assim, o comportamento e a acessibilidade (teclado, foco, leitores de tela) vêm prontos, e o visual e os textos foram ajustados ao CultHub.

Para adicionar um novo componente:

1. gere o ponto de partida com `npx shadcn@latest add <nome>`;
2. adapte o arquivo ao padrão do projeto: tokens do CultHub, imports com `@/` e textos em português;
3. revise o `package.json`, já que o comando instala dependências.

Os componentes de `ui/` devem ser usados diretamente (`import { Button } from '@/components/ui/button'`). Um componente em `common/` só se justifica quando a mesma combinação se repete em várias telas, como o `Field`, que reúne rótulo, campo e texto de ajuda. Os ícones são do [Lucide](https://lucide.dev/icons).

## Integração com o backend

Todas as telas leem os dados do backend Django, pelos clientes de `src/services/`. Em desenvolvimento, o Vite encaminha `/api` para `localhost:8000`; no Docker, `API_PROXY_TARGET` aponta para o serviço `backend`. Em produção não há proxy: o Django serve o build do frontend e a API na mesma origem.

| Assunto                               | Cliente               | Endpoints                                                                                 |
| ------------------------------------- | --------------------- | ----------------------------------------------------------------------------------------- |
| Catálogo                              | `services/catalog.ts` | `/api/eventos/`, `/api/eventos/{uuid}/`, `/api/categorias/`                               |
| Sessão, cadastro e senha              | `services/api.ts`     | `/api/auth/...`                                                                           |
| Perfil, salvos, presenças e agenda    | `services/api.ts`     | `/api/eu/...`, `/api/usuarios/{id}/`                                                      |
| Comentários                           | `services/api.ts`     | `/api/eventos/{uuid}/comentarios/`, `/api/comentarios/{id}/`, `/api/eu/comentarios/`      |
| Notificações                          | `services/api.ts`     | `/api/eu/notificacoes/`, `/api/eu/notificacoes/ler-todas/`, `/api/notificacoes/{id}/ler/` |
| Estados e municípios (Minha conta)    | `services/api.ts`     | `/api/localidades/...`                                                                    |
| Previsão do tempo                     | `services/climate.ts` | `/api/clima/previsao/`, `/api/clima/localidades/`                                         |
| Busca de endereço e rota até o evento | `services/rotas.ts`   | `/api/rotas/origem/busca/`, `/api/rotas/origem/reversa/`, `/api/rotas/eventos/{uuid}/`    |

A sessão usa cookie e CSRF: o `AuthContext` carrega o perfil ao abrir o aplicativo, e os componentes leem a pessoa logada com `useAuth` ou `useCurrentUser`. Quando uma chamada volta com 401 ou 403, o cliente avisa o `AuthContext`, que confere a sessão de novo e, se ela tiver expirado, leva a pessoa para `/entrar` guardando a página em que ela estava.

Busca e filtros do catálogo são mantidos na URL (`q`, `categorias`, `preco`, `de`, `ate` e, para a busca por distância, `lat`, `lng` e `raio`), e a listagem respeita a paginação da API.

O compartilhamento tenta usar o recurso nativo do navegador, depois copiar o link automaticamente e, se isso não estiver disponível, oferece o link para cópia manual. O CultHub não vende ingressos; a página do evento aponta para o site oficial.

## Rotas

| URL                            | Página                                 |
| ------------------------------ | -------------------------------------- |
| `/`                            | Mapa, destaques e todos os eventos     |
| `/eventos/:id`                 | Detalhes do evento                     |
| `/eventos/:id/origem`          | Definir origem ("Como chegar")         |
| `/eventos/:id/rota`            | Rota até o evento                      |
| `/entrar`                      | Entrar / criar conta                   |
| `/recuperar-senha`             | Pedir o e-mail de redefinição de senha |
| `/redefinir-senha/:uid/:token` | Definir a nova senha (link do e-mail)  |
| `/conta`                       | Minha conta                            |
| `/usuarios/:id`                | Perfil público de outra pessoa         |
| qualquer outra                 | Página não encontrada                  |

As URLs são definidas apenas em `src/lib/paths.ts`. Nos links, use `paths` em vez de escrever o caminho manualmente:

```tsx
<Link to={paths.event(event.id)}>...</Link>
```

As páginas, com exceção da inicial, são carregadas sob demanda (`lazy` em `src/App.tsx`).

## Notificações

O sino aparece para quem está logado e mostra dois tipos de aviso:

- **Lembrete:** evento salvo ou com presença confirmada que começa nas próximas 24 horas. A API cria o lembrete, único por pessoa e evento, quando a lista é consultada.
- **Evento novo:** evento que entrou no catálogo e combina com as preferências e a região do perfil. É criado pelo backend ao fim da importação de eventos, com no máximo cinco avisos por pessoa a cada importação, e fica na lista por sete dias ou até o evento começar.

A lista é carregada quando o cabeçalho aparece e de novo sempre que a pessoa salva um evento ou confirma presença; se isso gerar um lembrete ainda não lido, o menu abre sozinho. Os avisos podem ser marcados como lidos individualmente ou todos de uma vez.

```text
GET   /api/eu/notificacoes/
PATCH /api/notificacoes/{id}/ler/
POST  /api/eu/notificacoes/ler-todas/
```

Não há envio por e-mail nem atualização em tempo real nesta versão.

## Rota até o evento

A página `/eventos/:id/rota` recebe a partida pela URL (`latitude`, `longitude`, `rotulo` e `modo`, montados por `lib/origin.ts`) e, sem ela, volta para a definição de origem. Carro e a pé são calculados pelo backend em `GET /api/rotas/eventos/{uuid}/?latitude=&longitude=&modo=carro|a_pe`, uma chamada por modo (`useEventRoutes`), e o trajeto é desenhado no `RouteMap`. Ônibus não tem rota no backend: o botão abre o trajeto de transporte público no Google Maps. Alguns cuidados:

- **Atribuição obrigatória:** o mapa mostra "© OpenStreetMap contributors" e o link [Corrigir o mapa](https://www.openstreetmap.org/fixthemap), exigidos pela licença dos dados (ODbL) e pela política do servidor de rotas (`routing.openstreetmap.de`).
- **Ordem das coordenadas:** `geometria` é um GeoJSON `LineString`, com pares `[longitude, latitude]`; o `L.geoJSON` do Leaflet já lê nesse formato.
- **Lista vazia:** `rotas` pode vir `[]` quando não há trajeto a partir daquele ponto. Não é erro: a página avisa e sugere mudar a partida.
- **Erros:** em 400 (partida longe demais) e 422 (local sem coordenadas ou fora do mapa), o `detail` do backend já é uma mensagem pronta e é mostrado como está; como repetir não muda nada, não aparece "Tentar de novo". Modos além do limite de distância (150 km de carro, 30 km a pé) e eventos sem coordenadas nem chegam a chamar o backend. O 503 é a fila do servidor de rotas cheia: o front tenta de novo sozinho uma vez, depois de 2 s (o `Retry-After`). O 502 (serviço fora do ar), o 429 (30 rotas por minuto por IP) e a falta de conexão usam mensagens próprias e oferecem "Tentar de novo".
- **Duração sem trânsito:** o tempo de carro é estimado pela velocidade das vias, e a página avisa que não considera o trânsito em tempo real.

## Cores, tamanhos e Tailwind

Os tokens de design ficam em `src/index.css`, divididos em duas camadas:

- `@theme`: a paleta do CultHub (`maroon`, `ink`, `cat-*` para o fundo dos cards, `dot-*` para as bolinhas da legenda, `label-*` para o texto dos selos...) e as sombras (`shadow-soft`, `shadow-card`...);
- `@theme inline`: os nomes usados pelo shadcn/ui (`background`, `foreground`, `primary`, `muted-foreground`, `border`, `ring`...), que apontam para a paleta.

No código, dê preferência aos nomes do shadcn/ui (`text-muted-foreground`, `border-border`, `bg-primary`) e reserve a paleta para o que é específico do CultHub, como `text-maroon` ou `bg-cat-music`. Da mesma forma, prefira a escala do Tailwind (`text-sm`, `p-6`) a valores arbitrários como `text-[13px]`; a escala já foi ajustada para manter o espaçamento do design. Textos pequenos devem ter contraste mínimo de 4,5:1 com o fundo.

O layout é pensado primeiro para desktop. Para adaptá-lo a telas menores, use `max-lg:` (até 1150px), `max-md:` (até 900px) e `max-sm:` (até 600px).

## Testes

Os testes usam Vitest e Testing Library e ficam em `tests/`, na mesma pasta que o arquivo testado ocupa em `src/` (por exemplo, `src/lib/paths.ts` → `tests/lib/paths.test.ts`). Componentes com links ou que dependem da rota devem ser renderizados com `renderWithRouter` (`@tests/render`), que também devolve o `user` do `user-event`. Por padrão, o teste roda com a pessoa de exemplo logada; passe `authUser: null` para testar como visitante. As chamadas à API são simuladas em cada teste, com as respostas de `tests/fixtures/` quando servem.

## Integração contínua

A cada pull request, o CI executa `lint`, `format:check`, `build` e `npm test -- --coverage`. A cobertura de linhas do `src/` deve ser de pelo menos 80%, o que pode ser conferido localmente com `npm test -- --coverage`. O CI também constrói a imagem Docker do frontend e envia o código e a cobertura para a análise do SonarQube.

## Referências

- [shadcn/ui](https://ui.shadcn.com/docs): introdução e documentação de cada componente
- [Tailwind CSS: tema](https://tailwindcss.com/docs/theme)
- [Lucide](https://lucide.dev/icons): catálogo de ícones
- [Vitest](https://vitest.dev/guide/) e [Testing Library](https://testing-library.com/docs/queries/about/#priority): testes e prioridade das consultas

# Registro técnico — Pipeline CI/CD

Workflow: [`.github/workflows/ci.yml`](../.github/workflows/ci.yml).
Gatilho: push na `main` e abertura/atualização de Pull Request para a `main`.

## Critérios automatizados

| Etapa | Job | Critério (o pipeline reprova se falhar) |
| --- | --- | --- |
| Análise estática | `lint` | ESLint (`npm run lint`: regras recomendadas de JS/TS + `no-console`, `eqeqeq`, `prefer-const`) e verificação de tipos (`npm run typecheck`) |
| Testes unitários | `unit` | 8 testes das rotas com repositório em memória (`node:test` + `fastify.inject`), sem banco |
| Build | `build` | Compilação TypeScript (`npm run build`); o `dist` vira artefato usado na etapa seguinte |
| Testes de integração | `integration` | API compilada + MySQL 8.4 real: health check, cadastro, consulta, CPF duplicado (409) e exclusão |
| Imagem Docker | `docker` | `docker build`; publicação no GHCR com tag igual ao SHA do commit, somente em push na `main` (o push é repetido até 3 vezes, porque o GHCR pode negar a primeira publicação enquanto o pacote é criado) |
| Implantação simulada | `deploy` | Baixa do GHCR a imagem do SHA e a executa no runner junto com o MySQL |
| Monitoramento | `deploy` (step Health Check) | `GET /health` precisa responder 200 com `{"status":"ok","database":"connected"}` |

## Falha encontrada

Falha controlada, introduzida no Pull Request https://github.com/MyNameisNunes/p2-integracaoeentrega-thiagonunes/pull/1: a alteração da rota `/sobre` foi enviada com um
`console.log` de depuração, que viola a regra `no-console` do ESLint. O job **Análise estática** reprovou
e os demais jobs (testes, build, integração, imagem e implantação) não foram executados.

```
src/app.ts
  49:5  error  Unexpected console statement. Only these console methods are allowed: error  no-console
```

Execução reprovada: https://github.com/MyNameisNunes/p2-integracaoeentrega-thiagonunes/actions/runs/47472158498

## Correção realizada

O commit seguinte do mesmo PR removeu o `console.log`. A nova execução passou em todos os critérios e o PR
pôde ser integrado à `main`.

Execuções do PR: https://github.com/MyNameisNunes/p2-integracaoeentrega-thiagonunes/pull/1/checks

## Mecanismo que impediu a publicação da versão reprovada

1. **Encadeamento por `needs`**: `lint → unit → build → integration → docker → deploy`. Quando um job
   reprova, os seguintes ficam como *skipped*; o job que executa o `docker push` nem chega a iniciar.
2. **Publicação restrita à `main`**: o step de publicação tem `if: github.event_name == 'push'`. Em Pull
   Request a imagem é apenas construída, nunca publicada.
3. **Tag igual ao SHA**: só existe imagem no GHCR para commits que passaram por todas as etapas, e cada
   imagem aponta para o commit exato que a gerou.

## Defeito real encontrado durante a validação

Ao executar localmente as mesmas etapas do pipeline, os testes de integração reprovaram: com `mysql2` 3.26.1
e MySQL 8.4 sem TLS, a conexão falha com `PUBLIC_KEY_RETRIEVAL_NOT_ALLOWED` e o `/health` responde 503.
Os testes unitários não detectam o problema porque usam repositório em memória. A correção foi a opção
`allowPublicKeyRetrieval` do pool, ativada pela variável `DB_ALLOW_PUBLIC_KEY_RETRIEVAL=true`
(somente ambiente de laboratório).

## Evidências

- Pull Request: https://github.com/MyNameisNunes/p2-integracaoeentrega-thiagonunes/pull/1
- Execução reprovada: https://github.com/MyNameisNunes/p2-integracaoeentrega-thiagonunes/actions/runs/47472158498
- Execuções do pipeline: https://github.com/MyNameisNunes/p2-integracaoeentrega-thiagonunes/actions
- Imagem publicada: `ghcr.io/mynameisnunes/p2-integracaoeentrega-thiagonunes/api:<SHA do commit na main>`
- Pacote no GHCR: https://github.com/MyNameisNunes/p2-integracaoeentrega-thiagonunes/pkgs/container/p2-integracaoeentrega-thiagonunes%2Fapi

import { test } from "node:test";
import assert from "node:assert/strict";
import Fastify from "fastify";
import { criarAplicacao } from "../../src/app.js";
import type { Cliente, ClienteRepository, NovoCliente } from "../../src/domain/cliente.js";

// Repositório em memória para testar as rotas sem banco de dados.
class RepositorioEmMemoria implements ClienteRepository {
  private clientes: Cliente[] = [];
  private proximoId = 1;
  falhar = false;

  async listar(): Promise<Cliente[]> {
    if (this.falhar) throw new Error("banco indisponível");
    return this.clientes;
  }
  async buscarPorId(id: number): Promise<Cliente | null> {
    return this.clientes.find((c) => c.id_cliente === id) ?? null;
  }
  async buscarPorCpf(cpf: string): Promise<Cliente | null> {
    return this.clientes.find((c) => c.cpf === cpf) ?? null;
  }
  async criar(cliente: NovoCliente): Promise<Cliente> {
    const novo = { id_cliente: this.proximoId++, ...cliente };
    this.clientes.push(novo);
    return novo;
  }
  async excluir(id: number): Promise<boolean> {
    const tamanho = this.clientes.length;
    this.clientes = this.clientes.filter((c) => c.id_cliente !== id);
    return this.clientes.length < tamanho;
  }
}

const montar = async (repositorio = new RepositorioEmMemoria()) => {
  const app = Fastify();
  await app.register(criarAplicacao(repositorio));
  return app;
};

const valido = { nome: "Maria Silva", cpf: "12345678901", data_de_nascimento: "1990-05-20" };

test("GET /health retorna 200 quando o repositório responde", async () => {
  const res = await (await montar()).inject({ method: "GET", url: "/health" });
  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.json(), { status: "ok", database: "connected" });
});

test("GET /health retorna 503 quando o repositório falha", async () => {
  const repo = new RepositorioEmMemoria();
  repo.falhar = true;
  const res = await (await montar(repo)).inject({ method: "GET", url: "/health" });
  assert.equal(res.statusCode, 503);
});

test("GET /sobre retorna informações da aplicação", async () => {
  const res = await (await montar()).inject({ method: "GET", url: "/sobre" });
  assert.equal(res.statusCode, 200);
  assert.equal(res.json().aplicacao, "Cadastro de Clientes");
});

test("POST /clientes cadastra cliente válido", async () => {
  const res = await (await montar()).inject({ method: "POST", url: "/clientes", payload: valido });
  assert.equal(res.statusCode, 201);
  assert.deepEqual(res.json(), { id_cliente: 1, ...valido });
});

test("POST /clientes rejeita dados inválidos", async () => {
  const app = await montar();
  const casos = [
    { ...valido, nome: "A" },
    { ...valido, cpf: "123" },
    { ...valido, data_de_nascimento: "2023-02-30" }
  ];
  for (const payload of casos) {
    const res = await app.inject({ method: "POST", url: "/clientes", payload });
    assert.equal(res.statusCode, 400);
  }
});

test("POST /clientes rejeita CPF duplicado", async () => {
  const app = await montar();
  await app.inject({ method: "POST", url: "/clientes", payload: valido });
  const res = await app.inject({ method: "POST", url: "/clientes", payload: valido });
  assert.equal(res.statusCode, 409);
});

test("GET e DELETE /clientes/:id tratam ID inválido e inexistente", async () => {
  const app = await montar();
  assert.equal((await app.inject({ method: "GET", url: "/clientes/abc" })).statusCode, 400);
  assert.equal((await app.inject({ method: "GET", url: "/clientes/99" })).statusCode, 404);
  assert.equal((await app.inject({ method: "DELETE", url: "/clientes/99" })).statusCode, 404);
});

test("DELETE /clientes/:id remove cliente existente", async () => {
  const app = await montar();
  await app.inject({ method: "POST", url: "/clientes", payload: valido });
  assert.equal((await app.inject({ method: "DELETE", url: "/clientes/1" })).statusCode, 204);
  assert.equal((await app.inject({ method: "GET", url: "/clientes/1" })).statusCode, 404);
});

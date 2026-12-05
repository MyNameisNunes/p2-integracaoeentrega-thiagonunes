import { test } from "node:test";
import assert from "node:assert/strict";

// Testa a API compilada em execução, conectada a um MySQL real.
const BASE_URL = process.env.API_URL ?? "http://localhost:3000";
const cpf = String(Date.now()).padStart(11, "0").slice(-11);

test("health check confirma conexão com o banco", async () => {
  const res = await fetch(`${BASE_URL}/health`);
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { status: "ok", database: "connected" });
});

test("fluxo completo de cadastro, consulta e exclusão persiste no MySQL", async () => {
  const criar = await fetch(`${BASE_URL}/clientes`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ nome: "Cliente Integração", cpf, data_de_nascimento: "1985-01-15" })
  });
  assert.equal(criar.status, 201);
  const { id_cliente } = (await criar.json()) as { id_cliente: number };

  const consulta = await fetch(`${BASE_URL}/clientes/${id_cliente}`);
  assert.equal(consulta.status, 200);
  assert.equal(((await consulta.json()) as { cpf: string }).cpf, cpf);

  const duplicado = await fetch(`${BASE_URL}/clientes`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ nome: "Outro", cpf, data_de_nascimento: "1985-01-15" })
  });
  assert.equal(duplicado.status, 409);

  const excluir = await fetch(`${BASE_URL}/clientes/${id_cliente}`, { method: "DELETE" });
  assert.equal(excluir.status, 204);
  assert.equal((await fetch(`${BASE_URL}/clientes/${id_cliente}`)).status, 404);
});

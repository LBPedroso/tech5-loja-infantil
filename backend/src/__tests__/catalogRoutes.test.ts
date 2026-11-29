import { beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";

vi.mock("../services/catalogCache", () => ({
  listWithCache: vi.fn(async (load: () => unknown) => ({ data: load(), cache: "MISS" })),
  catalogChanged: vi.fn(async () => undefined),
}));

import app from "../app";
import { catalogChanged } from "../services/catalogCache";

describe("Invalidação do catálogo nas rotas", () => {
  beforeEach(() => vi.clearAllMocks());

  it("invalida e emite eventos ao criar, atualizar e excluir um produto", async () => {
    const login = await request(app).post("/api/auth/login").send({
      email: "admin@liligu.com", senha: "Admin123!",
    });
    const authorization = `Bearer ${login.body.data.token}`;
    const created = await request(app).post("/api/produtos").set("Authorization", authorization)
      .send({ nome: "Camisa", preco: 25, quantidade: 3 });
    expect(created.status).toBe(201);
    const id = String(created.body.id);
    expect(catalogChanged).toHaveBeenCalledWith({ tipo: "criado", id });

    const list = await request(app).get("/api/produtos").set("Authorization", authorization);
    expect(list.headers["x-cache"]).toBe("MISS");
    const updated = await request(app).put(`/api/produtos/${id}`).set("Authorization", authorization)
      .send({ nome: "Camisa azul" });
    expect(updated.status).toBe(200);
    expect(catalogChanged).toHaveBeenCalledWith({ tipo: "atualizado", id });

    const removed = await request(app).delete(`/api/produtos/${id}`).set("Authorization", authorization);
    expect(removed.status).toBe(200);
    expect(catalogChanged).toHaveBeenCalledWith({ tipo: "excluido", id });
  });

  it("invalida o catálogo após venda alterar o estoque", async () => {
    const login = await request(app).post("/api/auth/login").send({
      email: "admin@liligu.com", senha: "Admin123!",
    });
    const authorization = `Bearer ${login.body.data.token}`;
    const product = await request(app).post("/api/produtos").set("Authorization", authorization)
      .send({ nome: "Calça", preco: 40, quantidade: 3 });
    const order = await request(app).post("/api/pedidos").set("Authorization", authorization)
      .send({ itens: [{ produtoId: String(product.body.id), quantidade: 1 }] });
    expect(order.status).toBe(201);
    expect(catalogChanged).toHaveBeenCalledWith({
      tipo: "estoque_alterado", id: String(order.body.id),
    });
  });
});

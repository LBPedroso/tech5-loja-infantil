import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const fake = vi.hoisted(() => {
  process.env.REDIS_URL = "redis://example.test:6379";
  const values = new Map<string, string>();
  const handlers: Record<string, () => void> = {};
  let onMessage: ((message: string) => void) | undefined;
  const subscriber = {
    on: vi.fn(),
    connect: vi.fn(async () => undefined),
    subscribe: vi.fn(async (_channel: string, callback: (message: string) => void) => {
      onMessage = callback;
    }),
  };
  const client = {
    isReady: true,
    duplicate: () => subscriber,
    on: vi.fn((event: string, callback: () => void) => { handlers[event] = callback; }),
    connect: vi.fn(async () => { handlers.ready(); }),
    get: vi.fn(async (key: string) => values.get(key) ?? null),
    set: vi.fn(async (key: string, value: string, _options: { EX: number }) => {
      values.set(key, value);
    }),
    del: vi.fn(async (key: string) => { values.delete(key); }),
    publish: vi.fn(async (_channel: string, message: string) => {
      onMessage?.(message);
      return 1;
    }),
  };
  return { client, subscriber, values };
});

vi.mock("redis", () => ({ createClient: () => fake.client }));

import { catalogChanged, connectCatalogInfrastructure, listWithCache } from "../services/catalogCache";

describe("Cache e eventos do catálogo", () => {
  beforeAll(async () => {
    await connectCatalogInfrastructure();
    await Promise.resolve();
  });

  beforeEach(() => {
    fake.values.clear();
    vi.clearAllMocks();
  });

  it("usa cache-aside com TTL de 60 segundos e reutiliza a consulta", async () => {
    const load = vi.fn(() => [{ id: 1, nome: "Vestido" }]);
    expect((await listWithCache(load)).cache).toBe("MISS");
    expect(fake.client.set).toHaveBeenCalledWith(
      "liligu:produtos:lista", JSON.stringify(load()), { EX: 60 },
    );
    load.mockClear();
    const second = await listWithCache(load);
    expect(second.cache).toBe("HIT");
    expect(second.data).toEqual([{ id: 1, nome: "Vestido" }]);
    expect(load).not.toHaveBeenCalled();
  });

  it("invalida a lista e publica evento recebido pelo assinante", async () => {
    const info = vi.spyOn(console, "info").mockImplementation(() => undefined);
    await listWithCache(() => [{ nome: "Antes" }]);
    await catalogChanged({ tipo: "atualizado", id: "1" });
    expect(fake.client.del).toHaveBeenCalledWith("liligu:produtos:lista");
    expect(fake.client.publish).toHaveBeenCalledWith(
      "liligu:produtos:eventos", expect.stringContaining('"tipo":"atualizado"'),
    );
    expect(info).toHaveBeenCalledWith(expect.stringContaining("Evento recebido:"));
    const result = await listWithCache(() => [{ nome: "Depois" }]);
    expect(result.cache).toBe("MISS");
    expect(result.data).toEqual([{ nome: "Depois" }]);
    info.mockRestore();
  });

  it("não devolve cache antigo quando uma alteração ocorre durante a leitura", async () => {
    let finishRead: (value: string | null) => void = () => undefined;
    fake.client.get.mockImplementationOnce(() => new Promise((resolve) => { finishRead = resolve; }));
    const pending = listWithCache(() => [{ nome: "Novo" }]);
    await catalogChanged({ tipo: "atualizado", id: "1" });
    finishRead(JSON.stringify([{ nome: "Antigo" }]));
    const result = await pending;
    expect(result.data).toEqual([{ nome: "Novo" }]);
    expect(fake.client.set).not.toHaveBeenCalled();
  });

  it("registra falhas e desativa o cache para evitar dados desatualizados", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    fake.client.get.mockRejectedValueOnce(new Error("Redis indisponível"));
    const result = await listWithCache(() => [{ nome: "Direto" }]);
    expect(result).toEqual({ data: [{ nome: "Direto" }], cache: "BYPASS" });
    expect(error).toHaveBeenCalled();
    expect((await listWithCache(() => [])).cache).toBe("BYPASS");
    error.mockRestore();
  });
});

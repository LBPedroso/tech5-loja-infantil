import { createClient } from "redis";

const KEY = "liligu:produtos:lista";
const CHANNEL = "liligu:produtos:eventos";
const TTL_SECONDS = 60;

type CatalogEvent = {
  tipo: "criado" | "atualizado" | "excluido" | "estoque_alterado" | "categoria_alterada";
  id: string;
};

const redisUrl = process.env.REDIS_URL;
const client = redisUrl ? createClient({ url: redisUrl, disableOfflineQueue: true }) : null;
const subscriber = client?.duplicate();
let cacheReady = false;
let revision = 0;

function logError(context: string, error: unknown) {
  console.error(`[redis] ${context}`, error);
}

if (client && subscriber) {
  client.on("error", (error) => {
    cacheReady = false;
    logError("Falha na conexão; cache desativado", error);
  });
  subscriber.on("error", (error) => logError("Falha no consumidor de eventos", error));
  client.on("end", () => { cacheReady = false; });
  client.on("ready", () => {
    cacheReady = false;
    client.del(KEY)
      .then(() => {
        cacheReady = true;
        console.info("[redis] Cache conectado e inicializado");
      })
      .catch((error: unknown) => logError("Falha ao inicializar cache", error));
  });
}

export async function connectCatalogInfrastructure(): Promise<void> {
  if (!client || !subscriber) {
    console.warn("[redis] REDIS_URL não configurada; cache e eventos desativados");
    return;
  }
  try {
    await Promise.all([client.connect(), subscriber.connect()]);
    await subscriber.subscribe(CHANNEL, (message) => {
      console.info(`[redis] Evento recebido: ${message}`);
    });
    console.info(`[redis] Consumidor inscrito em ${CHANNEL}`);
  } catch (error) {
    cacheReady = false;
    logError("Falha ao iniciar cache ou consumidor", error);
  }
}

export async function listWithCache<T>(load: () => T): Promise<{ data: T; cache: "HIT" | "MISS" | "BYPASS" }> {
  if (!client || !cacheReady || !client.isReady) {
    return { data: load(), cache: "BYPASS" };
  }

  const startingRevision = revision;
  try {
    const cached = await client.get(KEY);
    if (cached !== null && startingRevision === revision) {
      console.info("[redis] Cache HIT produtos");
      return { data: JSON.parse(cached) as T, cache: "HIT" };
    }

    const data = load();
    if (startingRevision === revision && cacheReady) {
      await client.set(KEY, JSON.stringify(data), { EX: TTL_SECONDS });
    }
    console.info("[redis] Cache MISS produtos");
    return { data, cache: "MISS" };
  } catch (error) {
    cacheReady = false;
    logError("Falha na consulta ao cache; usando dados da aplicação", error);
    return { data: load(), cache: "BYPASS" };
  }
}

export async function catalogChanged(event: CatalogEvent): Promise<void> {
  revision += 1;
  if (!client || !client.isReady) {
    cacheReady = false;
    console.warn(`[redis] Evento ${event.tipo} não publicado: Redis indisponível`);
    return;
  }
  try {
    await client.del(KEY);
    console.info(`[redis] Cache de produtos invalidado: ${event.tipo}`);
    const message = JSON.stringify({ ...event, ocorridoEm: new Date().toISOString() });
    const consumers = await client.publish(CHANNEL, message);
    console.info(`[redis] Evento publicado: ${message}; consumidores=${consumers}`);
  } catch (error) {
    cacheReady = false;
    logError(`Falha ao invalidar cache ou publicar evento ${event.tipo}`, error);
  }
}

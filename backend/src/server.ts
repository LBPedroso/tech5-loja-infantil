import app from "./app";
import { env } from "./config/env";
import { connectCatalogInfrastructure } from "./services/catalogCache";

const PORT = env.PORT;

void connectCatalogInfrastructure();
app.listen(PORT, () => {
  console.log(`🚀 Servidor rodando em http://localhost:${PORT}`);
  console.log("✅ API Tech 6 iniciada com sucesso!");
});

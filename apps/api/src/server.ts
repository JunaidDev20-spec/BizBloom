import "./lib/env.js";
import app from "./app.js";
import { env } from "./lib/env.js";

app.listen(env.PORT, () => {
  console.log(`BizBloom API running on http://localhost:${env.PORT}`);
});

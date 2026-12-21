import { app, env } from "./app.js";

app.listen(env.PORT, () => {
  console.log(`Tomato Live listening on port ${env.PORT}`);
});

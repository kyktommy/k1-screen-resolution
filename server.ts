import index from "./index.html";

Bun.serve({
  routes: {
    "/": index,
    "/device-debug": index,
    "/fold-device": index,
    "/data/device-resolutions.json": () =>
      new Response(Bun.file("./data/device-resolutions.json")),
  },
  development: process.env.NODE_ENV !== "production",
});

console.log("Listening on http://localhost:3000");

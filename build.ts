import tailwind from "bun-plugin-tailwind";

await Bun.build({
  entrypoints: ["./index.html"],
  outdir: "./dist",
  minify: true,
  // absolute asset URLs so client-side routes like /fold-device/ still load them
  publicPath: "/",
  plugins: [tailwind],
  define: { "process.env.NODE_ENV": JSON.stringify("production") },
});

await Bun.write(
  "./dist/data/device-resolutions.json",
  Bun.file("./data/device-resolutions.json"),
);

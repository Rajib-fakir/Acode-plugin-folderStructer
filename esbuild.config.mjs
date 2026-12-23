import * as esbuild from "esbuild";
import { execFile } from "node:child_process";
import os from "node:os";

function serveUrls(hosts, port) {
  const names = new Set(
    (hosts?.length ? hosts : ["127.0.0.1"]).flatMap((host) => {
      if (host === "0.0.0.0" || host === "::") return ["127.0.0.1"];
      return [host.includes(":") ? `[${host}]` : host];
    }),
  );

  if (process.env.SKIP_NET_INTERFACES !== "1") {
    try {
      const interfaces = os.networkInterfaces();
      for (const list of Object.values(interfaces ?? {})) {
        for (const net of list ?? []) {
          if (!net || net.internal || net.family !== "IPv4" || !net.address) {
            continue;
          }
          names.add(net.address);
        }
      }
    } catch {
      // Fallback to loopback/configured hosts when OS blocks uv_interface_addresses
    }
  }

  return [...names].map((host) => `http://${host}:${port}`);
}

const isServe = process.argv.includes("--serve");

function packZip() {
  execFile(process.execPath, ["./pack-zip.js"], (err, stdout) => {
    if (err) {
      console.error("Error packing zip:", err);
      return;
    }
    if (stdout?.trim()) {
      console.log(stdout.trim());
    }
  });
}

const zipPlugin = {
  name: "zip-plugin",
  setup(build) {
    build.onEnd((result) => {
      if (result.errors?.length) return;
      packZip();
    });
  },
};

const buildConfig = {
  entryPoints: {
    main: "src/main.js",
  },
  bundle: true,
  minify: true,
  platform: "browser",
  target: ["chrome90"],
  format: "iife",
  logLevel: "info",
  color: true,
  outdir: "dist",
  plugins: [zipPlugin],
};

(async function () {
  if (isServe) {
    console.log("Starting development server...");

    const ctx = await esbuild.context(buildConfig);
    await ctx.watch();
    const { hosts, port } = await ctx.serve({
      servedir: ".",
      port: 3000,
    });
    for (const url of serveUrls(hosts, port)) {
      console.log(`Development server: ${url}`);
    }
  } else {
    console.log("Building for production...");
    await esbuild.build(buildConfig);
    console.log("Production build complete.");
  }
})();

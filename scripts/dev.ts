const port = Number(process.env.PORT ?? 5173);

const server = Bun.serve({
  hostname: "0.0.0.0",
  port,
  async fetch(req) {
    const { pathname } = new URL(req.url);

    if (pathname === "/" || pathname === "/index.html") {
      return new Response(Bun.file("index.html"), {
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "Cache-Control": "no-store",
        },
      });
    }

    if (pathname === "/style.css") {
      return new Response(Bun.file("src/style.css"), {
        headers: {
          "Content-Type": "text/css; charset=utf-8",
          "Cache-Control": "no-store",
        },
      });
    }

    if (pathname === "/main.js") {
      const result = await Bun.build({
        entrypoints: ["src/main.ts"],
        target: "browser",
        sourcemap: "inline",
      });

      if (!result.success) {
        const errorText = result.logs.map((log) => log.message).join("\n");
        return new Response(errorText || "Build failed", {
          status: 500,
          headers: {
            "Content-Type": "text/plain; charset=utf-8",
            "Cache-Control": "no-store",
          },
        });
      }

      return new Response(result.outputs[0], {
        headers: {
          "Content-Type": "application/javascript; charset=utf-8",
          "Cache-Control": "no-store",
        },
      });
    }

    if (pathname.startsWith("/assets/")) {
      let decodedPath = "";
      try {
        decodedPath = decodeURIComponent(pathname);
      } catch {
        return new Response("Bad Request", { status: 400 });
      }
      const segments = decodedPath.split("/").filter(Boolean);
      if (segments.includes("..")) {
        return new Response("Forbidden", { status: 403 });
      }
      const filePath = decodedPath.slice(1);
      const file = Bun.file(filePath);
      if (await file.exists()) {
        return new Response(file, {
          headers: {
            "Content-Type": file.type || "application/octet-stream",
            "Cache-Control": "public, max-age=60",
          },
        });
      }
    }

    return new Response("Not Found", { status: 404 });
  },
});

console.log(`Pixel Factory dev server running at http://localhost:${server.port}`);

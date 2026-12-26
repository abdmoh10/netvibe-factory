import { defineConfig } from "vite";
import { local } from "./tests/local";
export default defineConfig({
	build: { target: ["chrome80", "safari14", "firefox78"] },
	plugins: [
		{
			name: "synthetic-factory",
			apply: "serve",
			configureServer(server) {
				const app = local();
				server.middlewares.use(async (req, res, next) => {
					if (!req.url?.startsWith("/api")) return next();
					let body = "";
					for await (const chunk of req) body += chunk;
					const response = await app.request(req.url, {
						method: req.method,
						body: body || undefined,
						headers: { Authorization: req.headers.authorization || "" },
					});
					res.writeHead(response.status, {
						"Content-Type": "application/json",
						"Cache-Control": "no-store",
					});
					res.end(await response.text());
				});
			},
		},
	],
});

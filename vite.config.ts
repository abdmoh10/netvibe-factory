import {execFileSync} from "node:child_process";
import { defineConfig } from "vite";
import { local } from "./tests/local";
function stagingRevision(){
 if(process.env.VITE_FIREBASE_PROJECT_ID!=="netvibefactory-staging")return "";
 try{
  const sha=execFileSync("git",["rev-parse","HEAD"],{encoding:"utf8",stdio:["ignore","pipe","ignore"]}).trim();
  if(/^[a-f0-9]{40}$/.test(sha))return sha.slice(0,12);
 }catch{/* A source archive may have no Git metadata. */}
 const ref=process.env.WORKERS_CI_COMMIT_SHA??"";
 return /^[a-f0-9]{40}$/.test(ref)?ref.slice(0,12):"";
}
export default defineConfig({
 define:{"import.meta.env.VITE_FACTORY_REVISION":JSON.stringify(stagingRevision())},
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

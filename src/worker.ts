import { createRemoteJWKSet, jwtVerify } from "jose";
import { api } from "./api";

const keys = createRemoteJWKSet(
	new URL(
		"https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com",
	),
);
export default {
	fetch(
		request: Request,
		env: { DB: D1Database; FIREBASE_PROJECT_ID: string },
	) {
		const project = env.FIREBASE_PROJECT_ID;
		if (!project || !env.DB) return new Response(null, { status: 503 });
		return api(
			{
				async query(sql, ...args) {
					return (
						await env.DB.prepare(sql)
							.bind(...args)
							.all()
					).results;
				},
			},
			async (auth) => {
				if (!auth.startsWith("Bearer ")) return "";
				const { payload } = await jwtVerify(auth.slice(7), keys, {
					algorithms: ["RS256"],
					issuer: `https://securetoken.google.com/${project}`,
					audience: project,
					requiredClaims: ["exp", "iat", "sub", "auth_time"],
				});
				return payload.email_verified === true &&
					payload.sub &&
					payload.sub.length <= 128
					? {
							uid: payload.sub,
							email: typeof payload.email === "string" ? payload.email : "",
						}
					: "";
			},
		).fetch(request);
	},
};

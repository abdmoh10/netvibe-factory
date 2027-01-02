import { staffName, staffSuffix } from "./staffLogin";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { api } from "./api";

const keys = createRemoteJWKSet(
	new URL(
		"https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com",
	),
);
declare const __FACTORY_SHELL__:string;
declare const __FACTORY_RELEASE__:string;
export default {
 async fetch(
		request: Request,
		env: { DB: D1Database; FIREBASE_PROJECT_ID: string },
	) {
		const project = env.FIREBASE_PROJECT_ID;
		if (!project || !env.DB) return new Response(null, { status: 503 });
		const response=await api(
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
				const signedIn = payload.auth_time;
				if (
					typeof signedIn !== "number" ||
					!Number.isSafeInteger(signedIn) ||
					signedIn <= 0 ||
					typeof payload.iat !== "number" ||
					!Number.isSafeInteger(payload.iat) ||
					signedIn > payload.iat ||
					payload.iat > Math.floor(Date.now() / 1000)
				)
					return "";
				if (
					typeof payload.sub !== "string" ||
					!payload.sub ||
					payload.sub.length > 128
				)
					return "";
				const email =
					typeof payload.email === "string" ? payload.email.toLowerCase() : "";
				if (email.endsWith(staffSuffix)) {
					const firebase = payload.firebase as
						| { sign_in_provider?: string }
						| undefined;
					if (!staffName(email) || firebase?.sign_in_provider !== "password")
						return "";
					return { uid: payload.sub, email, staff: true };
				}
				return payload.email_verified === true
					? { uid: payload.sub, email }
					: "";
			},
		).fetch(request);
  if(response.status===401&&request.method==="GET"&&
   project==="netvibefactory-staging"&&typeof __FACTORY_SHELL__==="string"){
   response.headers.set("X-Factory-Shell",__FACTORY_SHELL__);
  }
  if(response.status===401&&request.method==="GET"&&
   project==="netvibefactory-production"&&typeof __FACTORY_RELEASE__==="string"&&
   /^[0-9a-f]{64}$/.test(__FACTORY_RELEASE__)){
   response.headers.set("X-Factory-Release",__FACTORY_RELEASE__);
  }
  return response;
	},
};

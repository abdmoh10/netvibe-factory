// Shared by Node 24 packaging and the bundled API client.
export function nativeTarget(origin: string, appId?: string, key?: string) {
	const fixture = appId === "1:123:web:abc";
	if (fixture !== (key === "synthetic")) return false;
	return origin === (fixture
		? "https://netvibefactory-staging.synthetic.workers.dev"
		: "https://netvibefactory-staging.netvibefactory.workers.dev");
}

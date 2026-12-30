// Use only local files and a disposable browser profile.
const assert = require("node:assert/strict");
const { readFileSync, existsSync } = require("node:fs");
const { chromium } = require("playwright-core");
async function drill() {
	const browser = await chromium.launch({
		headless: true,
		executablePath: process.env.CHROME_BIN,
		args: JSON.parse(process.env.CHROME_ARGS || "[]"),
	});
	try {
		const root = "native/windows/web";
		const android = "native/android/app/src/main/assets/public";
		const paths = Object.keys(
			JSON.parse(readFileSync(root + "/factory-files.json", "utf8")),
		);
		for (const path of ["/index.html", "/factory-files.json", ...paths]) {
			assert.deepEqual(readFileSync(android + path), readFileSync(root + path));
		}
		assert(!existsSync(root + "/sw.js"));
		const origin = "https://netvibefactory.localhost";
		const page = await browser.newPage({
			viewport: { width: 320, height: 640 },
		});
		let missing = false;
		let partial = false;
		const external = [];
		await page.route("**/*", (route) => {
			const url = new URL(route.request().url());
			if (url.origin !== origin) {
				external.push(url.origin);
				return route.abort();
			}
			const path = url.pathname === "/" ? "/index.html" : url.pathname;
			if (
				!/^\/[\w./-]+$/.test(path) ||
				path.includes("..") ||
				!existsSync(root + path) ||
				(missing && path === paths[0])
			)
				return route.fulfill({ status: 404 });
			if (partial && path === "/factory-files.json") {
				const files = JSON.parse(readFileSync(root + path, "utf8"));
				const workspace = paths.find(name => name.startsWith("/assets/Workspace-"));
				assert(workspace);
				delete files[workspace];
				return route.fulfill({ json: files });
			}
			return route.fulfill({ path: root + path });
		});
		await page.goto(origin);
		await page
			.getByRole("button", { name: "Open offline" })
			.waitFor({ timeout: 10000 });
		assert.equal(await page.getByText("Install on iPhone or iPad").count(), 0);
		assert.equal(
			await page.evaluate(
				async () => (await navigator.serviceWorker.getRegistrations()).length,
			),
			0,
		);
		const source = require("esbuild").buildSync({
			entryPoints: ["src/native.ts"],
			bundle: true,
			write: false,
			format: "iife",
			globalName: "fixture",
			define: { "import.meta.env.MODE": '"factory-native"' },
		});
		await page.addScriptTag({ content: source.outputFiles[0].text });
		assert(await page.evaluate(() => window.fixture.checkBundle()));
		partial = true;
		assert.equal(await page.evaluate(() => window.fixture.checkBundle()), false);
		partial = false;
		missing = true;
		assert.equal(
			await page.evaluate(() => window.fixture.checkBundle()),
			false,
		);
		missing = false;
		if (process.argv.includes("--session"))
			await require("./nativeSession.cjs")(page, origin, (value) => {
				missing = value;
			});
		assert.deepEqual(external, []);
		console.log(
			"Packaged Android and Windows assets match. Local start and rejection of incomplete manifests and missing files passed in Chromium.",
		);
	} finally {
		await browser.close();
	}
}
drill();

// Run only against a disposable copy of the bundled staging client.
const { execFile } = require("node:child_process");
const { promisify } = require("node:util");
const assert = require("node:assert/strict");
const {
	mkdtempSync,
	cpSync,
	renameSync,
	rmSync,
	readFileSync,
} = require("node:fs");
const { tmpdir } = require("node:os");
const { join, resolve } = require("node:path");
const { _electron } = require("playwright-core");
async function drill(installed) {
	const dir = mkdtempSync(join(tmpdir(), "factory-desktop-"));
	const client = join(dir, "client");
	let app;
	try {
		for (const name of ["main.cjs", "package.json", "web"])
			cpSync(resolve("native/windows", name), join(client, name), {
				recursive: true,
			});
		const file = join(
			client,
			"web",
			Object.keys(
				JSON.parse(readFileSync(join(client, "web/factory-files.json"))),
			).find((k) => k.endsWith(".css")),
		);
		const hide = (missing) =>
			missing
				? renameSync(file, file + ".missing")
				: renameSync(file + ".missing", file);
		let launches = 0;
		const restart = async () => {
			if (app) await app.close();
			// The third launch follows an offline save. Exercise the installer
			// with the pending, encrypted profile still on disk.
			launches++;
			if (installed && launches === 3) await installed.reinstall();
			const executablePath = installed?.exe ?? require("../native/windows/node_modules/electron");
			const args = [
				"--user-data-dir=" + join(dir, "profile"),
				"--disable-gpu",
				...(process.platform === "linux" && !process.env.DISPLAY
					? ["--ozone-platform=headless"]
					: []),
				...(installed ? [] : [client]),
			];
			app = await _electron.launch({ executablePath, args, timeout: 20000 });
			if (installed) {
				assert(await app.evaluate(({ app }) => app.isPackaged));
				assert.equal(await app.evaluate(({ app }) => app.getPath("userData")), join(dir, "profile"));
			}
			const page = await app.firstWindow();
			await page.setViewportSize({ width: 1100, height: 760 });
			await page
				.getByRole("button", { name: "Open offline" })
				.waitFor({ timeout: 10000 });
			assert.equal(page.url(), "factory://desktop/");
			assert(
				await page.evaluate(
					() =>
						window.isSecureContext &&
						typeof window.require === "undefined" &&
						typeof window.process === "undefined",
				),
			);
			if (process.platform === "win32") {
				await app.evaluate(({ app }) => {
					app.once("second-instance", () => {
						app.factorySecondLaunch = true;
					});
				});
				await promisify(execFile)(executablePath, args, { timeout: 12000 });
				assert.equal(
					await app.evaluate(({ app }) => app.factorySecondLaunch),
					true,
				);
				assert.equal(app.windows().length, 1);
			}
			return page;
		};
		await require("./nativeSession.cjs")(
			await restart(),
			"factory://desktop",
			installed ? undefined : hide,
			restart,
		);
		console.log(
			"Electron process restart and profile persistence passed on",
			process.platform,
		);
	} finally {
		await app?.close();
		rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
	}
}
async function run() {
	await drill();
	if (process.platform === "win32" && process.env.GITHUB_ACTIONS === "true") {
		const installed = await require("./installWindows.cjs")();
		await drill(installed);
		console.log("Installed Windows EXE preserved pending mill work across same-version reinstall");
	}
}
run();

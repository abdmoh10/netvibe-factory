import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";

function launch(ownsProfile: boolean) {
	const calls: string[] = [];
	const app = Object.assign(new EventEmitter(), {
		requestSingleInstanceLock: () => ownsProfile,
		quit: () => calls.push("quit"),
		whenReady: () => Promise.resolve(),
	});
	class BrowserWindow {
		webContents = { setWindowOpenHandler() {}, on() {} };
		loadURL(url: string) {
			calls.push(url);
		}
		isDestroyed() {
			return false;
		}
		isMinimized() {
			return true;
		}
		restore() {
			calls.push("restore");
		}
		show() {
			calls.push("show");
		}
		focus() {
			calls.push("focus");
		}
	}
	const electron = {
		app,
		BrowserWindow,
		protocol: { registerSchemesAsPrivileged() {}, handle() {} },
		session: { defaultSession: { setPermissionRequestHandler() {} } },
	};
	runInNewContext(
		readFileSync(
			new URL("../native/windows/main.cjs", import.meta.url),
			"utf8",
		),
		{
			process: { platform: "win32" },
			require: (name: string) => (name === "electron" ? electron : {}),
		},
	);
	return { app, calls };
}
test("Windows duplicate launch exits while the profile owner restores its window", async () => {
	const owner = launch(true);
	const duplicate = launch(false);
	await new Promise((resolve) => setImmediate(resolve));
	owner.app.emit("second-instance");
	assert.deepEqual(duplicate.calls, ["quit"]);
	assert.deepEqual(owner.calls, [
		"factory://desktop/",
		"restore",
		"show",
		"focus",
	]);
});

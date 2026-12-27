const { app, BrowserWindow, protocol, session, net } = require("electron");
const { pathToFileURL } = require("node:url");
const { join } = require("node:path");
protocol.registerSchemesAsPrivileged([
	{
		scheme: "factory",
		privileges: {
			standard: true,
			secure: true,
			supportFetchAPI: true,
			corsEnabled: true,
		},
	},
]);
// A second shortcut launch must not open another writer on the same profile.
if (process.platform === "win32" && !app.requestSingleInstanceLock()) {
	app.quit();
} else {
	let win;
	app.on("second-instance", () => {
		if (!win || win.isDestroyed()) return;
		if (win.isMinimized()) win.restore();
		win.show();
		win.focus();
	});
	app.whenReady().then(() => {
		session.defaultSession.setPermissionRequestHandler((_wc, _perm, answer) =>
			answer(false),
		);
		protocol.handle("factory", (req) => {
			const url = new URL(req.url);
			const file = url.pathname === "/" ? "/index.html" : url.pathname;
			if (
				req.method !== "GET" ||
				url.host !== "desktop" ||
				!/^\/(?:index\.html|factory-files\.json|factory\.webmanifest|factory-\d+\.png|assets\/[\w.-]+\.(?:js|css))$/.test(
					file,
				)
			)
				return new Response(null, { status: 404 });
			return net.fetch(pathToFileURL(join(__dirname, "web", file)).href);
		});
		win = new BrowserWindow({
			width: 1100,
			height: 760,
			autoHideMenuBar: true,
			backgroundColor: "#040a1f",
			webPreferences: {
				sandbox: true,
				contextIsolation: true,
				nodeIntegration: false,
				webSecurity: true,
			},
		});
		win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
		win.webContents.on("will-navigate", (event) => event.preventDefault());
		win.loadURL("factory://desktop/");
	});
	app.on("window-all-closed", () => app.quit());
}

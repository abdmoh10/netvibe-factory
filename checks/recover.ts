import { readFileSync } from "node:fs";
import { restoreCopy } from "./recovery";

const [file, destination] = process.argv.slice(2);
if (!file || !destination || process.stdin.isTTY)
	throw Error(
		"Provide backup and new SQLite file paths. Pipe the password through stdin.",
	);
const password = readFileSync(0, "utf8").replace(/\r?\n$/, "");
console.log(
	await restoreCopy(new Uint8Array(readFileSync(file)), password, destination),
);

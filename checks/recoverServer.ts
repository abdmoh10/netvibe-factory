import { readFileSync } from "node:fs";
import { recoverServer } from "./serverRecovery";

const [source, file, destination] = process.argv.slice(2);
if (!source || !file || !destination || process.stdin.isTTY)
	throw Error(
		"Supply source, encrypted file and new local database. Pipe the key via stdin.",
	);
const key = readFileSync(0, "utf8").trim();
console.log(
	await recoverServer(
		new Uint8Array(readFileSync(file)),
		key,
		source,
		destination,
	),
);

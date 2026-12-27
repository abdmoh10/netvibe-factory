import { readFileSync } from "node:fs";
import { recoverCopies, recoverServer } from "./serverRecovery";

const [source, file, destination, replica, expected, ...extra] =
	process.argv.slice(2);
if (extra.length || (replica !== undefined && (!replica || !expected)))
	throw Error(
		"Supply a replica filename or --at followed by the expected UTC time",
	);
if (!source || !file || !destination || process.stdin.isTTY)
	throw Error(
		"Supply source, encrypted file and new local database. Pipe the key via stdin.",
	);
const key = readFileSync(0, "utf8").trim();
console.log(
	replica && replica !== "--at" && expected
		? await recoverCopies(
				source,
				key,
				expected,
				destination,
				() => new Uint8Array(readFileSync(file)),
				() => new Uint8Array(readFileSync(replica)),
			)
		: await recoverServer(
				new Uint8Array(readFileSync(file)),
				key,
				source,
				destination,
				expected,
			),
);

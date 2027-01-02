import { getApp, initializeApp, deleteApp } from "@firebase/app";
import {
	initializeAuth,
	inMemoryPersistence,
	createUserWithEmailAndPassword,
} from "@firebase/auth";
import { staffAddress } from "./staffLogin";

// Keep the owner signed in. Never persist a staff credential on their device.
export async function createStaff(username: string, password: string) {
	const email = staffAddress(username);
	if (password.length < 12 || password.length > 128)
		throw Error("staffPassword");
	const app = initializeApp(getApp().options, "staff-" + crypto.randomUUID());
	try {
		const auth = initializeAuth(app, { persistence: inMemoryPersistence });
		const { user } = await createUserWithEmailAndPassword(
			auth,
			email,
			password,
		);
		return await user.getIdToken();
	} finally {
		await deleteApp(app);
	}
}

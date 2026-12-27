module.exports = async function failNextDeviceWrite(page) {
	await page.evaluate(() => {
		const original = IDBObjectStore.prototype.put;
		IDBObjectStore.prototype.put = function (...args) {
			if (this.name === "slot") {
				IDBObjectStore.prototype.put = original;
				throw new DOMException(
					"Synthetic storage pressure",
					"QuotaExceededError",
				);
			}
			return original.apply(this, args);
		};
	});
};

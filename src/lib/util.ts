export function isObject(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Keeps each key's request for as long as the page is open, shared by every
 * caller. A failed request is forgotten, so the next call tries again.
 */
export function cached<K, V>(load: (key: K) => Promise<V>, keyOf: (key: K) => string = String): (key: K) => Promise<V> {
	const requests = new Map<string, Promise<V>>();
	return key => {
		const id = keyOf(key);
		let request = requests.get(id);
		if (!request) {
			request = load(key);
			requests.set(id, request);
			request.catch(() => requests.delete(id));
		}
		return request;
	};
}

export const positionKey = ({ chapter, verse }: { chapter: number; verse: number }) => `${chapter}:${verse}`;

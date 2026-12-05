export interface Settings {
	intervalSeconds: number
	showToasts: boolean
}

export const DefaultSettings: Settings = {
	intervalSeconds: 8,
	showToasts: true,
}

export const MinIntervalSeconds = 5
export const MaxIntervalSeconds = 20

export function clampIntervalSeconds(value: unknown): number {
	const seconds = typeof value === 'number' ? value : Number(value)

	if (!Number.isFinite(seconds)) return DefaultSettings.intervalSeconds

	return Math.min(
		MaxIntervalSeconds,
		Math.max(MinIntervalSeconds, Math.round(seconds)),
	)
}

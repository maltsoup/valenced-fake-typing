import Page from '@valenced/components/Page'
import TableRowAssetIcon from '@valenced/components/TableRowAssetIcon'
import { Design } from '@valenced/discord/design'
import {
	clampIntervalSeconds,
	DefaultSettings,
	MaxIntervalSeconds,
	MinIntervalSeconds,
} from './shared'
import type { PluginSettingsComponent } from '@valenced/plugins/types'
import type { ComponentProps } from 'react'
import type { Settings } from './shared'

const { Slider, Stack, TableRow, TableRowGroup, TableSwitchRow, Text } = Design

type SettingsComponentProps = ComponentProps<
	PluginSettingsComponent<{ jsonStorage: Settings }>
>

export default function SettingsComponent({
	api: { jsonStorage: storage },
}: SettingsComponentProps) {
	const settings = { ...DefaultSettings, ...storage.use() }
	const intervalSeconds = clampIntervalSeconds(settings.intervalSeconds)

	return (
		<Page>
			<Stack spacing={24}>
				<TableRowGroup
					title="Typing Loop"
					description="Configure the typing indicator that the chat bar button repeats."
				>
					<TableRow
						icon={<TableRowAssetIcon name="RetryIcon" />}
						label="Repeat every"
						trailing={
							<TableRow.TrailingText text={`${intervalSeconds}s`} />
						}
						subLabel={
							<Slider
								minimumValue={MinIntervalSeconds}
								maximumValue={MaxIntervalSeconds}
								step={1}
								value={intervalSeconds}
								onValueChange={intervalSeconds =>
									storage.set({ intervalSeconds })
								}
								startIcon={
									<TableRow.TrailingText
										text={`${MinIntervalSeconds}s`}
									/>
								}
								endIcon={
									<TableRow.TrailingText
										text={`${MaxIntervalSeconds}s`}
									/>
								}
							/>
						}
					/>
					<TableSwitchRow
						icon={<TableRowAssetIcon name="BellIcon" />}
						label="Status notifications"
						subLabel="Show a toast when the loop starts or stops. Errors are always shown."
						value={settings.showToasts}
						onValueChange={showToasts =>
							storage.set({ showToasts })
						}
					/>
				</TableRowGroup>
				<Text variant="text-sm/normal" color="text-muted">
					Typing indicators expire after about 10 seconds. Intervals
					longer than that may leave short gaps.
				</Text>
			</Stack>
		</Page>
	)
}

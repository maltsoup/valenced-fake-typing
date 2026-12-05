import { ToastActionCreators } from '@valenced/discord/actions'
import { Tokens } from '@valenced/discord/common/tokens'
import { Design } from '@valenced/discord/design'
import { Stores } from '@valenced/discord/flux'
import {
	getModuleWithImportedPath,
	lookupModuleWithImportedPath,
} from '@valenced/discord/utils/modules/finders'
import { lookupModule } from '@valenced/modules/finders'
import { withProps } from '@valenced/modules/finders/filters'
import { after } from '@valenced/patcher'
import { lookupGeneratedIconComponent } from '@valenced/utils/discord'
import { proxify } from '@valenced/utils/proxy'
import { findInReactFiber } from '@valenced/utils/react'
import { useEffect, useState } from 'react'
import { View } from 'react-native'
import SettingsComponent from './settings'
import { clampIntervalSeconds, DefaultSettings } from './shared'
import type { JsonStorage } from '@valenced/json-storage'
import type { DiscordModules } from '@valenced/discord/types'
import type { FC, MemoExoticComponent, ReactElement, ReactNode } from 'react'
import type { ImageStyle, StyleProp } from 'react-native'
import type { Settings } from './shared'

const ChatInputRightActionsPath =
	'modules/chat_input/native/action_buttons/ChatInputRightActions.tsx'
const ChatInputActionButtonPath =
	'modules/chat_input/native/action_buttons/ChatInputActionButton.tsx'

let storage: JsonStorage<Settings>

// Runtime state of the loop. It is intentionally not persisted: the loop
// belongs to the channel that was open when it was started.
let loopChannelId: string | undefined
let loopTimer: ReturnType<typeof setTimeout> | undefined
let loopGeneration = 0
const loopListeners = new Set<() => void>()

export default plugin<{ jsonStorage: Settings }>({
	jsonStorage: {
		load: true,
		default: DefaultSettings,
	},
	start({ cleanup, jsonStorage }) {
		storage = jsonStorage

		cleanup(stopLoop)
		cleanup(
			getModuleWithImportedPath<{ default: MemoExoticComponent<FC> }>(
				ChatInputRightActionsPath,
				({ default: ChatInputRightActions }) => {
					cleanup(
						after(ChatInputRightActions, 'type', tree =>
							insertButton(tree as ReactElement),
						),
					)
				},
			),
		)
	},
	SettingsComponent,
})

function insertButton(tree: ReactElement) {
	const node = findInReactFiber(
		tree,
		(node): node is { props: { children: ReactNode[] } } =>
			Array.isArray(node.props?.children),
	)
	if (!node) return tree

	const { children } = node.props
	const index = children.indexOf(button)
	if (index !== -1) children.splice(index, 1)

	// Right side: next to the other action buttons, before the emoji button
	children.unshift(button)

	return tree
}

// Same element every render, so it can be found again in cached trees
const button = <FakeTypingButton key="fake-typing" />

function FakeTypingButton() {
	const KeyboardIcon = lookupGeneratedIconComponent('KeyboardIcon')!
	const loopChannel = useLoopChannel()
	const active =
		loopChannel !== undefined && loopChannel === getSelectedChannelId()
	const [ChatInputActionButton, setChatInputActionButton] = useState(
		() =>
			lookupModuleWithImportedPath<ChatInputActionButtonModule>(
				ChatInputActionButtonPath,
			)[0]?.default,
	)

	// Discord requires it inline, so it may not be initialized on first render
	useEffect(() => {
		if (ChatInputActionButton) return

		return getModuleWithImportedPath<ChatInputActionButtonModule>(
			ChatInputActionButtonPath,
			({ default: Button }) => setChatInputActionButton(() => Button),
		)
	}, [ChatInputActionButton])

	if (!ChatInputActionButton) return null

	return (
		<ChatInputActionButton
			accessibilityLabel={
				active ? 'Stop typing loop' : 'Start typing loop'
			}
			accessibilityState={{ checked: active }}
			IconComponent={props => (
				<TypingButtonIcon {...props} active={active} />
			)}
			onPress={() => {
				void toggleLoop(KeyboardIcon)
			}}
		/>
	)
}

function useLoopChannel(): string | undefined {
	const [channel, setChannel] = useState(loopChannelId)

	useEffect(() => {
		const update = () => setChannel(loopChannelId)
		update()
		loopListeners.add(update)

		return () => {
			loopListeners.delete(update)
		}
	}, [])

	return channel
}

function notifyLoop() {
	for (const listener of loopListeners) listener()
}

function toggleLoop(icon: DiscordModules.Components.BaseIconImage) {
	const channelId = getSelectedChannelId()

	if (!channelId) {
		showToast(icon, 'Open a channel first', 'critical')
		return
	}

	if (loopChannelId === channelId) {
		stopLoop()
		if (showToasts()) showToast(icon, 'Typing loop stopped')
		return
	}

	if (loopChannelId) stopLoop()

	startLoop(channelId, icon)
}

function startLoop(
	channelId: string,
	icon: DiscordModules.Components.BaseIconImage,
) {
	loopGeneration += 1
	loopChannelId = channelId
	clearLoopTimer()
	notifyLoop()

	void runLoopTick(loopGeneration, channelId, icon, true)
}

function stopLoop(): boolean {
	const channelId = loopChannelId
	const wasActive = channelId !== undefined

	loopGeneration += 1
	loopChannelId = undefined
	clearLoopTimer()

	if (wasActive) {
		if (channelId) stopTypingIndicator(channelId)
		notifyLoop()
	}

	return wasActive
}

function clearLoopTimer() {
	if (loopTimer === undefined) return

	clearTimeout(loopTimer)
	loopTimer = undefined
}

async function runLoopTick(
	generation: number,
	channelId: string,
	icon: DiscordModules.Components.BaseIconImage,
	first: boolean,
) {
	if (generation !== loopGeneration) return

	if (getSelectedChannelId() !== channelId) {
		if (stopLoop() && showToasts()) {
			showToast(icon, 'Typing loop stopped: channel changed')
		}
		return
	}

	const sent = await sendTyping(channelId)
	if (generation !== loopGeneration) return

	if (!sent) {
		stopLoop()
		showToast(icon, 'Could not send typing indicator', 'critical')
		return
	}

	if (first && showToasts()) showToast(icon, 'Typing loop started')

	const intervalMs =
		clampIntervalSeconds(
			(storage?.cache as Partial<Settings> | undefined)?.intervalSeconds,
		) * 1_000

	loopTimer = setTimeout(() => {
		void runLoopTick(generation, channelId, icon, false)
	}, intervalMs)
}

function getSelectedChannelId(): string | undefined {
	return (
		Stores.SelectedChannelStore as unknown as {
			getChannelId(): string | undefined
		}
	).getChannelId()
}

function showToasts(): boolean {
	return (
		(storage?.cache as Partial<Settings> | undefined)?.showToasts ??
		DefaultSettings.showToasts
	)
}

function showToast(
	icon: DiscordModules.Components.BaseIconImage,
	text: string,
	variant: 'default' | 'critical' = 'default',
) {
	ToastActionCreators.open(`VALENCED_FAKE_TYPING_${Date.now()}`, {
		icon,
		text,
		variant,
	})
}

function sendTyping(channelId: string): Promise<boolean> {
	try {
		const action = findTypingAction()
		if (!action) return Promise.resolve(false)

		return Promise.resolve(
			action.startTyping.call(action.owner, channelId),
		).then(
			() => true,
			() => false,
		)
	} catch {
		return Promise.resolve(false)
	}
}

function stopTypingIndicator(channelId: string) {
	try {
		const action = findTypingAction()
		if (!action?.stopTyping) return

		Promise.resolve(
			action.stopTyping.call(action.owner, channelId),
		).catch(() => {})
	} catch {
		// The indicator also expires on its own.
	}
}

interface TypingAction {
	owner: unknown
	startTyping: StartTypingFn
	stopTyping?: StartTypingFn
}

function findTypingAction(): TypingAction | undefined {
	// Requiring both props avoids matching a component that merely has a
	// `startTyping` prop.
	const candidates = [
		lookupModule(
			withProps<TypingActions>('startTyping', 'stopTyping'),
		)[0],
		lookupModule(withProps<TypingActions>('startTyping'))[0],
	]

	for (const exports of candidates) {
		if (!exports) continue

		if (typeof exports.startTyping === 'function') {
			return {
				owner: exports,
				startTyping: exports.startTyping,
				stopTyping:
					typeof exports.stopTyping === 'function'
						? exports.stopTyping
						: undefined,
			}
		}

		if (typeof exports.default?.startTyping === 'function') {
			return {
				owner: exports.default,
				startTyping: exports.default.startTyping,
				stopTyping:
					typeof exports.default.stopTyping === 'function'
						? exports.default.stopTyping
						: undefined,
			}
		}
	}

	return undefined
}

type StartTypingFn = (channelId: string) => unknown

interface TypingActions {
	startTyping?: StartTypingFn
	stopTyping?: StartTypingFn
	default?: {
		startTyping?: StartTypingFn
		stopTyping?: StartTypingFn
	}
}

function TypingButtonIcon(props: IconProps & { active: boolean }) {
	const styles = useStyles()
	const KeyboardIcon = lookupGeneratedIconComponent('KeyboardIcon')!

	if (!props.active) return <KeyboardIcon style={props.style} />

	return (
		<View>
			<KeyboardIcon style={props.style} />
			<View style={styles.dot} />
		</View>
	)
}

const DotSize = 7

const useStyles = proxify(() =>
	Design.createStyles({
		dot: {
			position: 'absolute',
			top: 0,
			right: 0,
			width: DotSize,
			height: DotSize,
			borderRadius: DotSize / 2,
			backgroundColor: '#23A55A',
			borderWidth: 1.5,
			borderColor:
				Tokens.default.colors.MOBILE_CHATINPUT_BACKGROUND_DEFAULT,
		},
	}),
)

// Also gets size: 'custom', which BaseIconImage's types don't list
interface IconProps {
	style: StyleProp<ImageStyle>
}

interface ChatInputActionButtonModule {
	default: FC<ChatInputActionButtonProps>
}

interface ChatInputActionButtonProps {
	accessibilityLabel: string
	accessibilityState?: { checked?: boolean }
	IconComponent: FC<IconProps>
	onPress(): void
}

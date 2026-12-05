import { ToastActionCreators } from '@valenced/discord/actions'
import { Stores } from '@valenced/discord/flux'
import {
	getModuleWithImportedPath,
	lookupModuleWithImportedPath,
} from '@valenced/discord/utils/modules/finders'
import { lookupModule } from '@valenced/modules/finders'
import { withProps } from '@valenced/modules/finders/filters'
import { after } from '@valenced/patcher'
import { lookupGeneratedIconComponent } from '@valenced/utils/discord'
import { findInReactFiber } from '@valenced/utils/react'
import { useEffect, useState } from 'react'
import type { DiscordModules } from '@valenced/discord/types'
import type { FC, MemoExoticComponent, ReactElement, ReactNode } from 'react'

const ChatInputRightActionsPath =
	'modules/chat_input/native/action_buttons/ChatInputRightActions.tsx'
const ChatInputActionButtonPath =
	'modules/chat_input/native/action_buttons/ChatInputActionButton.tsx'

// Discord throttles typing requests itself; this only guards double taps.
const TypingCooldownMs = 3_000

let lastTypingAt = 0

// Same element every render, so it can be found again in cached trees
const button = <FakeTypingButton key="fake-typing" />

export default plugin({
	start({ cleanup }) {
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

function FakeTypingButton() {
	const KeyboardIcon = lookupGeneratedIconComponent('KeyboardIcon')!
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
			accessibilityLabel="Send typing indicator"
			IconComponent={KeyboardIcon}
			onPress={() => {
				void handlePress(KeyboardIcon)
			}}
		/>
	)
}

async function handlePress(icon: DiscordModules.Components.BaseIconImage) {
	const channelId = (
		Stores.SelectedChannelStore as unknown as {
			getChannelId(): string | undefined
		}
	).getChannelId()

	if (!channelId) {
		showToast(icon, 'Open a channel first', 'critical')
		return
	}

	if (Date.now() - lastTypingAt < TypingCooldownMs) {
		showToast(icon, 'Typing indicator already sent')
		return
	}

	lastTypingAt = Date.now()

	if (await sendTyping(channelId)) {
		showToast(icon, 'Typing indicator sent')
	} else {
		lastTypingAt = 0
		showToast(icon, 'Could not send typing indicator', 'critical')
	}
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
	const action = findTypingAction()
	if (!action) return Promise.resolve(false)

	try {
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

interface TypingAction {
	owner: unknown
	startTyping: StartTypingFn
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
			return { owner: exports, startTyping: exports.startTyping }
		}

		if (typeof exports.default?.startTyping === 'function') {
			return {
				owner: exports.default,
				startTyping: exports.default.startTyping,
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
	}
}

interface ChatInputActionButtonModule {
	default: FC<ChatInputActionButtonProps>
}

interface ChatInputActionButtonProps {
	accessibilityLabel: string
	accessibilityState?: { checked?: boolean }
	IconComponent: DiscordModules.Components.BaseIconImage
	onPress(): void
}

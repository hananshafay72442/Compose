import RoomPicturePicker from './avatars/RoomPicturePicker';
import { roomTypes, roomType } from './avatars/roomPictures';
import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { createRoom } from './roomApi'
import RoomPermissionFields from './RoomPermissionFields'
import styles from './Room.module.css'

// Match the server's defaults. Only explicit choices are sent on creation.
const defaultPermissions = {
    messagingMode: 'all',
    eventCreationMode: 'all',
    videoSharingMode: 'admins',
    whiteboardMode: 'all',
    allowUploads: true,
    requireUploadApproval: false,
    membersCanCreateGroups: false,
    allowJoining: true,
    requireJoinApproval: false,
    uploadLimitMb: null,
}

/**
 * Create-room page.
 *
 * Props (all optional):
 * - apiBase:    base URL of the room API (default: "/api")
 * - redirectTo: function receiving the created room, returns the path to open
 * - onCreated:  callback receiving the created room
 */
export default function RoomCreate({
	apiBase = '/api',
	redirectTo = (room) => `/dashboard/rooms/${room.token}`,
	onCreated,
}) {
	const navigate = useNavigate()

	const [values, setValues] = useState({
		roomName: '',
		description: '',
		preset: 'general',
        avatar: null,
	})
	const [status, setStatus] = useState('idle') // idle | submitting
	const [error, setError] = useState('')
    const [permissionDraft, setPermissionDraft] = useState({})
    const permissions = { ...defaultPermissions, whiteboardEnabled: values.preset === 'project', ...permissionDraft }

	function handleChange(event) {
		setValues((previous) => ({
			...previous,
			[event.target.name]: event.target.value,
		}))
	}

	async function handleSubmit(event) {
		event.preventDefault()
        if (status === 'submitting') return
		setStatus('submitting')
		setError('')

		try {
			const room = await createRoom({ ...values, settings: permissionDraft }, { baseUrl: apiBase })
			onCreated?.(room)
			navigate(redirectTo(room), { state: { room } })
		} catch (err) {
			setError(err.message || 'Something went wrong. Please try again.')
			setStatus('idle')
		}
	}

	return (
		<section className={styles.roomApp}>
			<div className={styles.roomCard}>
                <Link to="/dashboard/rooms" className={styles.backLink}>← Your rooms</Link>
				<header className={styles.roomHeader}>
					<p className={styles.roomEyebrow}>New workspace</p>
					<h1>Create a room</h1>
					<p className={styles.roomMuted}>
						Give your group a name and a purpose. We&apos;ll generate a 6-digit
						token so others can join.
					</p>
				</header>

				<form
					onSubmit={handleSubmit}
					className={styles.roomForm}
					aria-busy={status === 'submitting'}
				>
					<label className={styles.roomField} htmlFor="roomName">
						<span>Room name</span>
						<input
							type="text"
							name="roomName"
							id="roomName"
							placeholder="e.g. Software Engineering Project"
							maxLength={60}
							onChange={handleChange}
							value={values.roomName}
							required
						/>
					</label>

					<label className={styles.roomField} htmlFor="description">
						<span>Description</span>
						<textarea
							name="description"
							id="description"
							placeholder="What is this room about? (optional)"
							maxLength={200}
							rows={3}
							onChange={handleChange}
							value={values.description}
						/>
					</label>

					<label className={styles.roomField} htmlFor="preset">
						<span>Purpose</span>
						<select
							name="preset"
							id="preset"
							onChange={handleChange}
							value={values.preset}
						>
							{roomTypes.map(type => <option key={type.value} value={type.value}>{type.label}</option>)}
						</select>
					</label>

                    <p className={styles.roomMuted}>{roomType(values.preset).description}</p>
                    <RoomPicturePicker value={values.avatar} preset={values.preset} disabled={status === 'submitting'}
                        onChange={avatar => setValues(current => ({ ...current, avatar }))} />

                    <details className={styles.roomAdvancedOptions} onInvalid={event => { event.currentTarget.open = true }}>
                        <summary>Advanced options</summary>
                        <div className={styles.roomAdvancedFields}>
                            <RoomPermissionFields settings={permissions} disabled={status === 'submitting'}
                                onChange={(key, value) => setPermissionDraft(current => ({ ...current, [key]: value }))} />
                        </div>
                    </details>

					{error && (
						<p className={styles.roomAlert} role="alert">
							{error}
						</p>
					)}

					<button
						type="submit"
						className={styles.roomBtn}
						disabled={status === 'submitting'}
					>
						<span>{status === 'submitting' ? 'Creating…' : 'Create room'}</span>
						<span className={styles.roomBtnArrow} aria-hidden="true">
							→
						</span>
					</button>
				</form>
			</div>
		</section>
	)
}

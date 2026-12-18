import DrawChat from '../whiteboard/assistant/DrawChat';
import { useState } from 'react';
import Modal from '../../components/Modal';
import { RoomIcon } from '../rooms/RoomIdentity';
import BoardZoom from '../whiteboard/BoardZoom';
import Menu from '../whiteboard/NavBar/Menu';
import WhiteboardV2 from '../whiteboard/WhiteboardV2';
import { BoardProvider, useBoard } from '../whiteboard/context/BoardContext';
import { ToolProvider } from '../whiteboard/context/ToolContext';
import '../whiteboard/whiteboard.css';
import styles from './Meeting.module.css';

function MeetingCanvas({ autoFit, room, socket }) {
    const { board, connection, elements, clear, problem, fatalError, saving } = useBoard();
    const [confirm, setConfirm] = useState(false);
    const [clearing, setClearing] = useState(false);
    const [error, setError] = useState('');

    async function clearBoard() {
        setClearing(true);
        setError('');
        try {
            await clear();
            setConfirm(false);
        } catch (failure) {
            setError(failure.message);
        } finally {
            setClearing(false);
        }
    }

    return <div className="app">
        {board && <WhiteboardV2 adaptiveInk />}
        <header className="board-header">
            <div className="board-name">
                <span className={styles.boardMark}><RoomIcon name="board" size={18} /></span>
                <div><h1>Meeting whiteboard</h1><p className={styles.boardCaption}>Clears when the meeting ends</p></div>
            </div>
            <div className="board-actions">
                <button type="button" className={styles.boardClear} disabled={connection !== 'live' || !elements.length || saving}
                    onClick={() => { setError(''); setConfirm(true); }}>Clear board</button>
            </div>
        </header>
        {board && <>
            <Menu />
            {connection === "live" && <DrawChat meetingSocket={socket} endpoint={`/room/${encodeURIComponent(room.token)}/whiteboards/meeting/suggest`} />}
            <BoardZoom fitControl autoFit={autoFit} />
        </>}
        {(problem || (connection !== 'live' && board)) && <p className="board-notice" role="status">
            {problem || 'Reconnecting to the whiteboard…'}
        </p>}
        {!board && <div className="load-card" role={fatalError ? 'alert' : 'status'}>
            {fatalError || 'Opening whiteboard…'}
        </div>}
        {confirm && <Modal title="Clear meeting whiteboard?" busy={clearing} onClose={() => setConfirm(false)}
            className={styles.meetingDialog}>
            <p className={styles.dialogText}>This clears the board for everyone in the meeting.</p>
            {error && <p className={styles.feedback} role="alert">{error}</p>}
            <div className={styles.dialogActions}>
                <button type="button" className={styles.dialogQuiet} disabled={clearing} onClick={() => setConfirm(false)}>Cancel</button>
                <button type="button" className={styles.dialogDanger} disabled={clearing} onClick={clearBoard}>
                    {clearing ? 'Clearing…' : 'Clear board'}
                </button>
            </div>
        </Modal>}
    </div>;
}

export default function MeetingBoard({ room, socket, active, autoFit }) {
    return <BoardProvider room={room} meetingSocket={socket}>
        <ToolProvider>
            {active && <div className={`compose-whiteboard ${styles.meetingCanvas}`}><MeetingCanvas autoFit={autoFit} room={room} socket={socket} /></div>}
        </ToolProvider>
    </BoardProvider>;
}

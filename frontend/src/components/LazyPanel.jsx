import { Component, Suspense } from 'react';
import Skeleton from './Skeleton';
import styles from './LazyPanel.module.css';

class PanelBoundary extends Component {
    state = { error: null };

    static getDerivedStateFromError(error) {
        return { error };
    }

    render() {
        if (this.state.error) {
            return <section className={styles.errorCard} role="alert">
                <h2>This section could not load</h2>
                <p>The app may have updated, or your connection was interrupted. Reload to get the latest version.</p>
                <button type="button" onClick={() => window.location.reload()}>Reload page</button>
            </section>;
        }
        return this.props.children;
    }
}

export default function LazyPanel({ children, resetKey }) {
    return <PanelBoundary key={resetKey}>
        <Suspense fallback={<Skeleton kind="workspace" />}>{children}</Suspense>
    </PanelBoundary>;
}

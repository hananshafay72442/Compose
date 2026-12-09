export default function AddIcon({ size = 20 }) {
    return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <rect x="1" y="1" width="22" height="22" rx="6" fill="currentColor" fillOpacity=".16" stroke="none" />
        <path d="M12 7v10M7 12h10" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
    </svg>;
}

export default function ComposeIcon() {
    return (
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" width="28" height="28" role="img" aria-label="Compose" >
            <title>Compose</title>
            {/* <rect width="16" height="16" rx="4" fill="#302664"/> */}
            <path fill="var(--brand-top, #6452eb)" d="m3 5 3-3h5l2 2-2 2-1-1H7L5 7Z"/>
            <path fill="var(--brand-spine, #332782)" d="m2.5 6 2 2v1l-2 2Z"/>
            <path fill="var(--brand-base, #9182f5)" d="m3 12 2-2 2 1h3l1-1 2 2-2 2H6Z"/>
        </svg>
    );
}
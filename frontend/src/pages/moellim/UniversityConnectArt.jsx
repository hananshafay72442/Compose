import styles from './UniversityConnect.module.css';

export default function UniversityConnectArt() {
    return <div className={styles.directoryArt}>
        <svg viewBox="0 0 480 220" aria-hidden="true" focusable="false">
            <path d="M85 180a99 99 0 0 1 198 0Z" className={styles.artWash} />
            <path d="M65 180a119 119 0 0 1 238 0" className={styles.artOrbit} />
            <path d="M46 184h388M71 114h-18m9 8H48m368-66h17m-25 8h19" className={styles.artLine} />
            <circle cx="335" cy="41" r="4" className={styles.artLine} />
            <circle cx="108" cy="53" r="3" className={styles.artLine} />

            <path d="M100 96h168v77H100z" className={styles.artFrame} />
            <path d="M89 94l95-44 95 44v10H89z" className={styles.artFrame} />
            <path d="m108 91 76-34 76 34" className={styles.artLine} />
            <circle cx="184" cy="79" r="6" className={styles.artTint} />
            <path d="M116 104h13v64h-13zm28 0h13v64h-13zm67 0h13v64h-13zm28 0h13v64h-13z" className={styles.artTint} />
            <path d="M171 168v-31a13 13 0 0 1 26 0v31z" className={styles.artTint} />
            <path d="M98 168h171v8H98zm-10 8h191v8H88z" className={styles.artFrame} />

            <rect x="270" y="86" width="132" height="104" rx="13" className={styles.artShadow} />
            <rect x="262" y="79" width="132" height="104" rx="13" className={styles.artFrame} />
            <path d="M262 107h132m-104-34v15m76-15v15" className={styles.artLine} />
            <g className={styles.artTint}>
                <rect x="277" y="121" width="18" height="15" rx="3" />
                <rect x="304" y="121" width="18" height="15" rx="3" />
                <rect x="331" y="121" width="18" height="15" rx="3" />
                <rect x="358" y="121" width="18" height="15" rx="3" />
                <rect x="277" y="146" width="18" height="15" rx="3" />
                <rect x="304" y="146" width="18" height="15" rx="3" />
                <rect x="358" y="146" width="18" height="15" rx="3" />
            </g>
            <rect x="331" y="146" width="18" height="15" rx="3" className={styles.artAccent} />
            <path d="m336 153 3 3 5-5" className={styles.artCheck} />
        </svg>
    </div>;
}

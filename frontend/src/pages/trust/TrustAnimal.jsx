import { useId } from 'react';
import styles from './Trust.module.css';

// Original vector illustrations: an otter collecting ideas and an owl guarding a letter.
export default function TrustAnimal({ feedback = false }) {
    const id = useId();
    return <svg className={styles.animal} viewBox="0 0 400 300" aria-hidden="true" focusable="false">
        <defs><linearGradient id={id} x2="0.8" y2="1"><stop stopColor="var(--accent-soft)"/><stop offset="1" stopColor="var(--surface)"/></linearGradient></defs>
        <path d="M53 213C7 137 73 45 164 53c71-43 174 0 177 84 41 83-37 129-119 119-85 23-141 11-169-43Z" fill={`url(#${id})`}/>
        <ellipse cx="204" cy="269" rx="121" ry="10" fill="var(--accent)" opacity=".12"/>
        <g className={styles.animalBody} stroke="#302c43" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
        {feedback ? <>
            <path d="M271 222c78 29 79-51 39-52 25 25-5 37-35 18" fill="#84675b"/>
            <path d="M129 236c-5-60 7-115 70-119 65-3 93 46 80 121Z" fill="#9b7866"/>
            <ellipse cx="199" cy="199" rx="52" ry="60" fill="#ead5b7"/>
            <circle cx="143" cy="89" r="21" fill="#9b7866"/><circle cx="255" cy="89" r="21" fill="#9b7866"/>
            <path d="M135 87c7-53 123-54 131 1 19 71-20 94-66 94-49 0-86-25-65-95Z" fill="#9b7866"/>
            <path d="M146 124c6-30 40-26 54-9 15-17 50-21 56 9-1 28-30 44-56 43-25 0-51-16-54-43Z" fill="#f2dfc4"/>
            <g className={styles.animalEyes} fill="#302c43" stroke="none"><ellipse cx="169" cy="111" rx="5" ry="7"/><ellipse cx="231" cy="111" rx="5" ry="7"/></g>
            <path d="m191 130 9 8 10-8Z" fill="#302c43"/><path d="M200 139v8m-11 0q11 9 22 0" fill="none"/>
            <path d="m147 138-24-4m24 13-25 3m130-12 24-4m-24 13 25 3" opacity=".5"/>
        </> : <>
            <path d="m121 91-5-52 54 29q30-10 61 0l52-29-5 54c39 79 17 154-78 159-93 0-117-76-79-161Z" fill="#8274b1"/>
            <path d="M142 155q58-27 116 0l-9 88q-49 30-98 0Z" fill="#ded6ed"/>
            <path d="M119 110c-5-64 75-64 81-13 6-51 86-51 81 13-1 57-73 64-81 20-8 44-80 37-81-20Z" fill="#f6eddf"/>
            <g className={styles.animalEyes} fill="#302c43" stroke="none"><ellipse cx="161" cy="109" rx="8" ry="12"/><ellipse cx="239" cy="109" rx="8" ry="12"/></g>
            <path d="m190 130 10 18 10-18" fill="#e4b16e"/>
            <path d="M123 161q-32 59 23 81m131-81q32 59-23 81" fill="#8274b1"/>
        </>}
        <path d="M148 197h105v64H148Z" fill="var(--surface)"/><path d="m148 197 52 37 53-37m-105 64 36-34m69 34-36-34" fill="none" stroke="var(--accent)"/>
        {feedback ? <path d="M122 184q-15 18 18 35m136-35q15 18-18 35" fill="none" stroke="#9b7866" strokeWidth="17"/> : null}
        <path d="m158 268 13-7 13 7m34 0 13-7 13 7" fill="none"/>
        </g>
        <g className={styles.idea} fill="var(--accent-soft)" stroke="var(--accent-strong)" strokeWidth="2"><path d="M297 44h61v45h-32l-15 13V89h-14Z"/><path d="M309 59h36m-36 12h24"/></g>
        <g fill="var(--accent)" opacity=".45"><circle cx="75" cy="112" r="5"/><path d="M77 195v14m-7-7h14M302 126v12m-6-6h12" stroke="var(--accent)" strokeWidth="2"/></g>
    </svg>;
}

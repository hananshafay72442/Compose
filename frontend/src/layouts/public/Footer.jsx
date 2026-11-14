import { useRef } from 'react';
import styles from './Footer.module.css'

export default function Footer() {
    
    return(
        <footer className={styles.footer}>
            <p>&copy; All Rights Reserved</p>
            <div className={styles.links}>
                <ul>
                    <li><a href="">FAQ</a></li>
                    <li><a href="">Help Center</a></li>
                    <li><a href="">Account</a></li>
                    <li><a href="">Privacy</a></li>
                    <li><a href="">Terms of Use</a></li>
                    <li><a href="">Contact Us</a></li>
                    <li><a href="">How to use</a></li>
                </ul>
            </div>
        </footer>
    );
}
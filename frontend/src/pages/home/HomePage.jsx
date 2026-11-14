import styles from "./HomePage.module.css"
import Navbar from "../../layouts/public/Navbar"
import Footer from "../../layouts/public/Footer";
import Hero from "./components/Hero"

function HomePage() {

    return(
        <div className={styles.page}>
            <Navbar></Navbar>
            
            <main className={styles.main}>
                <Hero />
            </main>

            <Footer></Footer>
        </div>
    );
}

export default HomePage
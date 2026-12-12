import ContactScene from "./contact/ContactScene";
import Hero from "./hero/Hero";
import HowItWorks from "./how-it-works/HowItWorks";
import Intro from "./intro/Intro";
import WhatWeDo from "./what-we-do/WhatWeDo";

// Pagina de prezentare: secțiunile în ordinea în care apar pe ecran.
export default function LandingPage() {
    return (
        <>
            <Intro />
            <WhatWeDo hero={<Hero />} />
            <HowItWorks />
            <ContactScene />
        </>
    );
}

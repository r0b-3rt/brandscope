import PageShell from '../../components/layout/PageShell'
import Container from '../../components/layout/Container'
import { home } from '../../content/home'

// Placeholder până facem secțiunile: doar ca să testăm navbar-ul la scroll.
export default function HomePage() {
  return (
    <PageShell>
      <Container className="flex min-h-svh flex-col justify-center gap-stack pt-nav">
        <p className="eyebrow">{home.hero.eyebrow}</p>
        <h1 className="text-display">{home.hero.titleLines.join(' ')}</h1>
        <p className="max-w-2xl text-lead text-paper-dim">{home.hero.lead}</p>
      </Container>
      <div id="cum-functioneaza" className="section-y container-page h-[120svh]"><p className="eyebrow">{home.howItWorks.eyebrow}</p></div>
    </PageShell>
  )
}

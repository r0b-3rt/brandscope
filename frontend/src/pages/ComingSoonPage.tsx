import { Link } from 'react-router-dom'
import PageShell from '../components/layout/PageShell'
import Container from '../components/layout/Container'
import { site } from '../content/site'

export default function ComingSoonPage({ notFound = false }: { notFound?: boolean }) {
  const t = notFound ? site.notFound : site.comingSoon
  return (
    <PageShell>
      <Container className="flex min-h-svh flex-col justify-center gap-4 pt-nav">
        <h1 className="text-h1">{t.title}<span className="text-lime">.</span></h1>
        <p className="max-w-prose text-lead text-paper-dim">{t.body}</p>
        <Link to="/" className="focus-ring w-fit text-lime underline underline-offset-4">{t.back}</Link>
      </Container>
    </PageShell>
  )
}

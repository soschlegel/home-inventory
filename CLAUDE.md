# Hausinventar – Claude-Anweisungen

Maßgeblich sind [AGENTS.md](AGENTS.md) (Befehle, Projektregeln) und der Entwurf in [docs/entwurf.md](docs/entwurf.md).

Vor jedem Commit, nacheinander und ohne Fehler: `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`. Je Paket Version in `package.json` erhöhen und `CHANGELOG.md` ergänzen. Schemaänderungen nur als neue Migration.

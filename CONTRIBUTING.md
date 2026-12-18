# Contributing

Thanks for helping improve the Plotisha Engine components.

## Ground rules

- **Use the API's real names.** Everything the components send must exist in `schema/engine-schema.gql`; `npm run check:schema` enforces it. API changes happen in Plotisha Engine first. This repository only follows them.
- **One implementation.** Map, details and CTA logic live in `@plotisha/engine-core` and `@plotisha/engine-elements`. Framework adapters only wrap them.
- **No new business workflows in the UI.** CTAs submit the API's inquiry types or hand control to the host page (`{ type: "event" }`).
- **Accessibility and mobile are not optional.** Keyboard access, focus handling, labels and the bottom sheet are covered by the browser tests and an axe-core scan.
- **Public names are a contract.** Element, attribute, property, event, CSS property and part names appear in `manifest.json`, which the Agent Skill and the docs depend on. Rename them only in a major version.

## Workflow

```bash
npm install
npm run build && npm test && npm run typecheck
npm run pack:all && npm run examples:install && npx playwright test
npm run manifest            # commit manifest.json when public names change
npm run changeset           # describe your change for the changelog
```

## Reporting security issues

Please email info@plotisha.co.tz instead of opening a public issue.

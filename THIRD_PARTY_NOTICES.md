# Third-party notices

The [Room Ledger license](LICENSE) covers original project material. Each third-party component retains its own terms. The project name and [original logo](TRADEMARKS.md) are separate from the icon library.

## Included material and visual assets

| Material           | Source and use                                                                                                                                             | Included terms                                  |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| GitHub Spec Kit    | [Spec Kit](https://github.com/github/spec-kit) scripts, templates and agent integrations under `.specify` and `.claude`, with project-specific adaptations | [MIT](licenses/spec-kit.txt)                    |
| shadcn/ui          | [shadcn/ui](https://github.com/shadcn-ui/ui) styles and adapted interface components                                                                       | [MIT](licenses/shadcn.txt)                      |
| Lucide and Feather | [Lucide](https://lucide.dev/) icons supplied by `lucide-react`, including icons derived from Feather                                                       | [ISC and MIT](licenses/lucide-feather.txt)      |
| Inter              | [Inter](https://github.com/rsms/inter) typeface supplied through Next.js fonts and Fontsource                                                              | [SIL Open Font License 1.1](licenses/inter.txt) |

## Package dependencies

[package.json](package.json) identifies direct dependencies. [package-lock.json](package-lock.json) records the complete resolved dependency tree including development tools, optional binaries and platform variants. Each package entry specifies its version and declared license. The lockfile is the version-specific inventory for this checkout.

Assistant responses use [react-markdown](https://github.com/remarkjs/react-markdown) ([MIT](licenses/react-markdown.txt)).

The application uses Next.js, React, Base UI, Better Auth, PostgreSQL client libraries, Drizzle ORM, Sharp and other packages. Some platform builds of Sharp include libvips under LGPL terms. Lightning CSS uses MPL terms. Check bundled notices as well as the package metadata because embedded components may have separate terms.

## Preparing a build

1. Install the locked dependencies with `npm ci`. Review license and notice files in the installed packages and the actual build artifacts, including fonts, browser bundles and native libraries.
2. Retain required copyright notices, attribution, license texts and modification notices. Include any required source, source offers or relinking materials for the exact components and versions being distributed.
3. Check distribution permissions for the application separately. This inventory does not authorize distribution of Room Ledger. External services such as Gemini also have their own terms.

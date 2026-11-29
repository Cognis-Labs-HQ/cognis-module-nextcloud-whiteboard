# Documentation and Host Contracts

**Feature Branch:** feature-documentation-core-alignment

## Shared Contributor Structure

Contributor guidance follows the merged X SSO baseline, with module-specific requirements kept in its own section. Authoring scaffolds and documentation validation use the same role-specific structure. XML formatting uses four-space indentation without changing translation values. Route metadata validation requires explicit path and access descriptors; existing module-specific safety checks remain in place.

## Role-Specific Authoring Templates

Contributor scaffolds identify README, USAGE and TECHNICAL in their titles and visible authoring prompts. Each section explains its own audience and required content. Validation rejects unfilled authoring markers in published documentation, including comments and code examples; tests also reject repeated or incorrectly typed template guidance.

## Component-Specific Documentation

The Info, Usage and Technical views describe this module’s actual tasks, setup, public interfaces and operational limits in all four supported languages. Usage includes concrete procedures and expected results; Technical identifies administrator fields, installed command syntax and owned source files. Marketplace links resolve into the same bundle. Validation rejects stock filler and checks documented fields and commands against the manifest and real CLI registration.

## Structured documentation

Info, Usage and Technical are complete localized document families declared by the module manifest. User introductions, practical procedures and current API/configuration contracts have separate views. Strict layout, reference and filename checks run in the standalone suite and CI. Source-file links follow the default branch; changelog labels retain concise commit references.

## Gateway diagnostics

Runtime diagnostics follow the host logging gateway and its output policy. Command reports use terminal streams, and a native-console guard checks module JavaScript, including aliases and computed access. Existing provider ownership, authorization and tutorial completion identities are preserved.

## Descriptive bindings

Syntax-tree naming validation scans JavaScript and TypeScript source, tooling, tests and fixtures without baselines or per-file exemptions. It checks runtime bindings, signature labels, private members, owned composite type names and methods. Conventional short forms remain valid as direct names such as `db`, `this.db`, `args` and LDAP `dn`. Composites expand non-unit abbreviations, including names inherited from upstream: `DatabaseExecutor`, `KeyringDatabaseExecutor`, `createDatabaseExecutor`, `baseDistinguishedName` and `registerStaticDirectory`. Opaque shorthand, numbered placeholders and consumed ignored bindings fail validation. Unused, unexported `_`, `id` and arithmetic `i`/`j`/`k` counters retain their defined roles; generic type parameters, canonical dependency/platform names and public payload keys retain their contracts. Owned API declarations, imports, exports and callers use one consistent name; naming-only aliases, including type aliases, fail validation. Regression fixtures protect the direct/composite distinction and canonical platform APIs. Localized technical manuals, contributor guidance, module versions, lockfiles and packaged hashes are synchronized. Measurement-unit tokens such as `ms`, `sec`, `px`, `rad` and `deg` stay abbreviated inside composites; timing and pixel expansions are restored to forms such as `INVITE_EXPIRY_MS`, `timeoutMs` and `widthPx`. Regression fixtures enforce the unit exception without admitting opaque neighboring words.

## Commits

- [c0dde31](https://github.com/Cognis-Labs-HQ/cognis-module-nextcloud-whiteboard/commit/c0dde315cdeeadec8ff3a04b675bac27cb2c7a10)
- [4ab4b9e](https://github.com/Cognis-Labs-HQ/cognis-module-nextcloud-whiteboard/commit/4ab4b9e56f66725ebbba6e68119315d88746bf83)
- [47e398a](https://github.com/Cognis-Labs-HQ/cognis-module-nextcloud-whiteboard/commit/47e398a31fbdaf984827cc0934102f60ee8b2836)
- [4b2745a](https://github.com/Cognis-Labs-HQ/cognis-module-nextcloud-whiteboard/commit/4b2745a8cbb3be64b2a0079931350cfbea63dadb)
- [33e5b34](https://github.com/Cognis-Labs-HQ/cognis-module-nextcloud-whiteboard/commit/33e5b3468e3ad19a327401320b39864cec12fba1)
- [14b57cf](https://github.com/Cognis-Labs-HQ/cognis-module-nextcloud-whiteboard/commit/14b57cf2c76b2ea638368f7a5a5356b3822d5e9c)
- [b5d12ac](https://github.com/Cognis-Labs-HQ/cognis-module-nextcloud-whiteboard/commit/b5d12ac9acdcda84e6ecbf39f7dd68cbc811528c)
- [aeb4b77](https://github.com/Cognis-Labs-HQ/cognis-module-nextcloud-whiteboard/commit/aeb4b776af9c7e7e41d70da86e4f0d6354a1b366)

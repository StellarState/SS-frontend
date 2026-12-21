# Server vs client components (#876)

Pages (`app/**/page.tsx`) are **server components by default**. Only add
`"use client"` when the page itself needs browser-only behaviour.

## Keep a page on the server when it only

- renders static markup, headings, and links;
- reads route `params` / `searchParams` (await them — they are promises);
- sets the document title via `export const metadata` (not `usePageTitle`);
- renders child components that carry their own `"use client"` boundary.

Interactive state, wallet logic, effects, and event handlers belong in
small client components under `components/`, imported by the server page.
That keeps the page shell out of the shipped JavaScript bundle; only the
interactive islands hydrate.

## A page (or component) needs `"use client"` when it uses

- React state/effects/refs (`useState`, `useEffect`, …);
- browser APIs (`window`, `document`, storage helpers, `navigator`);
- event handlers (`onClick`, `onChange`, …) in the same file;
- client-only hooks (`useRouter`, `useSearchParams`, wallet/auth hooks,
  `useTranslation`, React Query hooks).

## Fetching data

- Public, non-personalised data may be fetched on the server in the page
  and passed down as props.
- Wallet-, auth-, or storage-dependent data stays on the client, inside
  the client component that needs it — never read wallet state or stored
  preferences during server rendering (hydration mismatches).

## Checklist for a new page

1. Start without `"use client"`.
2. Put interactivity in a named client component.
3. Use `metadata` for the title.
4. Await `params`/`searchParams`.
5. Run `npm run lint` and `npx tsc --noEmit`; a server page importing a
   client-only hook fails the build, which is the signal to move that
   code into a client component.

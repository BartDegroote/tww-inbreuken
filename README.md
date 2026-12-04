This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.

### Rijksregisternummers bij afstappingen

Configureer `AFSTAPPING_RRN_SLEUTEL` als geheim dat alleen op de server beschikbaar is
(32 willekeurige bytes als base64url zonder padding). Bewaar de sleutel buiten Git en
buiten de databank, met een veilige back-up: bestaande nummers zijn zonder die sleutel
niet meer leesbaar. Vervang de sleutel niet zonder de bestaande nummers opnieuw te
versleutelen. Activeer dit alleen als de organisatie dit gebruik van het
rijksregisternummer heeft goedgekeurd. Zolang de sleutel ontbreekt, blijft alleen
het RRN-veld uitgeschakeld; de rest van het dossier kan gewoon worden opgeslagen.

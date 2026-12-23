# GB driving licence check letters

[Open the calculator](https://abedegno.github.io/gb-licence-check/)

A small TypeScript implementation of a reconstructed Great Britain driver number checksum. The browser calculator works locally with no analytics, storage or API calls. Use fictional details for examples. Please keep personal identifiers out of issues and pull requests.

**A match only means the two letters agree with this model.** A candidate can pass without ever having been issued. This project is independent of DVLA. It cannot establish identity, entitlement, issue or expiry status. Northern Ireland uses a different numbering system.

## Try it

Use Node.js 22 and npm. Run `npm ci`, then `npm test` and `npm run example`. To preview after building, run `python3 -m http.server 8000 --bind 127.0.0.1 --directory docs` and open http://127.0.0.1:8000/.

```ts
import { generate, check } from './licence.js';

const candidate = generate({
  surname: 'Example', initials: 'QZ', birthDate: '2000-02-29', monthOffset: 0
});
console.log(candidate); // EXAMP002290QZ9GF
console.log(check(candidate)); // { matches: true, discriminator: '9' }
```

See [the runnable example](src/example.ts) and [implementation](src/licence.ts). The checker accepts spaces, hyphens and lowercase. A mismatch returns false in the matches field. Unsupported formats and impossible dates throw errors. Omit the separate issue number.

## How the reconstruction works

Take five surname letters, padding with 9. Put the two-digit month and day between the final two year digits. The female convention adds 50 to the month. Append two initials (9 for an absent middle initial) and the discriminator. Name handling is deliberately limited to basic Latin letters with spaces, hyphens and apostrophes removed. Official spelling, name changes and assigned discriminators can affect the result.

1. Read the 14 characters as unsigned EBCDIC values equivalent to CP037 for uppercase letters and digits.
2. Multiply by 15 down to 2 from left to right and sum the products.
3. Take the least nonnegative residue of the negative sum modulo 523.
4. Divide by 23. Map the remainder first, then the quotient, using zero-based indices into `ABCDEFGHJKLMNPRSTUVWXYZ`.

The synthetic example gives residue 121, so the indices are 6 and 5. The largest prime below 23 squared is 523. That fits the available space well. The designers’ reasoning remains unknown.

## Evidence and open questions

The investigation began with an interest in bus check digits. A useful clue was that repeated pairs of check letters corresponded to equal remainders of a single weighted total. Repeated first letters then suggested a base of 23.

The model matches both letters on 60 distinct research transcriptions, including two corrected readings and one uncertain photo reading. The alternative reading gives 59 matches. This was a retrospective investigation. Private records are excluded from this repository. The tests use synthetic data and check the implementation independently of that sample count.

Every sample had discriminator 9. Its contribution is therefore indistinguishable from a constant offset. Weight 2 for other digits is an extrapolation. No sample tested a zero residue. The calculator cannot determine which discriminator was assigned. It assumes 9 unless specified.

This is an empirical reconstruction. The original source code and design specification have yet to be located. [Hansard](https://hansard.parliament.uk/Commons/1973-03-21/debates/ceabc242-402d-4781-8981-845acc8b9951/ProvisionalDrivingLicences) dates the Swansea launch to March 1973. [Gareth Bunn’s oral history](https://archivesit.org.uk/wp-content/uploads/2019/05/Gareth-Bunn-Full-Interview-Transcript.pdf#page=9) describes the System 4 installation. Neither establishes the exact routine used at launch.

## Publishing

GitHub Pages serves the committed docs directory on main. Run `npm run build` after editing TypeScript and commit the generated JavaScript alongside its source.

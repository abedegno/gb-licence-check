# GB driving licence check letters

[Open the calculator](https://abedegno.github.io/gb-licence-check/)

This TypeScript calculator works out the last two letters of a GB driving licence number. It runs in your browser without saving or sending your details. Please use fictional examples in issues and pull requests.

A checksum match tells you whether the letters agree with the calculation. It cannot confirm whether DVLA issued the number. Northern Ireland uses a different numbering system.

## How I worked it out

I first got interested in checksum algorithms about 13 years ago whilst looking into ways to reduce transcription errors in bus identifiers. That got me wondering how DVLA calculated the two letters at the end of a driving licence number. What particularly intrigued me was that the algorithm seemed to be a closely guarded secret.

I collected examples from social media, mostly from people posting about passing their theory or practical driving test. Once I had enough examples, I was able to reverse engineer the calculation quite quickly by steering AI towards algorithms a programmer might have used on a 1970s mainframe.

One clue was that numbers ending in the same pair of letters gave the same remainder when I divided the weighted sum by 523. When just the first letter matched, the remainders often differed by a multiple of 23. That suggested the two letters represented a single number in base 23, with the least significant digit first.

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

### Worked example

For `EXAMP002290QZ9`, the weighted sum is 26,552. The next multiple of 523 is 26,673, so the check value is 121. Dividing 121 by 23 gives a quotient of 5 and a remainder of 6. Counting from zero in the alphabet above, 6 gives G and 5 gives F. The remainder comes first, so the check letters are `GF`.

```text
Weighted total       26,552
Check value (GF)    +   121
                     ------
                     26,673 = 51 × 523
```

## Why I like the design

What struck me was the choice of 523. With 23 letters to choose from, there are 23 × 23 = 529 possible pairs. Pick the largest prime that fits and you get 523. That uses 98.87% of the available pairs, leaving just six unused.

The weights are a neat way of catching the sort of transcription error that got me interested in checksums in the first place. Swap two characters and a simple sum stays the same. With weights running from 15 down to 2, swapping two adjacent characters changes the total by the difference between their EBCDIC values. Swap them five places apart and the change is five times as much.

That's where the prime comes in. Neither the distance between two positions nor the difference between two distinct character values can be a multiple of 523. Since 523 is prime, their product can't be either. So the calculation catches every swap of two different characters in the first 14 positions, however far apart they are.

The same argument explains why you can recover one illegible character. If you know which of the first 14 positions is missing and everything else is correct, including both check letters, only one character can fit. Changing that character alone always changes the remainder.

### Why count down?

Counting up from 2 to 15 would catch the same single-character errors and transpositions. What I like about counting down is that you can read the number from left to right and calculate the weighted total with just two accumulators. You don't need multiplication or a table of weights.

Here `values` contains the 14 EBCDIC byte values in the order they appear on the licence.

```ts
let sum = 0;
let total = 0;

for (const value of values) {
  sum += value;
  total += sum;
}

total += sum;
```

The first byte contributes to all 14 running sums, the second to 13 and the last to just one. Adding `sum` once more gives every byte one extra turn, bringing the weights to 15, 14, …, 2.

Both accumulators fit comfortably in signed 16-bit integers. The largest EBCDIC value we use is 249 (the digit `9`), and the weights add up to 119. Even if all 14 characters were nines, `total` would only reach 249 × 119 = 29,631, well below the limit of 32,767.

The two check letters, taken together as a single number, have weight 1. Add that number to `total` and the result should divide exactly by 523.

Reading the bytes from right to left would give ascending weights with the same two accumulators. I don't know whether the Swansea programmers used this trick or why they chose to count down.

## Evidence and open questions

The calculation reproduced both letters in all 60 examples after I corrected two transcription errors. One digit in a blurred photograph is still difficult to read. I've kept the original numbers private and used fictional examples in the automated tests.

All 60 numbers had a 9 in position 14, the discriminator. I therefore couldn't tell whether the original routine multiplied that digit by 2 or simply added a constant. The calculator assumes the weights continue down to 2 and defaults to 9 for the discriminator. None of the examples gave a remainder of zero, so I couldn't check how DVLA handles that case.

[Hansard](https://hansard.parliament.uk/Commons/1973-03-21/debates/ceabc242-402d-4781-8981-845acc8b9951/ProvisionalDrivingLicences) dates the Swansea launch to March 1973. [Gareth Bunn’s oral history](https://archivesit.org.uk/wp-content/uploads/2019/05/Gareth-Bunn-Full-Interview-Transcript.pdf#page=9) describes the ICL System 4 installation. I haven't found the original source code or specification to confirm exactly how the routine worked in 1973.

## Step through the program

The [ICL System 4 emulator](https://github.com/abedegno/icl-system-4) now has its own repository.

[Run the System 4 demonstration](https://abedegno.github.io/icl-system-4/emulator.html). Press **Step** to execute the highlighted instruction, **Run** to watch the loop or **Finish** to jump to the result. **Back** replays from the start to the previous instruction.

Watch R4 and R5 as the program reads each byte. After the loop and one final addition, R5 holds 26,552 for the example above. The last division leaves 6 in R8 and 5 in R9. The program uses these as offsets into the alphabet at hexadecimal address 0120 and writes G and F to 0140 and 0141.

I wrote a new routine for this demonstration. The [Computer Conservation Society](https://www.computerconservationsociety.org/resurrection/res98.htm) describes how closely System 4 Usercode followed the ordinary IBM System/360 instruction set. I used [System/360 opcodes and notation](https://ibmhursleymuseum.org/the-ibm-system-360-instruction-set-presented-as-a-periodic-system/) where the original Swansea listing is unavailable.

The [TypeScript emulator](https://github.com/abedegno/icl-system-4/blob/main/src/machine.ts) loads the program into 4 KiB of memory, fetches and decodes instructions and operates on 16 registers. This example uses eight instructions. Execution stops at the end of the routine. It omits the operating system, peripherals, interrupts and hardware timings. The tests compare the emulated output with the TypeScript calculator across all 523 check values.

The [Usercode assembler](https://github.com/abedegno/icl-system-4/blob/main/src/usercode.ts) reproduces the demonstration byte for byte. It also assembles the complete Edinburgh MINPERM listing. The emulator runs its string, array, integer formatting and linkage routines. Both the self-compiled IMP 9/18 compiler and the earlier subset run [Hello, Swansea!](https://github.com/abedegno/icl-system-4/blob/main/examples/hello.imp) and [a loop that sums the first ten squares](https://github.com/abedegno/icl-system-4/blob/main/examples/squares.imp) through MINPERM.

[Compile and run the IMP example](https://abedegno.github.io/icl-system-4/). Edit the source, use **Compile** to load it for stepping or **Compile & run** to go straight to the answer. The default compiler is Edinburgh’s IMP 9/18, compiled by itself. Your browser emulates the compiler, then runs the program it produced in a fresh System 4 machine. You can also select the earlier subset for comparison.

Choose **Compile IMP with itself** to rebuild the compiler in your browser. The emulator checks all five sections byte for byte, along with the entry point and 87 link records. Once they match, the editor switches to the new compiler. Press **Compile & run** to run the example with your build.

I wrote the [checksum in IMP](https://github.com/abedegno/icl-system-4/blob/main/examples/checksum.imp) to see how it would run on this machine. The compiled program reads the 14 characters, translates them to EBCDIC and calculates both letters. It printed `GF` for `EXAMP002290QZ9` and agreed with the TypeScript calculator across all 523 possible remainders. See [how to run it](https://github.com/abedegno/icl-system-4/blob/main/VERIFICATION.md#running-the-checksum-in-imp).

## Publishing

GitHub Pages serves the committed docs directory on main. Run `npm run build` after editing TypeScript and commit the generated JavaScript alongside its source.
